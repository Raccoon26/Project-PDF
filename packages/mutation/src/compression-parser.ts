import {
  PDFArray,
  PDFCatalog,
  PDFDict,
  PDFNull,
  PDFNumber,
  PDFParser,
  PDFRawStream,
  PDFRef,
  type PDFContext,
  type PDFObject,
} from 'pdf-lib';
import {
  CompatibilityError,
  MutationError,
  compressionPolicy,
  mutationPolicy,
} from '@pdf/pdf-core';
import { scanObjects } from './compatibility';
import { requireNoHistoricalSignature } from './signature-structure';
import {
  boundedInflate,
  hasDecodeParameters,
  name,
  plainFilter,
} from './compression-streams';
import { rejectEncryptedBytes } from './load-pdf';

const integer = (value: PDFObject | undefined) =>
  value instanceof PDFNumber && Number.isSafeInteger(value.asNumber())
    ? value.asNumber()
    : -1;
const invalid = (): never => {
  throw new MutationError('invalid-pdf');
};

/** Validate streams that pdf-lib expands while opening a PDF, before its parser consumes them. */
class CompressionParser extends PDFParser {
  private depth = 0;
  private parsedNodes = 0;
  private packedObjects = 0;
  private structuralBytes = 0;
  constructor(
    bytes: Uint8Array,
    private readonly expandedLimit: number,
  ) {
    super(bytes, 512, true);
  }
  override parseObject(): PDFObject {
    if (
      ++this.depth > 48 ||
      ++this.parsedNodes > compressionPolicy.maxObjects * 12
    )
      throw new MutationError('memory-pressure');
    try {
      const object = super.parseObject();
      if (object instanceof PDFRawStream) this.checkStructuralStream(object);
      return object;
    } finally {
      this.depth--;
    }
  }
  private checkStructuralStream(stream: PDFRawStream): void {
    const type = stream.dict.lookup(name('Type'));
    if (type !== name('ObjStm') && type !== name('XRef')) return;
    const filter = plainFilter(stream);
    if (
      (filter && filter !== name('FlateDecode')) ||
      stream.dict.has(name('F'))
    )
      throw new MutationError('unsupported-feature');
    const limit = Math.min(
      compressionPolicy.maxDecodedStreamBytes,
      this.expandedLimit - this.structuralBytes,
    );
    const length = filter
      ? boundedInflate(stream.contents, limit, false).total
      : stream.contents.length;
    if (length > limit) throw new MutationError('memory-pressure');
    this.structuralBytes += length;
    if (type === name('ObjStm')) {
      const count = integer(stream.dict.lookup(name('N')));
      const first = integer(stream.dict.lookup(name('First')));
      if (
        count < 0 ||
        first < 0 ||
        first > length ||
        count > first ||
        hasDecodeParameters(stream)
      )
        return invalid();
      this.packedObjects += count;
      if (this.packedObjects > compressionPolicy.maxObjects)
        throw new MutationError('memory-pressure');
      return;
    }
    const size = integer(stream.dict.lookup(name('Size')));
    const width = stream.dict.lookup(name('W'));
    const indexes = stream.dict.lookup(name('Index'));
    if (
      size < 1 ||
      size > compressionPolicy.maxObjects * 4 ||
      !(width instanceof PDFArray) ||
      width.size() !== 3 ||
      width.asArray().some((slot) => integer(slot) < 0 || integer(slot) > 8)
    )
      return invalid();
    const entryWidth = width
      .asArray()
      .reduce((sum, slot) => sum + integer(slot), 0);
    let count = size;
    if (indexes) {
      if (
        !(indexes instanceof PDFArray) ||
        indexes.size() % 2 ||
        indexes.size() > compressionPolicy.maxObjects * 2
      )
        return invalid();
      count = 0;
      for (let i = 0; i < indexes.size(); i += 2) {
        const first = integer(indexes.get(i));
        const entries = integer(indexes.get(i + 1));
        if (first < 0 || entries < 0 || first + entries > size)
          return invalid();
        count += entries;
      }
    }
    if (
      !entryWidth ||
      count > compressionPolicy.maxObjects ||
      entryWidth * count > length
    )
      return invalid();
  }
}

export interface CompressionPdf {
  readonly context: PDFContext;
  readonly catalog: PDFCatalog;
  readonly pages: readonly PDFDict[];
  readonly version: string;
}
export async function parseCompressionPdf(
  bytes: Uint8Array,
  inspectSource = true,
  memoryBytes = compressionPolicy.maxDecodedBytes,
): Promise<CompressionPdf> {
  if (!bytes.length) return invalid();
  if (bytes.length > compressionPolicy.maxInputBytes)
    throw new MutationError('memory-pressure');
  if (inspectSource) {
    rejectEncryptedBytes(bytes);
    requireNoHistoricalSignature(bytes);
  }
  const version = new TextDecoder().decode(bytes.subarray(0, 8));
  if (!/^%PDF-1\.[0-7]$/u.test(version))
    throw new MutationError(
      version.startsWith('%PDF-') ? 'unsupported-feature' : 'invalid-pdf',
    );
  try {
    const context = await new CompressionParser(
      bytes,
      Math.min(compressionPolicy.maxDecodedBytes, Math.floor(memoryBytes / 2)),
    ).parseDocument();
    if (context.trailerInfo.Encrypt) throw new MutationError('encrypted');
    const catalog = context.lookup(context.trailerInfo.Root);
    if (!(catalog instanceof PDFCatalog)) return invalid();
    const pages: PDFDict[] = [];
    const seen = new Set<PDFRef>();
    function walk(
      ref: PDFObject | undefined,
      parent: PDFRef | undefined,
      depth: number,
    ) {
      if (
        !(ref instanceof PDFRef) ||
        depth > 48 ||
        seen.has(ref) ||
        seen.size > compressionPolicy.maxObjects
      )
        return invalid();
      const dict = context.lookup(ref);
      if (!(dict instanceof PDFDict) || dict.get(name('Parent')) !== parent)
        return invalid();
      seen.add(ref);
      const type = dict.lookup(name('Type'));
      if (type === name('Page')) {
        pages.push(dict);
        if (pages.length > mutationPolicy.maxPages)
          throw new MutationError('memory-pressure');
        return;
      }
      const children = dict.lookup(name('Kids'));
      if (type !== name('Pages') || !(children instanceof PDFArray))
        return invalid();
      for (let i = 0; i < children.size(); i++)
        walk(children.get(i), ref, depth + 1);
    }
    walk(catalog.get(name('Pages')), undefined, 0);
    if (!pages.length) return invalid();
    if (inspectSource) {
      scanObjects({ context, catalog }, { retainAttachments: true });
      const form = catalog.AcroForm();
      if (form?.has(name('XFA'))) throw new CompatibilityError('forms-xfa');
      for (const [, value] of context.enumerateIndirectObjects()) {
        if (value instanceof PDFRawStream && value.dict.has(name('F')))
          throw new MutationError('unsupported-feature');
        if (
          value instanceof PDFDict &&
          value.has(name('Lock')) &&
          value.get(name('Lock'), true) !== PDFNull
        )
          throw new CompatibilityError('signature-certified');
      }
    }
    return { context, catalog, pages, version };
  } catch (error) {
    if (error instanceof MutationError || error instanceof CompatibilityError)
      throw error;
    return invalid();
  }
}
