import { PDFName, type PDFDocument } from 'pdf-lib';
import type { DigitalSignature, DigitalSignatureReport } from '@pdf/pdf-core';
import {
  hasHistoricalSignature,
  signatureGraph,
  signaturePolicy,
  signedRange,
} from './signature-structure';

const maxHashedBytes = 128 * 1024 * 1024;
const detached = new Set(['adbe.pkcs7.detached', 'ETSI.CAdES.detached']);

export async function inspectDigitalSignatures(
  pdf: PDFDocument,
  source: Uint8Array<ArrayBuffer>,
): Promise<DigitalSignatureReport> {
  const graph = signatureGraph(pdf);
  const signatures: DigitalSignature[] = [];
  let hashed = 0;
  for (const dict of graph.signatures) {
    const value = dict.lookup(PDFName.of('SubFilter'));
    const format =
      value instanceof PDFName ? value.decodeText().slice(0, 80) : undefined;
    const details = {
      ...(format ? { format } : {}),
      ...signaturePolicy(dict),
      trust: 'not-checked',
      timestamp: 'not-checked',
    } as const;
    const range = signedRange(dict, source);
    if (!range) {
      signatures.push({ ...details, integrity: 'malformed' });
      continue;
    }
    const size = range.holeStart + range.end - range.holeEnd;
    const coverage = {
      ...details,
      signedBytes: size,
      laterBytes: range.laterBytes,
    };
    if (!format || !detached.has(format)) {
      signatures.push({ ...coverage, integrity: 'unsupported' });
      continue;
    }
    if (hashed + size > maxHashedBytes) {
      signatures.push({ ...coverage, integrity: 'unchecked' });
      continue;
    }
    hashed += size;
    const { verifyDetachedCms } = await import('./signature-cms');
    const result = await verifyDetachedCms(new Uint8Array(range.cms), () => {
      const data = new Uint8Array(size);
      data.set(source.subarray(0, range.holeStart));
      data.set(source.subarray(range.holeEnd, range.end), range.holeStart);
      return data.buffer;
    });
    signatures.push({ ...coverage, ...result });
  }
  signatures.sort((a, b) => (b.laterBytes ?? -1) - (a.laterBytes ?? -1));
  const status =
    graph.certification || signatures.some(({ certification }) => certification)
      ? 'certified'
      : signatures.length
        ? 'signed'
        : graph.incomplete ||
            hasHistoricalSignature(source) ||
            pdf.catalog.has(PDFName.of('Perms'))
          ? 'unknown'
          : graph.emptyFields
            ? 'empty'
            : 'none';
  return { status, signatures, emptyFields: graph.emptyFields };
}
