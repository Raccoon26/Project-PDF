import {
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFString,
  type PDFObject,
} from 'pdf-lib';
import {
  CompatibilityError,
  DocumentSecurityError,
  type CapabilityReason,
} from '@pdf/pdf-core';
import { scanObjects } from './compatibility';
import type { CompressionPdf } from './compression-parser';
import { name } from './compression-streams';
import { hasHistoricalSignature, signatureGraph } from './signature-structure';

const maxGraph = 160_000;
const invalidOutput = () => new DocumentSecurityError('invalid-output');

export function inspectProtection(pdf: CompressionPdf, original: Uint8Array) {
  const signature = signatureGraph(pdf);
  const signed =
    !!signature.signatures.length || hasHistoricalSignature(original);
  let protection: CapabilityReason | undefined;
  if (signature.certification || pdf.catalog.has(name('Perms')))
    protection = 'signature-certified';
  else if (signed) protection = 'signature-signed';
  else if (signature.emptyFields) protection = 'signature-field';
  else if (signature.incomplete) protection = 'structure-limit';
  else if (pdf.catalog.AcroForm()?.has(name('XFA'))) protection = 'forms-xfa';
  if (!protection) {
    try {
      scanObjects(pdf, { retainAttachments: true });
      for (const [, item] of pdf.context.enumerateIndirectObjects()) {
        if (item instanceof PDFRawStream && item.dict.has(name('F')))
          throw new CompatibilityError('catalog-unknown');
        if (item instanceof PDFDict && item.has(name('Lock')))
          throw new CompatibilityError('signature-certified');
      }
    } catch (error) {
      protection =
        error instanceof CompatibilityError ? error.reason : 'structure-limit';
    }
  }
  return {
    signed,
    signatureFields: !!signature.emptyFields || signed,
    protection,
  };
}

export function checkSingleRevision(bytes: Uint8Array) {
  const marker =
    /(?:^|[\r\n])startxref[\t \r\n]+\d+[\t \r\n]+%%EOF(?=[\r\n]|$)/gu;
  const decoder = new TextDecoder('latin1');
  let revisions = 0;
  for (let offset = 0; offset < bytes.length; offset += 65_536) {
    const part = decoder.decode(bytes.subarray(offset, offset + 65_792));
    for (const item of part.matchAll(marker)) {
      if (item.index < 65_536 && ++revisions > 1) return false;
    }
  }
  return revisions === 1;
}

const equalBytes = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((byte, i) => byte === b[i]);
const string = (value: PDFObject) =>
  value instanceof PDFHexString || value instanceof PDFString;

/** Check the reachable values and shared references, without depending on output object numbers. */
export function verifyPreservation(
  before: CompressionPdf,
  after: CompressionPdf,
  addedExtensions: boolean,
) {
  if (before.pages.length !== after.pages.length) throw invalidOutput();
  type Pair = readonly [PDFObject, PDFObject];
  const pending: Pair[] = [[before.catalog, after.catalog]];
  const aInfo = before.context.trailerInfo.Info;
  const bInfo = after.context.trailerInfo.Info;
  if (aInfo && bInfo) pending.push([aInfo, bInfo]);
  else if (aInfo || bInfo) throw invalidOutput();
  const oldRefs = new Map<PDFRef, PDFRef>();
  const newRefs = new Map<PDFRef, PDFRef>();
  let visited = 0;
  function matchDict(a: PDFDict, b: PDFDict, stream = false) {
    const skip = (key: string) =>
      (stream && key === 'Length') ||
      (addedExtensions &&
        a === before.catalog &&
        key === 'Extensions' &&
        !a.has(name(key)));
    const aa = a.entries().filter(([key]) => !skip(key.decodeText()));
    if (aa.length !== b.keys().filter((key) => !skip(key.decodeText())).length)
      throw invalidOutput();
    for (const [key, value] of aa) {
      const other = b.get(key, true);
      if (!other) throw invalidOutput();
      pending.push([value, other]);
    }
  }
  while (pending.length) {
    if (++visited > maxGraph || pending.length > maxGraph)
      throw invalidOutput();
    const [a, b] = pending.pop()!;
    if (a instanceof PDFRef && b instanceof PDFRef) {
      if (oldRefs.has(a) || newRefs.has(b)) {
        if (oldRefs.get(a) !== b || newRefs.get(b) !== a) throw invalidOutput();
      } else {
        const resolvedA = before.context.lookup(a);
        const resolvedB = after.context.lookup(b);
        if (!resolvedA || !resolvedB) throw invalidOutput();
        oldRefs.set(a, b);
        newRefs.set(b, a);
        pending.push([resolvedA, resolvedB]);
      }
    } else if (a instanceof PDFArray && b instanceof PDFArray) {
      if (a.size() !== b.size() || pending.length + a.size() > maxGraph)
        throw invalidOutput();
      for (let index = 0; index < a.size(); index++)
        pending.push([a.get(index), b.get(index)]);
    } else if (a instanceof PDFRawStream && b instanceof PDFRawStream) {
      if (!equalBytes(a.contents, b.contents)) throw invalidOutput();
      matchDict(a.dict, b.dict, true);
    } else if (a instanceof PDFDict && b instanceof PDFDict) matchDict(a, b);
    else if (a instanceof PDFNumber && b instanceof PDFNumber) {
      if (a.asNumber() !== b.asNumber()) throw invalidOutput();
    } else if (string(a) && string(b)) {
      if (
        !equalBytes(
          (a as PDFHexString).asBytes(),
          (b as PDFHexString).asBytes(),
        )
      )
        throw invalidOutput();
    } else if (
      a instanceof PDFRef ||
      b instanceof PDFRef ||
      a.constructor !== b.constructor ||
      a.toString() !== b.toString()
    )
      throw invalidOutput();
  }
}

/** Leaving an older metadata object reachable can defeat selective removal. */
export function requirePrivateMetadata(
  pdf: CompressionPdf,
  old: PDFObject | undefined,
  replacement: PDFObject | undefined,
) {
  if (!old || old === replacement) return;
  const targets = new Set([old, pdf.context.lookup(old)]);
  const seen = new Set<PDFObject>();
  const pending: PDFObject[] = [pdf.catalog];
  if (pdf.context.trailerInfo.Info) pending.push(pdf.context.trailerInfo.Info);
  while (pending.length) {
    const value = pending.pop()!;
    if (seen.has(value)) continue;
    if (
      targets.has(value) ||
      seen.size >= maxGraph ||
      pending.length >= maxGraph
    )
      throw new DocumentSecurityError('unsupported-feature');
    seen.add(value);
    if (value instanceof PDFRef) {
      const item = pdf.context.lookup(value);
      if (item) pending.push(item);
    } else if (value instanceof PDFDict) {
      for (const [, item] of value.entries()) pending.push(item);
    } else if (value instanceof PDFArray) {
      for (const item of value.asArray()) pending.push(item);
    } else if (value instanceof PDFRawStream) pending.push(value.dict);
  }
}
