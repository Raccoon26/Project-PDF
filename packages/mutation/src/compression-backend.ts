import {
  PDFDict,
  PDFNumber,
  PDFRawStream,
  PDFStreamWriter,
  PDFWriter,
  type PDFObject,
  type PDFRef,
} from 'pdf-lib';
import {
  MutationError,
  compressionPolicy,
  validateCompressionOptions,
  type CompressionAnalysis,
  type CompressionOptions,
  type CompressionProgress,
  type CompressionResult,
} from '@pdf/pdf-core';
import { name, plainFilter, readPlainStream } from './compression-streams';
import { parseCompressionPdf, type CompressionPdf } from './compression-parser';
import { indexImagePlacements } from './compression-placement';
import {
  imageFormat,
  imageSize,
  needsImageEncoding,
  optimizeImage,
  type CompressionImageCache,
} from './compression-images';

function equalBytes(left: Uint8Array, right: Uint8Array) {
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index++)
    if (left[index] !== right[index]) return false;
  return true;
}

const eligibleDedupKeys = new Set([
  'Type',
  'Subtype',
  'Width',
  'Height',
  'BitsPerComponent',
  'ColorSpace',
  'Length',
  'Filter',
  'DecodeParms',
  'Interpolate',
]);
async function sameImages(
  images: ReadonlyMap<PDFRef, PDFRawStream>,
  resources: ReturnType<typeof indexImagePlacements>,
) {
  const fingerprints = new Map<string, { ref: PDFRef; contents: Uint8Array }>();
  const duplicates = new Map<PDFRef, PDFRef>();
  for (const [ref, stream] of images) {
    if (
      !resources.placements.get(ref)?.safeResources ||
      !imageFormat(stream) ||
      !stream.dict
        .keys()
        .every((key) => eligibleDedupKeys.has(key.decodeText()))
    )
      continue;
    const signature = stream.dict
      .entries()
      .filter(([key]) => key !== name('Length'))
      .map(([key, slot]) => `${key} ${slot}`)
      .sort()
      .join('\n');
    if (signature.length > 2048) continue;
    const contents =
      stream.contents.buffer instanceof ArrayBuffer
        ? new Uint8Array(
            stream.contents.buffer,
            stream.contents.byteOffset,
            stream.contents.byteLength,
          )
        : new Uint8Array(stream.contents);
    const digest = Array.from(
      new Uint8Array(await crypto.subtle.digest('SHA-256', contents)),
      (byte) => byte.toString(16).padStart(2, '0'),
    ).join('');
    const id = `${signature}\n${digest}`;
    const previous = fingerprints.get(id);
    if (previous && equalBytes(previous.contents, stream.contents))
      duplicates.set(ref, previous.ref);
    else fingerprints.set(id, { ref, contents: stream.contents });
  }
  return duplicates;
}

export async function openCompression(
  bytes: Uint8Array,
  memoryBytes = compressionPolicy.maxDecodedBytes,
) {
  const pdf = await parseCompressionPdf(bytes, true, memoryBytes);
  const objects = pdf.context.enumerateIndirectObjects();
  const streams = new Map(
    objects.filter(
      (entry): entry is [PDFRef, PDFRawStream] =>
        entry[1] instanceof PDFRawStream,
    ),
  );
  const images = new Map(
    [...streams].filter(
      ([, object]) => object.dict.lookup(name('Subtype')) === name('Image'),
    ),
  );
  const resources = indexImagePlacements(
    pdf,
    new Set(images.keys()),
    memoryBytes,
  );
  const duplicates = await sameImages(images, resources);
  const analysis: CompressionAnalysis = {
    inputBytes: bytes.length,
    pages: pdf.pages.length,
    images: images.size,
    imageBytes: [...images.values()].reduce(
      (total, stream) => total + stream.contents.length,
      0,
    ),
    fonts: objects.filter(
      ([, object]) =>
        object instanceof PDFDict &&
        object.lookup(name('Type')) === name('Font'),
    ).length,
    editableImages: [...images].filter(
      ([ref, stream]) =>
        resources.placements.get(ref)?.size && imageFormat(stream),
    ).length,
    compressedStreams: [...streams.values()].filter(
      (stream) => !!plainFilter(stream),
    ).length,
    rawStreams: [...streams.values()].filter((stream) => !plainFilter(stream))
      .length,
    potentialDuplicates: duplicates.size,
    annotations: pdf.pages.some((page) => page.has(name('Annots'))),
    forms: !!pdf.catalog.AcroForm(),
    signed: false,
  };
  return { pdf, streams, images, resources, duplicates, analysis };
}

type Opened = Awaited<ReturnType<typeof openCompression>>;
async function validateOutput(
  expected: CompressionPdf,
  bytes: Uint8Array,
  memoryBytes: number,
): Promise<void> {
  const actual = await parseCompressionPdf(bytes, false, memoryBytes);
  const original = expected.context.enumerateIndirectObjects();
  if (
    original.length !== actual.context.enumerateIndirectObjects().length ||
    expected.pages.length !== actual.pages.length ||
    expected.version !== actual.version ||
    ['Root', 'Info', 'ID'].some(
      (key) =>
        String(expected.context.trailerInfo[key as 'Root' | 'Info' | 'ID']) !==
        String(actual.context.trailerInfo[key as 'Root' | 'Info' | 'ID']),
    )
  )
    throw new MutationError('invalid-output');
  for (const [ref, before] of original) {
    const after = actual.context.lookup(ref);
    if (before instanceof PDFRawStream) {
      if (
        !(after instanceof PDFRawStream) ||
        before.dict.toString() !== after.dict.toString() ||
        !equalBytes(before.contents, after.contents)
      )
        throw new MutationError('invalid-output');
    } else if (!after || before.toString() !== after.toString())
      throw new MutationError('invalid-output');
  }
}

export async function compressOpened(
  opened: Opened,
  selection: CompressionOptions,
  progress: (value: CompressionProgress) => void = () => {},
  memoryBytes = 192 * 1024 * 1024,
): Promise<CompressionResult> {
  const options = validateCompressionOptions(selection);
  const time = performance.now();
  const { pdf, streams, images, resources, duplicates, analysis } = opened;
  const changes = new Map<PDFRef, PDFObject>();
  const rewired: {
    table: PDFDict;
    key: ReturnType<typeof name>;
    original: PDFRef;
  }[] = [];
  const version = Number(pdf.version.at(-1));
  const useObjectStreams = options.lossless && version >= 5;
  let storedStreams = 0;
  let decodedBudget = Math.min(compressionPolicy.maxDecodedBytes, memoryBytes);
  const imageBufferLimit = Math.floor(memoryBytes / 4);
  const imageCache: CompressionImageCache = {
    bitmaps: new Map(),
    remainingBytes:
      options.targetBytes && options.preset !== 'lossless'
        ? Math.min(8 * 1024 * 1024, Math.floor(memoryBytes / 24))
        : 0,
  };
  const sharedSizes = new Map<PDFRef, readonly [number, number] | undefined>();
  if (options.lossless)
    for (const [duplicate, original] of duplicates) {
      const first = sharedSizes.has(original)
        ? sharedSizes.get(original)
        : resources.placements.get(original)?.size;
      const second = resources.placements.get(duplicate)?.size;
      sharedSizes.set(
        original,
        first && second
          ? [Math.max(first[0], second[0]), Math.max(first[1], second[1])]
          : undefined,
      );
    }
  const sizeFor = (ref: PDFRef) =>
    sharedSizes.has(ref)
      ? sharedSizes.get(ref)
      : resources.placements.get(ref)?.size;
  try {
    progress({ phase: 'structure' });
    if (options.lossless) {
      for (const [duplicate, original] of duplicates) {
        for (const place of resources.references.get(duplicate) ?? []) {
          rewired.push({ ...place, original: duplicate });
          place.table.set(place.key, original);
        }
        changes.set(duplicate, images.get(duplicate)!);
        pdf.context.delete(duplicate);
      }
      for (const [ref, stream] of streams) {
        const type = stream.dict.lookup(name('Type'));
        if (
          version < 2 ||
          duplicates.has(ref) ||
          type === name('Metadata') ||
          type === name('EmbeddedFile') ||
          stream.dict.lookup(name('Subtype')) === name('XML') ||
          stream.contents.length < 128 ||
          decodedBudget < 128
        )
          continue;
        const filter = plainFilter(stream);
        // Reserve codec work for eligible images that may change dimensions or color.
        if (options.preset !== 'lossless' && images.has(ref)) {
          const extent = sizeFor(ref);
          const format = imageFormat(stream);
          if (extent && format) {
            const size = imageSize(
              format.width,
              format.height,
              extent,
              options.dpi,
            );
            if (needsImageEncoding(format, size, options)) continue;
          }
        }
        if (filter && filter !== name('FlateDecode')) continue;
        const limit = Math.min(
          decodedBudget,
          compressionPolicy.maxDecodedStreamBytes,
        );
        try {
          const content = readPlainStream(stream, limit);
          if (!content) continue;
          decodedBudget -= content.length;
          const flate = pdf.context.flateStream(content).contents;
          const overhead = filter ? 0 : 24;
          if (flate.length + overhead >= stream.contents.length) continue;
          const dict = stream.dict.clone();
          dict.set(name('Filter'), name('FlateDecode'));
          dict.set(name('Length'), PDFNumber.of(flate.length));
          changes.set(ref, stream);
          pdf.context.assign(ref, PDFRawStream.of(dict, flate));
          storedStreams++;
        } catch (error) {
          if (!(error instanceof MutationError)) throw error;
          // Keep optional stream optimization separate from required structural decoding.
          decodedBudget -= limit;
        }
      }
    }
    if (options.preset === 'lossless') decodedBudget = 0;
    let best: Uint8Array<ArrayBuffer> | undefined;
    let bestUpdates = new Map<PDFRef, PDFRawStream>();
    let bestOptions = options;
    let exclusions = {
      placement: 0,
      format: 0,
      unchanged: images.size - (options.lossless ? duplicates.size : 0),
      budget: 0,
    };
    const attempts =
      options.targetBytes && options.preset !== 'lossless'
        ? compressionPolicy.maxCandidates
        : 1;
    for (let attempt = 0; attempt < attempts; attempt++) {
      if (
        attempt &&
        performance.now() - time > compressionPolicy.candidateBudgetMs
      )
        break;
      const settings = attempt
        ? {
            ...options,
            dpi: Math.max(72, Math.round(options.dpi * 0.76 ** attempt)),
            quality: Math.max(
              options.minimumQuality,
              options.quality - 12 * attempt,
            ),
          }
        : options;
      const updates = new Map<PDFRef, PDFRawStream>();
      const prior = new Map<PDFRef, PDFRawStream>();
      const skipped = { placement: 0, format: 0, unchanged: 0, budget: 0 };
      let index = 0;
      try {
        for (const [ref, original] of images) {
          if (options.lossless && duplicates.has(ref)) continue;
          if (options.preset === 'lossless') {
            skipped.unchanged++;
            continue;
          }
          if (index++ % 12 === 0)
            progress({
              phase: 'images',
              fraction: (attempt + index / Math.max(1, images.size)) / attempts,
            });
          const extent = sizeFor(ref);
          if (!extent) {
            skipped.placement++;
            continue;
          }
          const format = imageFormat(original);
          if (!format) {
            skipped.format++;
            continue;
          }
          const size = imageSize(
            format.width,
            format.height,
            extent,
            settings.dpi,
          );
          if (!needsImageEncoding(format, size, settings)) {
            skipped.unchanged++;
            continue;
          }
          const sampled = format.width * format.height * 4;
          if (sampled > decodedBudget || sampled > imageBufferLimit) {
            skipped.budget++;
            continue;
          }
          decodedBudget -= sampled;
          const current = pdf.context.lookup(ref);
          if (!(current instanceof PDFRawStream))
            throw new MutationError('invalid-output');
          let optimized: PDFRawStream | undefined;
          try {
            optimized = await optimizeImage(
              pdf.context,
              original,
              format,
              size,
              settings,
              imageCache,
            );
          } catch {
            skipped.format++;
            continue;
          }
          if (
            !optimized ||
            optimized.contents.length >= current.contents.length
          ) {
            skipped.unchanged++;
            continue;
          }
          prior.set(ref, current);
          updates.set(ref, optimized);
          pdf.context.assign(ref, optimized);
        }
        progress({ phase: 'output' });
        const writer = useObjectStreams
          ? PDFStreamWriter.forContext(pdf.context, 128, true)
          : PDFWriter.forContext(pdf.context, 128);
        const output = await writer.serializeToBuffer();
        output[7] = pdf.version.charCodeAt(7);
        if (output.length < (best?.length ?? analysis.inputBytes)) {
          best = output as Uint8Array<ArrayBuffer>;
          bestUpdates = updates;
          bestOptions = settings;
          exclusions = skipped;
        } else if (!best) exclusions = skipped;
        if (
          !options.targetBytes ||
          (best?.length ?? analysis.inputBytes) <= options.targetBytes
        )
          break;
      } finally {
        for (const [ref, stream] of prior) pdf.context.assign(ref, stream);
      }
    }
    if (best) {
      for (const [ref, stream] of bestUpdates) {
        if (!changes.has(ref)) changes.set(ref, pdf.context.lookup(ref)!);
        pdf.context.assign(ref, stream);
      }
      progress({ phase: 'validation' });
      await validateOutput(pdf, best, memoryBytes);
    }
    const outputBytes = best?.length ?? analysis.inputBytes;
    return {
      ...(best ? { bytes: best } : {}),
      inputBytes: analysis.inputBytes,
      outputBytes,
      elapsedMs: performance.now() - time,
      images: best ? bestUpdates.size : 0,
      duplicates: best && options.lossless ? duplicates.size : 0,
      streams: best ? storedStreams : 0,
      skippedImages: Object.values(exclusions).reduce((a, b) => a + b, 0),
      exclusions,
      appliedDpi: bestOptions.dpi,
      appliedQuality: bestOptions.quality,
      ...(options.targetBytes
        ? { targetMet: outputBytes <= options.targetBytes }
        : {}),
    };
  } finally {
    for (const bitmap of imageCache.bitmaps.values()) bitmap.close();
    for (const [ref, original] of changes) pdf.context.assign(ref, original);
    for (const { table, key, original } of rewired) table.set(key, original);
  }
}
