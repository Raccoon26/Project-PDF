import {
  analyzeOcrLayout,
  ocrLayoutPolicy,
  ocrPolicy,
  OcrError,
  type OcrLanguage,
  type OcrLayoutRegion,
  type OcrRasterInput,
} from '@pdf/pdf-core';

export type OcrLayoutReply =
  | { readonly regions: readonly OcrLayoutRegion[] }
  | { readonly error: 'image' | 'limit' };

self.onmessage = async ({
  data,
}: MessageEvent<{ raster: OcrRasterInput; language: OcrLanguage }>) => {
  const { raster, language } = data;
  let bitmap: ImageBitmap | undefined;
  try {
    if (
      raster.width * raster.height > ocrPolicy.maxPixels ||
      raster.pixels.size > ocrPolicy.maxImageBytes ||
      Math.max(raster.width, raster.height) > ocrPolicy.maxSide
    )
      throw new OcrError('limit');
    bitmap = await createImageBitmap(raster.pixels);
    if (bitmap.width !== raster.width || bitmap.height !== raster.height)
      throw new OcrError('image');
    const scale = Math.min(
      1,
      ocrLayoutPolicy.analysisSide / Math.max(bitmap.width, bitmap.height),
    );
    const canvas = new OffscreenCanvas(
      Math.max(1, Math.round(bitmap.width * scale)),
      Math.max(1, Math.round(bitmap.height * scale)),
    );
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new OcrError('image');
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const sample = context.getImageData(0, 0, canvas.width, canvas.height);
    const regions = analyzeOcrLayout(sample, language);
    canvas.width = canvas.height = 0;
    self.postMessage({ regions } satisfies OcrLayoutReply);
  } catch (error) {
    self.postMessage({
      error:
        error instanceof OcrError && error.code === 'limit' ? 'limit' : 'image',
    } satisfies OcrLayoutReply);
  } finally {
    bitmap?.close();
  }
};
