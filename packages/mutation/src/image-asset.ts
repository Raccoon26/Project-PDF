import {
  MutationError,
  inspectImage,
  type ImageInfo,
  type ImageAsset,
} from '@pdf/pdf-core';
/** Strip personal JPEG application metadata without decoding/recompressing its DCT samples. */
export function stripJpegMetadata(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  if (bytes[0] !== 255 || bytes[1] !== 216)
    throw new MutationError('invalid-output');
  const parts: Uint8Array[] = [bytes.subarray(0, 2)];
  let offset = 2;
  while (offset < bytes.length) {
    const start = offset;
    if (bytes[offset++] !== 255) throw new MutationError('invalid-output');
    while (bytes[offset] === 255) offset++;
    const marker = bytes[offset++]!;
    if (marker === 0xda || marker === 0xd9) {
      parts.push(bytes.subarray(start));
      break;
    }
    const length = (bytes[offset]! << 8) | bytes[offset + 1]!;
    if (length < 2 || offset + length > bytes.length)
      throw new MutationError('invalid-output');
    offset += length;
    // Only ICC APP2 is needed for color interpretation. Other APP2 segments can
    // contain unrelated private data and must not be copied into the PDF.
    const icc =
      marker === 0xe2 &&
      String.fromCharCode(
        ...bytes.subarray(offset - length + 2, offset - length + 14),
      ) === 'ICC_PROFILE\0';
    if (!(
      (marker >= 0xe1 && marker <= 0xef && marker !== 0xee && !icc) ||
      marker === 0xfe
    ))
      parts.push(bytes.subarray(start, offset));
  }
  const output = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let n = 0;
  for (const p of parts) {
    output.set(p, n);
    n += p.length;
  }
  return output;
}
export function stripPngMetadata(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const parts = [bytes.subarray(0, 8)];
  let offset = 8;
  while (offset < bytes.length) {
    if (offset + 12 > bytes.length) throw new MutationError('invalid-output');
    const length = new DataView(
      bytes.buffer,
      bytes.byteOffset + offset,
      4,
    ).getUint32(0);
    if (length > bytes.length - offset - 12)
      throw new MutationError('invalid-output');
    const type = new TextDecoder('ascii').decode(
      bytes.subarray(offset + 4, offset + 8),
    );
    if (!['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME'].includes(type))
      parts.push(bytes.subarray(offset, offset + 12 + length));
    offset += 12 + length;
  }
  const result = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let n = 0;
  for (const p of parts) {
    result.set(p, n);
    n += p.length;
  }
  return result;
}
export async function prepareImageAsset(
  bytes: Uint8Array,
  info: ImageInfo,
): Promise<ImageAsset> {
  let blob: Blob,
    orientation = info.orientation,
    format: 'png' | 'jpeg';
  if (info.format === 'jpeg') {
    blob = new Blob([stripJpegMetadata(bytes)], { type: 'image/jpeg' });
    format = 'jpeg';
  } else {
    blob = new Blob(
      [info.format === 'png' ? stripPngMetadata(bytes) : new Uint8Array(bytes)],
      { type: `image/${info.format}` },
    );
    format = 'png';
  }
  const bitmap = await createImageBitmap(blob);
  try {
    if (bitmap.width * bitmap.height !== info.width * info.height)
      throw new MutationError('invalid-output');
    if (info.format === 'webp') {
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const drawing = canvas.getContext('2d');
      if (!drawing) throw new MutationError('unsupported-feature');
      drawing.drawImage(bitmap, 0, 0);
      blob = await canvas.convertToBlob({ type: 'image/png' });
      canvas.width = canvas.height = 1;
      orientation = 1;
    }
    const ratio = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
    const canvas = new OffscreenCanvas(
      Math.max(1, Math.round(bitmap.width * ratio)),
      Math.max(1, Math.round(bitmap.height * ratio)),
    );
    const drawing = canvas.getContext('2d');
    if (!drawing) throw new MutationError('unsupported-feature');
    drawing.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const preview = await canvas.convertToBlob({ type: 'image/png' });
    canvas.width = canvas.height = 1;
    const checked = inspectImage(new Uint8Array(await blob.arrayBuffer()));
    const id = Array.from(
      new Uint8Array(
        await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()),
      ),
      (b) => b.toString(16).padStart(2, '0'),
    ).join('');
    return {
      id: `${id}:${orientation}`,
      blob,
      preview,
      format,
      width: checked.width,
      height: checked.height,
      orientation,
    };
  } finally {
    bitmap.close();
  }
}
