import { PDFNumber, PDFRawStream, type PDFContext } from 'pdf-lib';
import {
  compressionPolicy,
  inspectImage,
  jpegColorProfile,
  type CompressionOptions,
} from '@pdf/pdf-core';
import {
  hasDecodeParameters,
  name,
  plainFilter,
  readPlainStream,
} from './compression-streams';

const dimensions = (stream: PDFRawStream, key: string) => {
  const entry = stream.dict.lookup(name(key));
  return entry instanceof PDFNumber ? entry.asNumber() : 0;
};
export function imageFormat(stream: PDFRawStream) {
  const filter = plainFilter(stream);
  const color = stream.dict.lookup(name('ColorSpace'));
  const rgb = color === name('DeviceRGB');
  if (
    (!rgb && color !== name('DeviceGray')) ||
    (filter &&
      filter !== name('DCTDecode') &&
      filter !== name('FlateDecode')) ||
    dimensions(stream, 'BitsPerComponent') !== 8 ||
    hasDecodeParameters(stream) ||
    [
      'Mask',
      'SMask',
      'SMaskInData',
      'ImageMask',
      'Decode',
      'Alternates',
      'Metadata',
      'OPI',
    ].some((key) => stream.dict.has(name(key)))
  )
    return;
  const width = dimensions(stream, 'Width');
  const height = dimensions(stream, 'Height');
  if (
    ![width, height].every(
      (n) =>
        Number.isSafeInteger(n) &&
        n > 0 &&
        n <= compressionPolicy.maxImageDimension,
    ) ||
    width * height > compressionPolicy.maxImagePixels
  )
    return;
  return { jpeg: filter === name('DCTDecode'), rgb, width, height };
}

export function imageSize(
  width: number,
  height: number,
  extent: readonly [number, number],
  dpi: number,
) {
  const scale = Math.min(
    1,
    Math.max(
      (extent[0] * dpi) / (72 * width),
      (extent[1] * dpi) / (72 * height),
    ),
  );
  return [
    Math.max(1, Math.ceil(width * scale)),
    Math.max(1, Math.ceil(height * scale)),
  ] as const;
}

export function needsImageEncoding(
  format: NonNullable<ReturnType<typeof imageFormat>>,
  size: readonly [number, number],
  options: CompressionOptions,
): boolean {
  if (format.jpeg && !options.jpeg) return false;
  return (
    size[0] !== format.width ||
    size[1] !== format.height ||
    (format.rgb && options.color === 'gray') ||
    (format.rgb &&
      options.preset !== 'high' &&
      (!format.jpeg || options.preset === 'custom'))
  );
}

export interface CompressionImageCache {
  readonly bitmaps: Map<PDFRawStream, ImageBitmap>;
  remainingBytes: number;
}

async function decodeImage(
  stream: PDFRawStream,
  format: NonNullable<ReturnType<typeof imageFormat>>,
) {
  if (format.jpeg) {
    const header = inspectImage(
      stream.contents,
      compressionPolicy.maxImagePixels,
      true,
    );
    if (
      header.width !== format.width ||
      header.height !== format.height ||
      header.orientation !== 1 ||
      jpegColorProfile(stream.contents)
    )
      return;
    const image = await createImageBitmap(
      new Blob([new Uint8Array(stream.contents)], { type: 'image/jpeg' }),
      { colorSpaceConversion: 'none', imageOrientation: 'none' },
    );
    if (image.width === format.width && image.height === format.height)
      return image;
    image.close();
    return;
  }
  const channels = format.rgb ? 3 : 1;
  const sampleBytes = format.width * format.height * channels;
  const raw = readPlainStream(stream, sampleBytes);
  if (!raw || raw.length !== sampleBytes) return;
  const rgba = new Uint8ClampedArray(format.width * format.height * 4);
  for (let i = 0, j = 0; i < raw.length; i += channels, j += 4) {
    rgba[j] = raw[i]!;
    rgba[j + 1] = raw[i + (format.rgb ? 1 : 0)]!;
    rgba[j + 2] = raw[i + (format.rgb ? 2 : 0)]!;
    rgba[j + 3] = 255;
  }
  return createImageBitmap(new ImageData(rgba, format.width, format.height));
}

export async function optimizeImage(
  context: PDFContext,
  stream: PDFRawStream,
  format: NonNullable<ReturnType<typeof imageFormat>>,
  size: readonly [number, number],
  options: CompressionOptions,
  cache: CompressionImageCache,
): Promise<PDFRawStream | undefined> {
  const [width, height] = size;
  const gray = options.color === 'gray' || !format.rgb;
  const canvas = new OffscreenCanvas(width, height);
  const draw = canvas.getContext('2d', {
    alpha: false,
    willReadFrequently: gray,
  });
  if (!draw) return;
  draw.imageSmoothingQuality = 'high';
  try {
    const cached = cache.bitmaps.get(stream);
    const image = cached ?? (await decodeImage(stream, format));
    if (!image) return;
    const bytes = image.width * image.height * 4;
    if (!cached && bytes <= cache.remainingBytes) {
      cache.bitmaps.set(stream, image);
      cache.remainingBytes -= bytes;
    }
    try {
      draw.drawImage(image, 0, 0, width, height);
    } finally {
      if (!cache.bitmaps.has(stream)) image.close();
    }
    const dict = stream.dict.clone();
    dict.set(name('Width'), PDFNumber.of(width));
    dict.set(name('Height'), PDFNumber.of(height));
    let contents: Uint8Array;
    if (gray) {
      const rgba = draw.getImageData(0, 0, width, height).data;
      const mono = new Uint8Array(width * height);
      for (let i = 0; i < mono.length; i++) {
        const base = i * 4;
        mono[i] = Math.round(
          (54 * rgba[base]! + 183 * rgba[base + 1]! + 19 * rgba[base + 2]!) /
            256,
        );
      }
      dict.set(name('ColorSpace'), name('DeviceGray'));
      dict.set(name('Filter'), name('FlateDecode'));
      contents = context.flateStream(mono).contents;
    } else {
      const jpeg = await canvas.convertToBlob({
        type: 'image/jpeg',
        quality: options.quality / 100,
      });
      if (jpeg.type !== 'image/jpeg') return;
      contents = new Uint8Array(await jpeg.arrayBuffer());
      dict.set(name('Filter'), name('DCTDecode'));
    }
    if (contents.length >= stream.contents.length) return;
    dict.set(name('Length'), PDFNumber.of(contents.length));
    return PDFRawStream.of(dict, contents);
  } finally {
    canvas.width = canvas.height = 0;
  }
}
