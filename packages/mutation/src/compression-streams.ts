import { Inflate } from 'pako';
import { PDFArray, PDFName, PDFNull, type PDFRawStream } from 'pdf-lib';
import { MutationError } from '@pdf/pdf-core';

export const name = PDFName.of;
export function plainFilter(stream: PDFRawStream) {
  let filter = stream.dict.lookup(name('Filter'));
  if (filter instanceof PDFArray && filter.size() === 1)
    filter = filter.lookup(0);
  return filter;
}
export function hasDecodeParameters(stream: PDFRawStream): boolean {
  const params = stream.dict.lookup(name('DecodeParms'));
  return (
    !!params &&
    params !== PDFNull &&
    !(
      params instanceof PDFArray &&
      params.size() === 1 &&
      params.get(0) === PDFNull
    )
  );
}
export function boundedInflate(input: Uint8Array, limit: number, keep = true) {
  const inflater = new Inflate({ chunkSize: 32 * 1024 });
  const chunks: Uint8Array[] = [];
  let total = 0;
  inflater.onData = (chunk) => {
    total += chunk.length;
    if (total > limit) throw new MutationError('memory-pressure');
    if (keep) chunks.push(chunk);
  };
  if (!inflater.push(input, true) || inflater.err || !inflater.ended)
    throw new MutationError('invalid-pdf');
  const bytes = keep ? new Uint8Array(total) : undefined;
  let offset = 0;
  for (const chunk of chunks) {
    bytes!.set(chunk, offset);
    offset += chunk.length;
  }
  return { bytes, total };
}
export function readPlainStream(
  stream: PDFRawStream,
  limit: number,
): Uint8Array | undefined {
  const filter = plainFilter(stream);
  if (stream.dict.has(name('F')) || hasDecodeParameters(stream)) return;
  if (filter === name('FlateDecode'))
    return boundedInflate(stream.contents, limit).bytes!;
  if (!filter && stream.contents.length <= limit) return stream.contents;
}
