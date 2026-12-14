import { PDFArray, PDFDict, PDFNumber, PDFRawStream, PDFRef } from 'pdf-lib';
import {
  RedactionError,
  redactionPolicy,
  sanitizationOptions,
  visibleBox,
  type PageBox,
  type RedactionInspection,
  type RedactionMark,
  type RedactionOutput,
  type RedactionPlan,
  type RedactionSearch,
  type RedactionSearchResult,
  type SanitizationOption,
} from '@pdf/pdf-core';
import { parseCompressionPdf, type CompressionPdf } from './compression-parser';
import { name, readPlainStream } from './compression-streams';
import { rejectEncryptedBytes } from './load-pdf';
import { readPageDictionaryGeometry } from './page-geometry';
import { checkImageSamples } from './redaction-pixels';
import {
  intersects,
  PdfiumRedaction,
  type RedactionGlyph,
} from './redaction-runtime';
import {
  foldText,
  inventory,
  sanitize,
  serializeSanitized,
  verifyObjectResidue,
} from './redaction-sanitize';
import { searchRedactionPage } from './redaction-search';
import { openSecurityRuntime } from './security-qpdf';
import { inspectProtection, checkSingleRevision } from './security-structure';

type Progress = (completed: number, total: number) => void;

async function readSource(source: Uint8Array, memoryBytes: number) {
  if (!source.length || source.length > redactionPolicy.maxInputBytes)
    throw new RedactionError('resource-limit');
  rejectEncryptedBytes(source);
  const pdf = await parseCompressionPdf(source, false, memoryBytes);
  if (pdf.pages.length > redactionPolicy.maxPages)
    throw new RedactionError('resource-limit');
  return pdf;
}

export async function inspectRedaction(
  source: Uint8Array,
  memoryBytes: number,
): Promise<RedactionInspection> {
  const pdf = await readSource(source, memoryBytes);
  const { protection } = inspectProtection(pdf, source);
  return {
    pages: pdf.pages.map((page) =>
      readPageDictionaryGeometry(page, pdf.context),
    ),
    categories: inventory(pdf, source),
    ...(protection && protection !== 'action-unsafe'
      ? ({
          protection: protection.startsWith('signature-')
            ? 'protected'
            : 'unsupported',
        } as const)
      : {}),
  };
}

export async function searchRedaction(
  source: Uint8Array,
  query: RedactionSearch,
  memoryBytes: number,
  progress: Progress,
): Promise<RedactionSearchResult> {
  const pdf = await readSource(source, memoryBytes);
  if (
    !Number.isSafeInteger(query.first) ||
    !Number.isSafeInteger(query.last) ||
    query.first < 0 ||
    query.last < query.first ||
    query.last >= pdf.pages.length
  )
    throw new RedactionError('invalid-plan');
  const runtime = await PdfiumRedaction.open();
  try {
    const document = runtime.openDocument(source);
    try {
      const matches: RedactionSearchResult['matches'][number][] = [];
      const total = query.last - query.first + 1;
      let pagesWithText = 0;
      let count = 0;
      let targets = 0;
      for (let page = query.first; page <= query.last; page++) {
        const glyphs = runtime.page(document.handle, page, (handle) =>
          runtime.glyphs(handle),
        );
        if (glyphs.some((glyph) => glyph.text.trim())) pagesWithText++;
        count += glyphs.length;
        if (count > redactionPolicy.maxSearchCharacters)
          throw new RedactionError('resource-limit');
        const result = searchRedactionPage(
          glyphs,
          page,
          query,
          redactionPolicy.maxSearchResults - matches.length,
        );
        for (const match of result.matches) {
          targets += match.marks.length;
          if (targets > redactionPolicy.maxMarks)
            return { matches, pagesWithText, limited: true };
          matches.push(match);
        }
        progress(page - query.first + 1, total);
        if (result.limited) return { matches, pagesWithText, limited: true };
      }
      return { matches, pagesWithText, limited: false };
    } finally {
      document.close();
    }
  } finally {
    await runtime.close();
  }
}

function scopeMarks(pdf: CompressionPdf, plan: RedactionPlan) {
  if (
    plan.marks.length > redactionPolicy.maxMarks ||
    (!plan.marks.length && !plan.sanitize.length) ||
    !/^#[0-9a-f]{6}$/iu.test(plan.color) ||
    plan.verify.length > redactionPolicy.maxMarks ||
    plan.verify.some((value) => value.length > redactionPolicy.maxQuery) ||
    plan.sanitize.some((option) => !sanitizationOptions.includes(option))
  )
    throw new RedactionError('invalid-plan');
  const pages = new Map<number, RedactionMark[]>();
  for (const mark of plan.marks) {
    if (
      !Number.isSafeInteger(mark.page) ||
      mark.page < 0 ||
      mark.page >= pdf.pages.length ||
      mark.box.length !== 4 ||
      !mark.box.every(Number.isFinite)
    )
      throw new RedactionError('invalid-plan');
    const [x0, y0, x1, y1] = mark.box;
    const [left, bottom, right, top] = visibleBox(
      readPageDictionaryGeometry(pdf.pages[mark.page]!, pdf.context),
    );
    if (
      x0 < left - 0.01 ||
      y0 < bottom - 0.01 ||
      x1 > right + 0.01 ||
      y1 > top + 0.01 ||
      x1 - x0 <= 0.01 ||
      y1 - y0 <= 0.01
    )
      throw new RedactionError('invalid-plan');
    const marks = pages.get(mark.page) ?? [];
    marks.push(mark);
    pages.set(mark.page, marks);
  }
  return pages;
}

function annotationArea(pdf: CompressionPdf, ref: PDFRef | PDFDict): PageBox {
  const value = pdf.context.lookup(ref);
  const rect =
    value instanceof PDFDict ? value.lookup(name('Rect')) : undefined;
  if (!(rect instanceof PDFArray) || rect.size() !== 4)
    throw new RedactionError('unsupported');
  const numbers = rect.asArray().map((item) => pdf.context.lookup(item));
  if (
    !numbers.every(
      (item): item is PDFNumber =>
        item instanceof PDFNumber && Number.isFinite(item.asNumber()),
    )
  )
    throw new RedactionError('unsupported');
  const [x1, y1, x2, y2] = numbers.map((item) => item.asNumber()) as [
    number,
    number,
    number,
    number,
  ];
  return [
    Math.min(x1, x2),
    Math.min(y1, y2),
    Math.max(x1, x2),
    Math.max(y1, y2),
  ];
}

function contents(pdf: CompressionPdf, page: PDFDict) {
  const content = page.lookup(name('Contents'));
  const entries =
    content instanceof PDFArray
      ? content.asArray().map((object) => pdf.context.lookup(object))
      : content
        ? [content]
        : [];
  return entries.map((entry) => {
    if (!(entry instanceof PDFRawStream))
      throw new RedactionError('unsupported');
    return entry;
  });
}

function guardContent(
  pdf: CompressionPdf,
  pages: ReadonlyMap<number, readonly RedactionMark[]>,
  allowAnnotations: boolean,
) {
  if (
    pages.size &&
    (pdf.catalog.has(name('OCProperties')) ||
      pdf.catalog.has(name('StructTreeRoot')))
  )
    throw new RedactionError('unsupported');
  const untargeted = new Set<PDFRawStream>();
  for (const [index, page] of pdf.pages.entries()) {
    if (!pages.has(index))
      for (const stream of contents(pdf, page)) untargeted.add(stream);
  }
  for (const [index, marks] of pages) {
    const page = pdf.pages[index]!;
    if (contents(pdf, page).some((stream) => untargeted.has(stream)))
      throw new RedactionError('unsupported');
    const annotations = page.lookup(name('Annots'));
    if (!annotations) continue;
    if (!(annotations instanceof PDFArray))
      throw new RedactionError('unsupported');
    for (const reference of annotations.asArray()) {
      if (!(reference instanceof PDFRef) && !(reference instanceof PDFDict))
        throw new RedactionError('unsupported');
      if (
        marks.some(({ box }) =>
          intersects(box, annotationArea(pdf, reference)),
        ) &&
        (!allowAnnotations ||
          pdf.context.lookup(reference, PDFDict).lookup(name('Subtype')) ===
            name('Widget'))
      )
        throw new RedactionError('unsupported');
    }
  }
}

const isMarked = (glyph: RedactionGlyph, marks: readonly RedactionMark[]) =>
  glyph.box && marks.some(({ box }) => intersects(box, glyph.box!));
const readable = (glyphs: readonly RedactionGlyph[]) =>
  glyphs
    .map(({ text }) => text)
    .join('')
    .replace(/\s/gu, '')
    .normalize('NFC');

function pdfiumApply(
  runtime: PdfiumRedaction,
  input: Uint8Array,
  pages: ReadonlyMap<number, readonly RedactionMark[]>,
  color: string,
  progress: Progress,
) {
  const doc = runtime.openDocument(input);
  const expected = new Map<number, string>();
  let removedAnnotations = 0;
  let textRegionsChecked = 0;
  try {
    for (const [index, marks] of pages) {
      runtime.page(doc.handle, index, (page) => {
        checkImageSamples(runtime, page, marks);
        const original = runtime.glyphs(page);
        if (original.some((glyph) => glyph.text.trim() && !glyph.box))
          throw new RedactionError('unsupported');
        expected.set(
          index,
          readable(original.filter((glyph) => !isMarked(glyph, marks))),
        );
        textRegionsChecked += marks.filter((mark) =>
          original.some(
            (glyph) => glyph.text.trim() && isMarked(glyph, [mark]),
          ),
        ).length;
        removedAnnotations += runtime.redact(page, marks, color);
      });
      progress(expected.size, pages.size + 2);
    }
    return {
      bytes: runtime.save(doc.handle),
      expected,
      removedAnnotations,
      textRegionsChecked,
    };
  } finally {
    doc.close();
  }
}

async function verifyPages(
  before: CompressionPdf,
  after: CompressionPdf,
  pages: ReadonlyMap<number, readonly RedactionMark[]>,
) {
  if (before.pages.length !== after.pages.length)
    throw new RedactionError('residue');
  const digests = new Map<PDFRawStream, string>();
  let inspected = 0;
  async function fingerprint(pdf: CompressionPdf, page: PDFDict) {
    const streams = contents(pdf, page);
    return Promise.all(
      streams.map(async (stream) => {
        const cached = digests.get(stream);
        if (cached) return cached;
        const decoded = readPlainStream(stream, 8 * 1024 * 1024);
        if (!decoded) throw new RedactionError('unsupported');
        inspected += decoded.byteLength;
        if (inspected > 48 * 1024 * 1024)
          throw new RedactionError('resource-limit');
        const digest = Array.from(
          new Uint8Array(
            await crypto.subtle.digest('SHA-256', Uint8Array.from(decoded)),
          ),
        )
          .map((byte) => byte.toString(16).padStart(2, '0'))
          .join('');
        digests.set(stream, digest);
        return digest;
      }),
    );
  }
  for (const [index, page] of before.pages.entries()) {
    const output = after.pages[index]!;
    if (
      JSON.stringify(readPageDictionaryGeometry(page, before.context)) !==
      JSON.stringify(readPageDictionaryGeometry(output, after.context))
    )
      throw new RedactionError('residue');
    const oldContent = (await fingerprint(before, page)).join('|');
    const newContent = (await fingerprint(after, output)).join('|');
    if (
      pages.has(index) ? oldContent === newContent : oldContent !== newContent
    )
      throw new RedactionError('residue');
  }
}

export async function applyRedaction(
  source: Uint8Array,
  plan: RedactionPlan,
  memoryBytes: number,
  progress: Progress,
): Promise<RedactionOutput> {
  const original = await readSource(source, memoryBytes);
  const initialProtection = inspectProtection(original, source).protection;
  if (
    initialProtection &&
    !(
      initialProtection === 'action-unsafe' &&
      plan.sanitize.includes('actions') &&
      !plan.marks.length
    )
  )
    throw new RedactionError(
      initialProtection.startsWith('signature-') ? 'protected' : 'unsupported',
    );
  const pages = scopeMarks(original, plan);
  guardContent(original, pages, plan.allowIntersectingAnnotations);
  const terms = [...new Set(plan.verify.map(foldText).filter(Boolean))];
  const selected = new Set(plan.sanitize);
  let runtime: PdfiumRedaction | undefined;
  const scratch: Uint8Array[] = [];
  try {
    const stage = pages.size
      ? pdfiumApply(
          (runtime = await PdfiumRedaction.open()),
          source,
          pages,
          plan.color,
          progress,
        )
      : undefined;
    if (stage) scratch.push(stage.bytes);
    const staged = stage
      ? await readSource(stage.bytes, memoryBytes)
      : await readSource(source, memoryBytes);
    sanitize(staged, selected);
    const stripped = await serializeSanitized(staged);
    scratch.push(stripped);
    if (inspectProtection(staged, stripped).protection)
      throw new RedactionError('unsupported');
    const qpdf = await openSecurityRuntime();
    qpdf.input('/source.pdf', stripped);
    let result: Uint8Array<ArrayBuffer>;
    try {
      result = qpdf.rewrite('/source.pdf', {
        removeUnreferencedResources: 'yes',
      });
    } finally {
      qpdf.remove('/source.pdf');
    }
    try {
      if (
        result.byteLength > redactionPolicy.maxOutputBytes ||
        !checkSingleRevision(result)
      )
        throw new RedactionError('residue');
      const verified = await parseCompressionPdf(result, false, memoryBytes);
      await verifyPages(original, verified, pages);
      if (inspectProtection(verified, result).protection)
        throw new RedactionError('residue');
      progress(pages.size + 1, pages.size + 2);
      if (
        inventory(verified, result).some((value) =>
          selected.has(value as SanitizationOption),
        )
      )
        throw new RedactionError('residue');
      verifyObjectResidue(verified, terms);
      let checkedImages = 0;
      if (stage || terms.length) {
        runtime ??= await PdfiumRedaction.open();
        const document = runtime.openDocument(result);
        try {
          if (
            runtime.fn.FPDF_GetPageCount(document.handle) !==
            original.pages.length
          )
            throw new RedactionError('residue');
          let scanned = 0;
          const samples = { samples: 0 };
          for (let page = 0; page < original.pages.length; page++) {
            const marks = pages.get(page);
            if (!marks && !terms.length) continue;
            const glyphs = runtime.page(document.handle, page, (handle) => {
              if (marks)
                checkedImages += checkImageSamples(
                  runtime!,
                  handle,
                  marks,
                  samples,
                );
              return runtime!.glyphs(handle);
            });
            scanned += glyphs.length;
            if (scanned > redactionPolicy.maxSearchCharacters)
              throw new RedactionError('resource-limit');
            if (
              marks &&
              (glyphs.some(
                (glyph) => glyph.text.trim() && isMarked(glyph, marks),
              ) ||
                readable(glyphs) !== stage!.expected.get(page))
            )
              throw new RedactionError('residue');
            const text = foldText(glyphs.map((glyph) => glyph.text).join(''));
            if (terms.some((term) => text.includes(term)))
              throw new RedactionError('residue');
          }
        } finally {
          document.close();
        }
      }
      progress(pages.size + 2, pages.size + 2);
      return {
        bytes: result,
        report: {
          markedPages: pages.size,
          textRegionsChecked: stage?.textRegionsChecked ?? 0,
          removedAnnotations: stage?.removedAnnotations ?? 0,
          checkedImages,
          checkedTerms: terms.length,
          sanitized: [...selected],
          unmarkedImageReusePossible: !!pages.size,
        },
      };
    } catch (error) {
      result.fill(0);
      throw error;
    }
  } finally {
    for (const bytes of scratch) bytes.fill(0);
    await runtime?.close();
  }
}
