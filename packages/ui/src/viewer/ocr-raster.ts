import {
  inspectImage,
  imageMime,
  invertMatrix,
  ocrPolicy,
  OcrError,
  transformBox,
  type LogicalPage,
  type OcrRecognition,
  type OcrLanguage,
  type OcrRegion,
  type PageMatrix,
  type PageBox,
} from '@pdf/pdf-core';
import type { JobContext } from '@pdf/core';
import type { ViewerController } from '@pdf/viewer';

export interface OcrRaster {
  readonly pixels: Blob;
  readonly width: number;
  readonly height: number;
  readonly pdfToPixels?: PageMatrix;
  readonly rotation: number;
}
export interface OcrPageResult extends OcrRecognition {
  readonly page: LogicalPage | undefined;
  readonly pageId: string;
  readonly language: OcrLanguage;
  readonly rotation: number;
  readonly width: number;
  readonly height: number;
  readonly pdfToPixels?: PageMatrix;
}

const active = (signal: AbortSignal) => {
  if (signal.aborted) throw new OcrError('cancelled');
};

function toPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new OcrError('image'))),
      'image/png',
    ),
  );
}

export async function rasterizeOcrPage(
  controller: ViewerController,
  page: LogicalPage,
  context: JobContext,
): Promise<OcrRaster> {
  const index = controller.editor.getSnapshot().pages.indexOf(page);
  const metrics = controller.getSnapshot().pages[index];
  if (!metrics) throw new OcrError('page');
  const dpi =
    72 *
    Math.min(
      2.5,
      Math.sqrt(
        (ocrPolicy.maxPixels * 0.99) / (metrics.width * metrics.height),
      ),
      4095 / Math.max(metrics.width, metrics.height),
    );
  if (dpi < 36) throw new OcrError('limit');
  const canvas = document.createElement('canvas');
  let matrix: PageMatrix | undefined;
  try {
    await controller.renderImage(
      index,
      canvas,
      dpi,
      ocrPolicy.maxPixels,
      false,
      context,
      (value) => {
        matrix = value;
      },
    );
    active(context.signal);
    if (!matrix || !controller.editor.getSnapshot().pages.includes(page))
      throw new OcrError('page');
    return {
      pixels: await toPng(canvas),
      width: canvas.width,
      height: canvas.height,
      rotation: metrics.rotation,
      pdfToPixels: matrix,
    };
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export async function rasterizeOcrImage(
  file: File,
  signal: AbortSignal,
): Promise<OcrRaster> {
  if (file.size > ocrPolicy.maxImageBytes) throw new OcrError('limit');
  const canvas = document.createElement('canvas');
  try {
    const bytes = await file.arrayBuffer();
    active(signal);
    const info = inspectImage(new Uint8Array(bytes), undefined, true);
    const bitmap = await createImageBitmap(
      new Blob([bytes], { type: imageMime(info.format) }),
    );
    try {
      active(signal);
      if (bitmap.width * bitmap.height !== info.width * info.height)
        throw new OcrError('image');
      const scale = Math.min(
        1,
        Math.sqrt(ocrPolicy.maxPixels / (bitmap.width * bitmap.height)),
        4096 / Math.max(bitmap.width, bitmap.height),
      );
      canvas.width = Math.max(1, Math.floor(bitmap.width * scale));
      canvas.height = Math.max(1, Math.floor(bitmap.height * scale));
      const drawing = canvas.getContext('2d');
      if (!drawing) throw new OcrError('image');
      drawing.fillStyle = '#fff';
      drawing.fillRect(0, 0, canvas.width, canvas.height);
      drawing.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    } finally {
      bitmap.close();
    }
    const pixels = await toPng(canvas);
    active(signal);
    return { pixels, width: canvas.width, height: canvas.height, rotation: 0 };
  } finally {
    canvas.width = canvas.height = 0;
  }
}

/** Clip edge rounding in pixel space and preserve reading order in PDF user space. */
export function placeOcrResult(
  recognition: OcrRecognition,
  raster: OcrRaster,
  page: LogicalPage | undefined,
  language: OcrLanguage = 'eng',
): OcrPageResult {
  const inverse = raster.pdfToPixels && invertMatrix(raster.pdfToPixels);
  const projectBox = ([x0, y0, x1, y1]: PageBox) => {
    const box = [
      Math.max(0, x0),
      Math.max(0, y0),
      Math.min(raster.width, x1),
      Math.min(raster.height, y1),
    ] as const;
    if (box[0] >= box[2] || box[1] >= box[3]) return [];
    return [inverse ? transformBox(inverse, box) : box];
  };
  const regions = (items: readonly OcrRegion[]) =>
    items.flatMap((item) =>
      projectBox(item.box).map((box) => ({ ...item, box })),
    );
  return {
    page,
    pageId: page?.id ?? 'image',
    language,
    rotation: raster.rotation,
    width: raster.width,
    height: raster.height,
    ...(raster.pdfToPixels ? { pdfToPixels: raster.pdfToPixels } : {}),
    text: recognition.text,
    rawText: recognition.rawText,
    confidence: recognition.confidence,
    words: regions(recognition.words),
    lines: regions(recognition.lines),
    sentences: recognition.sentences.flatMap((sentence) => {
      const boxes = sentence.boxes.flatMap(projectBox);
      return boxes.length ? [{ ...sentence, boxes }] : [];
    }),
  };
}

export function parseOcrRange(start: string, end: string, total: number) {
  const firstPage = start.normalize('NFKC');
  const lastPage = end.normalize('NFKC');
  if (!/^\d+$/.test(firstPage) || !/^\d+$/.test(lastPage)) return undefined;
  const first = Number(firstPage),
    last = Number(lastPage);
  if (
    first < 1 ||
    last < first ||
    last > total ||
    last - first >= ocrPolicy.maxPages
  )
    return undefined;
  return { first, last };
}
