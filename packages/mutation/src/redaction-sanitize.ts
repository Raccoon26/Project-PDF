import {
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFRawStream,
  PDFRef,
  PDFString,
  PDFWriter,
  type PDFObject,
} from 'pdf-lib';
import {
  RedactionError,
  type RedactionCategory,
  type SanitizationOption,
} from '@pdf/pdf-core';
import type { CompressionPdf } from './compression-parser';
import { name, readPlainStream } from './compression-streams';
import { checkSingleRevision } from './security-structure';

const actions = new Set([
  'JavaScript',
  'SubmitForm',
  'ImportData',
  'Launch',
  'GoToR',
  'GoToE',
  'ResetForm',
  'URI',
  'Rendition',
  'Movie',
  'Sound',
]);
const fieldValues = ['V', 'DV', 'RV', 'I', 'TI', 'AP', 'AS'] as const;
const commentTypes = new Set([
  'Text',
  'FreeText',
  'Line',
  'Square',
  'Circle',
  'Polygon',
  'PolyLine',
  'Highlight',
  'Underline',
  'Squiggly',
  'StrikeOut',
  'Stamp',
  'Caret',
  'Ink',
  'Popup',
]);
const maxNodes = 100_000;
const textDecoder = new TextDecoder('utf-8');
const latinDecoder = new TextDecoder('latin1');
const utf16Decoder = new TextDecoder('utf-16be');

export function* reachableObjects(pdf: CompressionPdf) {
  const stack: PDFObject[] = [pdf.catalog];
  const info = pdf.context.trailerInfo.Info;
  if (info) stack.push(info);
  const seen = new Set<PDFObject>();
  while (stack.length) {
    const entry = stack.pop()!;
    if (seen.has(entry)) continue;
    if (seen.size >= maxNodes || stack.length > maxNodes)
      throw new RedactionError('resource-limit');
    seen.add(entry);
    if (entry instanceof PDFRef) {
      const resolved = pdf.context.lookup(entry);
      if (!resolved) throw new RedactionError('unsupported');
      stack.push(resolved);
    } else {
      yield entry;
      if (entry instanceof PDFRawStream) stack.push(entry.dict);
      else if (entry instanceof PDFDict) {
        for (const [, value] of entry.entries()) stack.push(value);
      } else if (entry instanceof PDFArray) {
        if (entry.size() > maxNodes - stack.length)
          throw new RedactionError('resource-limit');
        for (const value of entry.asArray()) stack.push(value);
      }
    }
  }
}

function valueName(entry: PDFObject | undefined) {
  return entry instanceof PDFName ? entry.decodeText() : undefined;
}

function riskyAction(value: PDFObject | undefined) {
  return (
    value instanceof PDFDict &&
    actions.has(valueName(value.lookup(name('S'))) ?? '')
  );
}

function fields(pdf: CompressionPdf) {
  const form = pdf.catalog.AcroForm();
  if (!form) return [];
  const roots = form.lookup(name('Fields'));
  if (!(roots instanceof PDFArray)) throw new RedactionError('unsupported');
  const stack = [...roots.asArray()];
  const seen = new Set<PDFDict>();
  while (stack.length) {
    const value = pdf.context.lookup(stack.pop());
    if (!(value instanceof PDFDict) || seen.has(value) || seen.size > 20_000)
      throw new RedactionError('unsupported');
    seen.add(value);
    const kids = value.lookup(name('Kids'));
    if (kids !== undefined) {
      if (!(kids instanceof PDFArray) || kids.size() > 20_000 - stack.length)
        throw new RedactionError('unsupported');
      for (const kid of kids.asArray()) stack.push(kid);
    }
  }
  return [...seen];
}

function annotationLists(pdf: CompressionPdf) {
  return pdf.pages.flatMap((page) => {
    const list = page.lookup(name('Annots'));
    if (!list) return [];
    if (!(list instanceof PDFArray)) throw new RedactionError('unsupported');
    return [{ page, list }];
  });
}
function isComment(item: PDFDict) {
  const subtype = valueName(item.lookup(name('Subtype')));
  return subtype !== undefined && commentTypes.has(subtype);
}

export function inventory(pdf: CompressionPdf, bytes: Uint8Array) {
  const categories = new Set<RedactionCategory>();
  if (pdf.context.trailerInfo.Info || pdf.catalog.has(name('Lang')))
    categories.add('metadata');
  if (pdf.catalog.has(name('OCProperties'))) categories.add('layers');
  if (pdf.catalog.has(name('StructTreeRoot'))) categories.add('tags');
  if (!checkSingleRevision(bytes)) categories.add('revisions');
  for (const field of fields(pdf)) {
    if (fieldValues.some((key) => field.has(name(key))))
      categories.add('formValues');
  }
  for (const { list } of annotationLists(pdf)) {
    for (const ref of list.asArray()) {
      const item = pdf.context.lookup(ref);
      if (item instanceof PDFDict && isComment(item))
        categories.add('comments');
    }
  }
  for (const value of reachableObjects(pdf)) {
    if (!(value instanceof PDFDict)) continue;
    if (value.has(name('Metadata'))) categories.add('metadata');
    if (
      value.has(name('EF')) ||
      value.has(name('AF')) ||
      value.has(name('EmbeddedFiles')) ||
      value.lookup(name('Type')) === name('EmbeddedFile')
    )
      categories.add('attachments');
    if (value.has(name('Thumb'))) categories.add('thumbnails');
    if (
      value.has(name('AA')) ||
      value.has(name('JavaScript')) ||
      riskyAction(value)
    )
      categories.add('actions');
  }
  return [...categories];
}

export function sanitize(
  pdf: CompressionPdf,
  options: ReadonlySet<SanitizationOption>,
) {
  if (options.has('metadata')) {
    delete pdf.context.trailerInfo.Info;
    pdf.catalog.delete(name('Lang'));
  }
  if (options.has('formValues')) {
    for (const field of fields(pdf)) {
      for (const key of fieldValues) field.delete(name(key));
    }
  }
  for (const { page, list } of annotationLists(pdf)) {
    if (!options.has('comments') && !options.has('attachments')) break;
    const retained: PDFObject[] = [];
    for (const raw of list.asArray()) {
      const item = pdf.context.lookup(raw);
      if (!(item instanceof PDFDict)) throw new RedactionError('unsupported');
      if (options.has('comments') && isComment(item)) continue;
      if (
        options.has('attachments') &&
        item.lookup(name('Subtype')) === name('FileAttachment')
      )
        continue;
      if (options.has('comments')) {
        item.delete(name('Popup'));
        item.delete(name('IRT'));
      }
      retained.push(raw);
    }
    if (retained.length) page.set(name('Annots'), pdf.context.obj(retained));
    else page.delete(name('Annots'));
  }
  for (const value of [...reachableObjects(pdf)]) {
    if (!(value instanceof PDFDict)) continue;
    if (options.has('metadata')) value.delete(name('Metadata'));
    if (options.has('thumbnails')) value.delete(name('Thumb'));
    if (options.has('attachments')) {
      value.delete(name('AF'));
      value.delete(name('EmbeddedFiles'));
    }
    if (options.has('actions')) {
      value.delete(name('AA'));
      value.delete(name('JavaScript'));
      for (const key of ['A', 'OpenAction', 'Next']) {
        const action = value.lookup(name(key));
        if (
          riskyAction(action) ||
          (key === 'Next' &&
            action instanceof PDFArray &&
            action
              .asArray()
              .some((item) => riskyAction(pdf.context.lookup(item))))
        )
          value.delete(name(key));
      }
    }
  }
}

/** Emit only reachable objects without carrying old xrefs, trailers or orphan streams forward. */
export async function serializeSanitized(pdf: CompressionPdf) {
  const known = new Set(reachableObjects(pdf));
  let highest = 0;
  for (const [ref, value] of pdf.context.enumerateIndirectObjects()) {
    if (!known.has(value)) pdf.context.delete(ref);
    else highest = Math.max(highest, ref.objectNumber);
  }
  // PDFWriter uses this value for trailer /Size, even after the highest
  // object was detached. Keep it consistent with the rewritten xref.
  pdf.context.largestObjectNumber = highest;
  const bytes = await PDFWriter.forContext(
    pdf.context,
    512,
  ).serializeToBuffer();
  bytes[7] = pdf.version.charCodeAt(7);
  return bytes;
}

export const foldText = (value: string) =>
  value.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim();

export function verifyObjectResidue(
  pdf: CompressionPdf,
  terms: readonly string[],
) {
  if (!terms.length) return;
  let total = 0;
  const contains = (value: string) => {
    const normalized = foldText(value);
    if (terms.some((term) => normalized.includes(term)))
      throw new RedactionError('residue');
  };
  for (const value of reachableObjects(pdf)) {
    if (value instanceof PDFString || value instanceof PDFHexString)
      contains(value.decodeText());
    else if (value instanceof PDFName) contains(value.decodeText());
    else if (value instanceof PDFDict) {
      for (const key of value.keys()) contains(key.decodeText());
    } else if (
      value instanceof PDFRawStream &&
      value.dict.lookup(name('Subtype')) !== name('Image')
    ) {
      const remaining = Math.min(8 * 1024 * 1024, 32 * 1024 * 1024 - total);
      if (remaining <= 0) throw new RedactionError('resource-limit');
      const raw = readPlainStream(value, remaining);
      if (!raw) {
        if (
          value.dict.lookup(name('Type')) === name('Metadata') ||
          value.dict.lookup(name('Type')) === name('EmbeddedFile')
        )
          throw new RedactionError('unsupported');
        continue;
      }
      total += raw.length;
      contains(textDecoder.decode(raw));
      contains(latinDecoder.decode(raw));
      if (raw[0] === 0xfe && raw[1] === 0xff)
        contains(utf16Decoder.decode(raw));
    }
  }
}
