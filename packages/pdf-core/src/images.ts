import { jpegColorProfile, validateRgbProfile } from './image-color';
import { MutationError } from './mutation';
import type { JobContext } from '@pdf/core';
export type ImageFormat = 'png' | 'jpeg' | 'webp';
export interface ImageInfo {
  readonly format: ImageFormat;
  readonly width: number;
  readonly height: number;
  readonly orientation: number;
}
export interface ImagePdfOptions {
  readonly paper: 'original' | 'a4' | 'letter' | 'custom';
  readonly width: number;
  readonly height: number;
  readonly landscape: boolean;
  readonly margin: number;
  readonly fit: 'contain' | 'cover';
}
export interface ImagePreview extends ImageInfo {
  readonly thumbnail: Blob;
}
export interface ImageConversionEngine {
  inspect(file: File, context: JobContext): Promise<ImagePreview>;
  createPdf(
    files: readonly File[],
    options: ImagePdfOptions,
    context: JobContext,
  ): Promise<Uint8Array<ArrayBuffer>>;
}
export const imagePolicy = Object.freeze({
  maxFiles: 200,
  maxFileBytes: 64 * 1024 * 1024,
  maxTotalBytes: 128 * 1024 * 1024,
  maxPixels: 32_000_000,
  maxDimension: 16_384,
});
export function imageMime(format: ImageFormat): string {
  return `image/${format}`;
}
export function imageExtension(format: ImageFormat): 'png' | 'jpg' | 'webp' {
  return format === 'jpeg' ? 'jpg' : format;
}
function invalid(): never {
  throw new MutationError('invalid-output');
}
/** Parse dimensions before invoking a decoder. Never trust extension/MIME or allocate from unchecked headers. */
export function inspectImage(
  bytes: Uint8Array,
  maxPixels: number = imagePolicy.maxPixels,
  preserveColorProfile = false,
): ImageInfo {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (offset: number, count: number) =>
    String.fromCharCode(...bytes.subarray(offset, offset + count));
  let format: ImageFormat,
    width = 0,
    height = 0,
    orientation = 1;
  if (
    bytes.length >= 33 &&
    bytes[0] === 137 &&
    ascii(1, 7) === 'PNG\r\n\x1a\n'
  ) {
    format = 'png';
    if (v.getUint32(8) !== 13 || ascii(12, 4) !== 'IHDR') invalid();
    if (bytes[24] === 16) throw new MutationError('unsupported-feature');
    width = v.getUint32(16);
    height = v.getUint32(20);
    let end = false;
    for (let p = 8; p + 12 <= bytes.length;) {
      const size = v.getUint32(p),
        type = ascii(p + 4, 4);
      if (p + size + 12 > bytes.length) invalid();
      if (type === 'acTL' || type === 'eXIf')
        throw new MutationError('unsupported-feature');
      // ICC profiles require a color-managed embedding path; never silently discard them.
      if (type === 'iCCP' && !preserveColorProfile)
        throw new MutationError('unsupported-feature');
      if (
        type === 'gAMA' &&
        (size !== 4 || Math.abs(v.getUint32(p + 8) - 45455) > 1)
      )
        throw new MutationError('unsupported-feature');
      if (type === 'cHRM') {
        const srgb = [31270, 32900, 64000, 33000, 30000, 60000, 15000, 6000];
        if (
          size !== 32 ||
          srgb.some(
            (value, i) => Math.abs(v.getUint32(p + 8 + i * 4) - value) > 1,
          )
        )
          throw new MutationError('unsupported-feature');
      }
      p += size + 12;
      if (type === 'IEND') {
        end = p === bytes.length;
        break;
      }
    }
    if (!end) invalid();
  } else if (bytes.length >= 4 && bytes[0] === 255 && bytes[1] === 216) {
    format = 'jpeg';
    for (let p = 2; p + 4 <= bytes.length;) {
      if (bytes[p++] !== 255) invalid();
      while (bytes[p] === 255) p++;
      const marker = bytes[p++]!;
      if (marker === 218 || marker === 217) break;
      const length = v.getUint16(p);
      if (length < 2 || p + length > bytes.length) invalid();
      if ([192, 193, 194].includes(marker)) {
        if (length < 8) invalid();
        height = v.getUint16(p + 3);
        width = v.getUint16(p + 5);
        if (![1, 3].includes(bytes[p + 7]!))
          throw new MutationError('unsupported-feature');
      }
      if (marker === 225 && ascii(p + 2, 6) === 'Exif\0\0') {
        const base = p + 8,
          end = p + length;
        if (base + 8 > end) invalid();
        const little = ascii(base, 2) === 'II';
        if (
          (!little && ascii(base, 2) !== 'MM') ||
          v.getUint16(base + 2, little) !== 42
        )
          invalid();
        const directory = base + v.getUint32(base + 4, little);
        if (directory < base + 8 || directory + 2 > end) invalid();
        const entries = v.getUint16(directory, little);
        if (directory + 2 + entries * 12 + 4 > end) invalid();
        for (let i = 0; i < entries; i++) {
          const pos = directory + 2 + i * 12;
          if (v.getUint16(pos, little) === 274) {
            if (
              v.getUint16(pos + 2, little) !== 3 ||
              v.getUint32(pos + 4, little) !== 1
            )
              invalid();
            orientation = v.getUint16(pos + 8, little);
            if (orientation < 1 || orientation > 8) invalid();
          }
        }
      }
      p += length;
    }
    if (!preserveColorProfile) jpegColorProfile(bytes);
  } else if (
    bytes.length >= 30 &&
    ascii(0, 4) === 'RIFF' &&
    ascii(8, 4) === 'WEBP'
  ) {
    format = 'webp';
    if (v.getUint32(4, true) + 8 !== bytes.length) invalid();
    const type = ascii(12, 4);
    if (type === 'VP8X') {
      if (bytes[20]! & (2 | 8)) throw new MutationError('unsupported-feature'); // animation and EXIF are explicitly unsupported
      width = 1 + bytes[24]! + bytes[25]! * 256 + bytes[26]! * 65536;
      height = 1 + bytes[27]! + bytes[28]! * 256 + bytes[29]! * 65536;
    } else if (type === 'VP8 ' && ascii(23, 3) === '\x9d\x01\x2a') {
      width = v.getUint16(26, true) & 16383;
      height = v.getUint16(28, true) & 16383;
    } else if (type === 'VP8L' && bytes[20] === 47) {
      const bits = v.getUint32(21, true);
      width = 1 + (bits & 16383);
      height = 1 + ((bits >>> 14) & 16383);
    } else invalid();
    for (let p = 12; p + 8 <= bytes.length;) {
      const size = v.getUint32(p + 4, true),
        type = ascii(p, 4);
      if (p + size + 8 > bytes.length) invalid();
      if (['ANIM', 'ANMF', 'EXIF'].includes(type))
        throw new MutationError('unsupported-feature');
      if (type === 'ICCP' && !preserveColorProfile)
        validateRgbProfile(bytes.subarray(p + 8, p + 8 + size), true);
      p += 8 + size + (size % 2);
    }
  } else throw new MutationError('unsupported-feature');
  if (!width || !height) invalid();
  if (
    width > imagePolicy.maxDimension ||
    height > imagePolicy.maxDimension ||
    width * height > Math.min(maxPixels, imagePolicy.maxPixels)
  )
    throw new MutationError('memory-pressure');
  return { format, width, height, orientation };
}
export function imageLayout(info: ImageInfo, options: ImagePdfOptions) {
  const swap = info.orientation >= 5;
  const sourceWidth = swap ? info.height : info.width,
    sourceHeight = swap ? info.width : info.height;
  let [width, height] =
    options.paper === 'original'
      ? [sourceWidth * 0.75, sourceHeight * 0.75]
      : options.paper === 'a4'
        ? [595.2756, 841.8898]
        : options.paper === 'letter'
          ? [612, 792]
          : [options.width, options.height];
  if (options.paper !== 'original' && options.landscape)
    [width, height] = [Math.max(width!, height!), Math.min(width!, height!)];
  if (
    ![width, height, options.margin].every(Number.isFinite) ||
    width! <= 0 ||
    height! <= 0 ||
    width! > 14400 ||
    height! > 14400 ||
    options.margin < 0 ||
    2 * options.margin >= Math.min(width!, height!)
  )
    throw new MutationError('invalid-operation');
  const availableWidth = width! - 2 * options.margin,
    availableHeight = height! - 2 * options.margin;
  const scale = (options.fit === 'cover' ? Math.max : Math.min)(
    availableWidth / sourceWidth,
    availableHeight / sourceHeight,
  );
  const drawWidth = sourceWidth * scale,
    drawHeight = sourceHeight * scale;
  return {
    width: width!,
    height: height!,
    x: (width! - drawWidth) / 2,
    y: (height! - drawHeight) / 2,
    drawWidth,
    drawHeight,
    margin: options.margin,
    availableWidth,
    availableHeight,
  };
}
export function exportPixels(
  width: number,
  height: number,
  dpi: number,
  maxPixels: number,
) {
  if (
    !Number.isFinite(dpi) ||
    dpi < 36 ||
    dpi > 600 ||
    ![width, height].every((n) => Number.isFinite(n) && n > 0)
  )
    throw new MutationError('invalid-operation');
  const w = Math.ceil((width * dpi) / 72),
    h = Math.ceil((height * dpi) / 72);
  if (
    w > imagePolicy.maxDimension ||
    h > imagePolicy.maxDimension ||
    w * h > maxPixels
  )
    throw new MutationError('memory-pressure');
  return { width: w, height: h };
}
