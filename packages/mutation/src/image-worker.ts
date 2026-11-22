/// <reference lib="webworker" />
import { PDFDocument, PDFRawStream } from 'pdf-lib';
import {
  inspectImage,
  imagePolicy,
  MutationError,
  mutationErrorCode,
  type ImagePdfOptions,
  type ImageInfo,
} from '@pdf/pdf-core';
import { appendImage } from './image-pdf';
export type ImageWorkerInput =
  | { kind: 'asset'; file: File; maxPixels: number; maxBytes: number }
  | { kind: 'inspect'; file: File; maxPixels: number; maxBytes: number }
  | {
      kind: 'pdf';
      files: readonly File[];
      options: ImagePdfOptions;
      maxPixels: number;
      maxBytes: number;
    };
async function read(file: File, maxPixels: number, maxBytes: number) {
  if (!file.size || file.size > Math.min(imagePolicy.maxFileBytes, maxBytes))
    throw new MutationError('memory-pressure');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const info = inspectImage(bytes, maxPixels);
  const extension = file.name.split('.').at(-1)?.toLowerCase();
  if (
    !(info.format === 'jpeg' ? ['jpg', 'jpeg'] : [info.format]).includes(
      extension ?? '',
    ) ||
    (file.type && file.type !== `image/${info.format}`)
  )
    throw new MutationError('invalid-output');
  return { bytes, info };
}
async function decoded(file: Blob, info: ImageInfo) {
  const bitmap = await createImageBitmap(file);
  if (bitmap.width * bitmap.height !== info.width * info.height) {
    bitmap.close();
    throw new MutationError('invalid-output');
  }
  return bitmap;
}
onmessage = async ({ data }: MessageEvent<ImageWorkerInput>) => {
  try {
    if (data.kind === 'asset') {
      const { bytes, info } = await read(
        data.file,
        data.maxPixels,
        data.maxBytes,
      );
      const { prepareImageAsset } = await import('./image-asset');
      postMessage({
        kind: 'asset',
        asset: await prepareImageAsset(bytes, info),
      });
    } else if (data.kind === 'inspect') {
      const { info } = await read(data.file, data.maxPixels, data.maxBytes);
      const bitmap = await decoded(data.file, info);
      try {
        const ratio = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
        const canvas = new OffscreenCanvas(
          Math.max(1, Math.round(bitmap.width * ratio)),
          Math.max(1, Math.round(bitmap.height * ratio)),
        );
        const drawing = canvas.getContext('2d');
        if (!drawing) throw new MutationError('unsupported-feature');
        drawing.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const thumbnail = await canvas.convertToBlob({ type: 'image/png' });
        canvas.width = canvas.height = 1;
        postMessage({ kind: 'preview', preview: { ...info, thumbnail } });
      } finally {
        bitmap.close();
      }
    } else {
      if (
        !data.files.length ||
        data.files.length > imagePolicy.maxFiles ||
        data.files.reduce((n, f) => n + f.size, 0) > data.maxBytes
      )
        throw new MutationError('memory-pressure');
      const pdf = await PDFDocument.create();
      for (let i = 0; i < data.files.length; i++) {
        const file = data.files[i]!;
        let { bytes, info } = await read(file, data.maxPixels, data.maxBytes);
        const bitmap = await decoded(file, info); // Refuse undecodable/truncated input before embedding.
        try {
          if (info.format === 'webp') {
            const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
            const drawing = canvas.getContext('2d');
            if (!drawing) throw new MutationError('unsupported-feature');
            drawing.drawImage(bitmap, 0, 0);
            bytes = new Uint8Array(
              await (
                await canvas.convertToBlob({ type: 'image/png' })
              ).arrayBuffer(),
            );
            canvas.width = canvas.height = 1;
            info = { ...info, format: 'png' };
          }
        } finally {
          bitmap.close();
        }
        await appendImage(pdf, bytes, info, data.options);
        const retained = pdf.context
          .enumerateIndirectObjects()
          .reduce(
            (sum, [, object]) =>
              sum +
              (object instanceof PDFRawStream ? object.contents.length : 0),
            0,
          );
        if (retained > data.maxBytes)
          throw new MutationError('memory-pressure');
        postMessage({
          kind: 'progress',
          completed: i + 1,
          total: data.files.length + 1,
        });
      }
      const bytes = await pdf.save({ objectsPerTick: 20 });
      if (bytes.length > data.maxBytes)
        throw new MutationError('memory-pressure');
      const check = await PDFDocument.load(bytes);
      if (check.getPageCount() !== data.files.length)
        throw new MutationError('invalid-output');
      postMessage({ kind: 'pdf', bytes }, [bytes.buffer]);
    }
  } catch (error) {
    postMessage({ kind: 'error', code: mutationErrorCode(error) });
  }
};
