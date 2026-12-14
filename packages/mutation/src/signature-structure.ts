import {
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFNull,
  PDFNumber,
  PDFRef,
  PDFStream,
  type PDFDocument,
  type PDFObject,
} from 'pdf-lib';
import { CompatibilityError, type DigitalSignature } from '@pdf/pdf-core';

const key = PDFName.of;
export const maxSignatures = 24;
export const maxCmsBytes = 512 * 1024;
const maxGraph = 100_000;
const decoder = new TextDecoder('latin1');

export function hasHistoricalSignature(bytes: Uint8Array): boolean {
  // Incremental PDFs can replace a formerly signed object in the active xref.
  // Limit the additional scan to undecoded file bytes and reject ambiguous edits.
  const marker = /\/ByteRange\s*\[\s*0\s+\d+\s+\d+\s+\d+/;
  for (let offset = 0; offset < bytes.length; offset += 65536) {
    if (
      marker.test(
        decoder
          .decode(bytes.subarray(offset, offset + 65792))
          .replaceAll('\0', ' '),
      )
    )
      return true;
  }
  return false;
}

export function requireNoHistoricalSignature(bytes: Uint8Array): void {
  if (hasHistoricalSignature(bytes))
    throw new CompatibilityError('signature-signed');
}

export function signatureGraph(pdf: Pick<PDFDocument, 'context' | 'catalog'>) {
  const objects = pdf.context.enumerateIndirectObjects();
  const visited = new Set<PDFObject>();
  const signatures = new Set<PDFDict>();
  let emptyFields = 0;
  let incomplete = objects.length > maxGraph;
  const stack: PDFObject[] = incomplete
    ? []
    : objects.map(([, value]) => value);
  while (stack.length) {
    if (visited.size >= maxGraph || stack.length > maxGraph) {
      incomplete = true;
      break;
    }
    const value = stack.pop()!;
    if (visited.has(value)) continue;
    visited.add(value);
    if (value instanceof PDFRef) {
      const resolved = pdf.context.lookup(value);
      if (resolved) stack.push(resolved);
    } else if (value instanceof PDFStream) stack.push(value.dict);
    else if (value instanceof PDFArray) {
      if (value.size() > maxGraph - stack.length) {
        incomplete = true;
        break;
      }
      for (const entry of value.asArray()) stack.push(entry);
    } else if (value instanceof PDFDict) {
      if (
        value.lookup(key('Type')) === key('Sig') ||
        value.has(key('ByteRange'))
      )
        signatures.add(value);
      if (value.lookup(key('FT')) === key('Sig')) {
        const raw = value.get(key('V'), true);
        const signed = pdf.context.lookup(raw);
        if (!raw || raw === PDFNull) emptyFields++;
        else if (signed instanceof PDFDict) signatures.add(signed);
        else incomplete = true;
      }
      if (signatures.size > maxSignatures) {
        incomplete = true;
        break;
      }
      for (const [, field] of value.entries()) stack.push(field);
    }
  }
  const perms = pdf.catalog.lookup(key('Perms'));
  const certification =
    perms instanceof PDFDict ? perms.lookup(key('DocMDP')) : undefined;
  if (certification instanceof PDFDict) signatures.add(certification);
  return {
    signatures: [...signatures].slice(0, maxSignatures),
    emptyFields,
    certification,
    incomplete,
  };
}

export function signaturePolicy(
  dict: PDFDict,
): Pick<DigitalSignature, 'fieldLocked' | 'certification'> {
  let fieldLocked = false;
  let certification: 1 | 2 | 3 | undefined;
  const references = dict.lookup(key('Reference'));
  if (references instanceof PDFArray && references.size() <= 32) {
    for (const item of references.asArray()) {
      const reference = dict.context.lookup(item);
      if (!(reference instanceof PDFDict)) continue;
      const method = reference.lookup(key('TransformMethod'));
      if (method === key('FieldMDP')) fieldLocked = true;
      if (method !== key('DocMDP')) continue;
      const params = reference.lookup(key('TransformParams'));
      const permission =
        params instanceof PDFDict ? params.lookup(key('P')) : undefined;
      const p =
        permission instanceof PDFNumber ? permission.asNumber() : undefined;
      if (p === 1 || p === 2 || p === 3) certification = p;
    }
  }
  return { fieldLocked, ...(certification ? { certification } : {}) };
}

export function signedRange(dict: PDFDict, source: Uint8Array) {
  const value = dict.lookup(key('ByteRange'));
  const stored = dict.lookup(key('Contents'));
  if (
    !(value instanceof PDFArray) ||
    value.size() !== 4 ||
    !(stored instanceof PDFHexString)
  )
    return;
  const entries = value
    .asArray()
    .map((entry) => (entry instanceof PDFNumber ? entry.asNumber() : NaN));
  const [start, holeStart, holeEnd, tail] = entries as [
    number,
    number,
    number,
    number,
  ];
  if (
    entries.some((n) => !Number.isSafeInteger(n) || n < 0) ||
    start !== 0 ||
    holeStart < 8 ||
    holeEnd <= holeStart + 2 ||
    holeEnd - holeStart > 2 * maxCmsBytes + 4096 ||
    holeEnd > source.length ||
    tail < 1 ||
    tail > source.length - holeEnd
  )
    return;
  const end = holeEnd + tail;
  if (
    !/startxref[\r\n\t ]+\d+[\r\n\t ]+%%EOF[\r\n\t ]*$/.test(
      decoder.decode(source.subarray(Math.max(holeEnd, end - 1024), end)),
    )
  )
    return;
  const gap = decoder.decode(source.subarray(holeStart, holeEnd));
  const keyPrefix = decoder.decode(
    source.subarray(Math.max(0, holeStart - 256), holeStart),
  );
  if (!/\/Contents\s*$/.test(keyPrefix) || !/^<[0-9a-f\r\n\t ]+>$/i.test(gap))
    return;
  const hex = gap.slice(1, -1).replace(/[\r\n\t ]/g, '');
  if (
    hex.length % 2 ||
    hex.length > 2 * maxCmsBytes ||
    hex.toUpperCase() !==
      stored
        .asString()
        .replace(/[\r\n\t ]/g, '')
        .toUpperCase()
  )
    return;
  const laterBytes =
    /^[\r\n\t ]*$/.test(
      decoder.decode(source.subarray(end, Math.min(source.length, end + 256))),
    ) && source.length - end <= 256
      ? 0
      : source.length - end;
  return { holeStart, holeEnd, end, laterBytes, cms: stored.asBytes() };
}
