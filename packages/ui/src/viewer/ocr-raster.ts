import {
  inspectImage,
  imageMime,
  invertMatrix,
  ocrPolicy,
  OcrError,
  transformPoint,
  type LogicalPage,
  type OcrRecognition,
  type OcrLanguage,
  type OcrRegion,
  type OcrPreparedRaster,
  type OcrRasterInput,
  type PageMatrix,
  type PageBox,
  type PagePoint,
} from '@pdf/pdf-core';
import type { JobContext } from '@pdf/core';
import type { ViewerController } from '@pdf/viewer';
import type { LayoutBlock } from './ocr-layout';

export interface OcrRaster extends OcrRasterInput {
  readonly pdfToPixels?: PageMatrix;
  readonly rotation: number;
}
export interface OcrPageResult extends OcrRecognition {
  readonly layout?: readonly LayoutBlock[];
  readonly page: LogicalPage | undefined;
  readonly pageId: string;
  readonly language: OcrLanguage;
  readonly rotation: number;
  readonly width: number;
  readonly height: number;
  readonly pdfToPixels?: PageMatrix;
  readonly preparation?: Pick<
    OcrPreparedRaster,
    'adjustments' | 'deskewDegrees'
  >;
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

function samplePage(canvas: HTMLCanvasElement) {
  const scale = Math.min(
    1,
    ocrPolicy.analysisSide / Math.max(canvas.width, canvas.height),
  );
  const width = canvas.width * scale;
  const height = canvas.height * scale;
  const sample = document.createElement('canvas');
  sample.width = Math.ceil(width - 1e-7);
  sample.height = Math.ceil(height - 1e-7);
  try {
    const drawing = sample.getContext('2d', { willReadFrequently: true });
    if (!drawing) return undefined;
    drawing.fillStyle = 'white';
    drawing.fillRect(0, 0, sample.width, sample.height);
    drawing.imageSmoothingQuality = 'high';
    drawing.drawImage(canvas, 0, 0, width, height);
    return drawing.getImageData(0, 0, sample.width, sample.height);
  } finally {
    sample.width = sample.height = 0;
  }
}

export async function rasterizeOcrPage(
  controller: ViewerController,
  page: LogicalPage,
  context: JobContext,
  options: { fineDetail?: boolean; sample?: boolean } = {},
): Promise<OcrRaster> {
  const index = controller.editor.getSnapshot().pages.indexOf(page);
  const metrics = controller.getSnapshot().pages[index];
  if (!metrics) throw new OcrError('page');
  const dpi =
    72 *
    Math.min(
      options.fineDetail ? 300 / 72 : 2.5,
      Math.sqrt(
        (ocrPolicy.maxPixels * 0.99) / (metrics.width * metrics.height),
      ),
      (ocrPolicy.maxSide - 1) / Math.max(metrics.width, metrics.height),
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
    const sample = options.sample ? samplePage(canvas) : undefined;
    return {
      pixels: await toPng(canvas),
      width: canvas.width,
      height: canvas.height,
      rotation: metrics.rotation,
      pdfToPixels: matrix,
      ...(sample ? { sample } : {}),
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
        ocrPolicy.maxSide / Math.max(bitmap.width, bitmap.height),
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
  prepared?: OcrPreparedRaster,
): OcrPageResult {
  const pixelsToPdf = raster.pdfToPixels && invertMatrix(raster.pdfToPixels);
  const preparedToSource = prepared && invertMatrix(prepared.sourceToPrepared);
  const oblique =
    preparedToSource &&
    Math.abs(preparedToSource[0] * preparedToSource[1]) > 1e-8;
  const projectBox = ([x0, y0, x1, y1]: PageBox) => {
    const left = Math.max(0, x0),
      top = Math.max(0, y0);
    const right = Math.min(prepared?.width ?? raster.width, x1),
      bottom = Math.min(prepared?.height ?? raster.height, y1);
    if (left >= right || top >= bottom) return [];
    const corners: PagePoint[] = [
      [left, top],
      [right, top],
      [right, bottom],
      [left, bottom],
    ];
    const original = preparedToSource
      ? corners.map((point) => transformPoint(preparedToSource, point))
      : corners;
    // Reject boxes on added padding when their position cannot be restored on the source.
    if (
      original.some(
        ([x, y]) =>
          x < -1 || y < -1 || x > raster.width + 1 || y > raster.height + 1,
      )
    )
      return [];
    const bounded = original.map(([x, y]): PagePoint => [
      Math.max(0, Math.min(raster.width, x)),
      Math.max(0, Math.min(raster.height, y)),
    ]);
    const points = pixelsToPdf
      ? bounded.map((point) => transformPoint(pixelsToPdf, point))
      : bounded;
    const x = points.map(([left]) => left),
      y = points.map(([, top]) => top);
    const box = [
      Math.min(...x),
      Math.min(...y),
      Math.max(...x),
      Math.max(...y),
    ] as const;
    return box[0] < box[2] && box[1] < box[3]
      ? [{ box, quad: points, ...(oblique ? { polygon: points } : {}) }]
      : [];
  };
  const regions = (items: readonly OcrRegion[]) =>
    items.flatMap((item) =>
      projectBox(item.box).map((shape) => ({ ...item, ...shape })),
    );
  return {
    page,
    pageId: page?.id ?? 'image',
    language,
    rotation: raster.rotation,
    width: raster.width,
    height: raster.height,
    ...(raster.pdfToPixels ? { pdfToPixels: raster.pdfToPixels } : {}),
    ...(prepared
      ? {
          preparation: {
            adjustments: prepared.adjustments,
            deskewDegrees: prepared.deskewDegrees,
          },
        }
      : {}),
    text: recognition.text,
    rawText: recognition.rawText,
    confidence: recognition.confidence,
    words: regions(recognition.words),
    lines: regions(recognition.lines),
    sentences: recognition.sentences.flatMap((sentence) => {
      const shapes = sentence.boxes.flatMap(projectBox);
      return shapes.length
        ? [
            {
              ...sentence,
              boxes: shapes.map(({ box }) => box),
              ...(oblique
                ? {
                    polygons: shapes.flatMap(({ polygon }) =>
                      polygon ? [polygon] : [],
                    ),
                  }
                : {}),
            },
          ]
        : [];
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
