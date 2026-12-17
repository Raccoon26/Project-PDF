import {
  defaultOcrAdjustments,
  multiplyMatrices,
  ocrPolicy,
  OcrError,
  transformBox,
  type OcrAdjustments,
  type OcrPreparation,
  type OcrPreparedRaster,
  type OcrRasterInput,
  type PageBox,
  type PageMatrix,
} from '@pdf/pdf-core';
import {
  adjustPixels,
  autoAdjustments,
  correctionAngle,
  inkBounds,
  luminance,
} from './ocr-pixels';

export interface OcrPreparationRequest {
  readonly raster: OcrRasterInput;
  readonly preparation: OcrPreparation;
}

export function ocrSourceBox(
  width: number,
  height: number,
  region?: PageBox,
): PageBox {
  if (!region) return [0, 0, width, height];
  const [left, top, right, bottom] = region;
  if (
    !region.every(Number.isFinite) ||
    left < 0 ||
    top < 0 ||
    right > 1 ||
    bottom > 1 ||
    right <= left ||
    bottom <= top
  )
    throw new OcrError('preprocess');
  const box = [
    Math.floor(left * width),
    Math.floor(top * height),
    Math.ceil(right * width),
    Math.ceil(bottom * height),
  ] as const;
  if (box[2] - box[0] < 4 || box[3] - box[1] < 4)
    throw new OcrError('preprocess');
  return box;
}

export function planOcrRaster(
  box: PageBox,
  degrees: number,
  upscale = 1,
  border = 0,
) {
  const angle = (degrees * Math.PI) / 180;
  const sin = Math.sin(angle),
    cos = Math.cos(angle);
  const rotation: PageMatrix = [cos, sin, -sin, cos, 0, 0];
  const [left, top, right, bottom] = transformBox(rotation, box);
  const width = right - left,
    height = bottom - top;
  const scale = Math.min(
    upscale,
    (ocrPolicy.maxSide - 2 * border) / Math.max(width, height),
    Math.sqrt(
      ocrPolicy.maxPixels / ((width + 2 * border) * (height + 2 * border)),
    ),
  );
  const rounded = (extent: number) =>
    Math.max(1, Math.ceil(extent * scale - 1e-7) + 2 * border);
  // Rounded dimensions include the training border and cannot exceed the raster budget.
  const safeScale =
    rounded(width) * rounded(height) > ocrPolicy.maxPixels
      ? scale * 0.997
      : scale;
  return {
    width: Math.max(1, Math.ceil(width * safeScale - 1e-7) + 2 * border),
    height: Math.max(1, Math.ceil(height * safeScale - 1e-7) + 2 * border),
    sourceToPrepared: multiplyMatrices(
      [
        safeScale,
        0,
        0,
        safeScale,
        border - left * safeScale,
        border - top * safeScale,
      ],
      rotation,
    ),
  };
}

function drawRaster(
  bitmap: ImageBitmap,
  box: PageBox,
  plan: ReturnType<typeof planOcrRaster>,
  invert = false,
) {
  const canvas = new OffscreenCanvas(plan.width, plan.height);
  const drawing = canvas.getContext('2d', { willReadFrequently: true });
  if (!drawing) throw new OcrError('preprocess');
  drawing.fillStyle = invert ? '#000' : '#fff';
  drawing.fillRect(0, 0, plan.width, plan.height);
  drawing.setTransform(...plan.sourceToPrepared);
  drawing.imageSmoothingQuality = 'high';
  const [x, y, right, bottom] = box;
  drawing.drawImage(
    bitmap,
    x,
    y,
    right - x,
    bottom - y,
    x,
    y,
    right - x,
    bottom - y,
  );
  return { canvas, drawing };
}

function sampleInk(bitmap: ImageBitmap, box: PageBox, degrees: number) {
  const scale = Math.min(
    1,
    ocrPolicy.analysisSide / Math.max(box[2] - box[0], box[3] - box[1]),
  );
  const plan = planOcrRaster(box, degrees, scale);
  const { canvas, drawing } = drawRaster(bitmap, box, plan);
  try {
    return luminance(drawing.getImageData(0, 0, plan.width, plan.height));
  } finally {
    canvas.width = canvas.height = 0;
  }
}

function analyze(
  sample: ReturnType<typeof luminance>,
  width: number,
  height: number,
  vertical: boolean,
) {
  const options = autoAdjustments(sample, width, height);
  const detected = options.deskew
    ? correctionAngle(sample, vertical, options.invert)
    : 0;
  // Automatic mode leaves marginal corrections to the user's comparison.
  const angle = Math.abs(detected) < 2.5 ? 0 : detected;
  return { options: { ...options, deskew: angle !== 0 }, angle };
}

function customAdjustments(
  settings: OcrAdjustments | undefined,
): OcrAdjustments {
  const merged = { ...defaultOcrAdjustments, ...settings };
  const bounded = (value: number) =>
    Number.isFinite(value) ? Math.min(40, Math.max(-40, value)) : 0;
  return {
    ...merged,
    brightness: bounded(merged.brightness),
    contrast: bounded(merged.contrast),
    turn:
      merged.turn === 90 || merged.turn === 180 || merged.turn === 270
        ? merged.turn
        : 0,
  };
}

export async function prepareOcrRaster({
  raster,
  preparation,
}: OcrPreparationRequest): Promise<OcrPreparedRaster | null> {
  const { width, height } = raster;
  if (
    ![width, height].every(Number.isSafeInteger) ||
    width < 1 ||
    height < 1 ||
    Math.max(width, height) > ocrPolicy.maxSide ||
    width * height > ocrPolicy.maxPixels ||
    raster.pixels.size > ocrPolicy.maxImageBytes
  )
    throw new OcrError('limit');
  const { mode, region, writing, adjustments } = preparation;
  if (mode === 'original' && !region) return null;
  const vertical = writing === 'vertical';
  const sample = raster.sample;
  const preflight =
    mode === 'auto' &&
    !region &&
    sample &&
    [sample.width, sample.height].every(
      (dimension) =>
        Number.isSafeInteger(dimension) &&
        dimension > 0 &&
        dimension <= ocrPolicy.analysisSide,
    ) &&
    sample.data.byteLength === 4 * sample.width * sample.height
      ? analyze(luminance(sample), width, height, vertical)
      : undefined;
  if (preflight && !Object.values(preflight.options).some(Boolean)) return null;
  const bitmap = await createImageBitmap(raster.pixels);
  try {
    if (bitmap.width !== width || bitmap.height !== height)
      throw new OcrError('preprocess');
    let box = ocrSourceBox(width, height, region);
    const w = box[2] - box[0],
      h = box[3] - box[1];
    const automatic =
      mode === 'auto'
        ? (preflight ?? analyze(sampleInk(bitmap, box, 0), w, h, vertical))
        : undefined;
    const options =
      automatic?.options ??
      (mode === 'custom'
        ? customAdjustments(adjustments)
        : defaultOcrAdjustments);
    if (options.trim) {
      const ink = sampleInk(bitmap, box, 0);
      const bounds = inkBounds(ink, options.invert);
      if (bounds) {
        const [x, y, right, bottom] = bounds;
        box = [
          box[0] + Math.max(0, Math.floor(((x - 4) * w) / ink.width)),
          box[1] + Math.max(0, Math.floor(((y - 4) * h) / ink.height)),
          box[0] + Math.min(w, Math.ceil(((right + 4) * w) / ink.width)),
          box[1] + Math.min(h, Math.ceil(((bottom + 4) * h) / ink.height)),
        ];
      }
    }
    const angle =
      automatic?.angle ??
      (options.deskew
        ? correctionAngle(
            sampleInk(bitmap, box, options.turn),
            vertical,
            options.invert,
          )
        : 0);
    const applied = {
      ...options,
      deskew: angle !== 0,
      trim: box[2] - box[0] !== w || box[3] - box[1] !== h,
    };
    if (!region && !Object.values(applied).some(Boolean)) return null;
    const plan = planOcrRaster(
      box,
      options.turn + angle,
      options.upscale ? 1.8 : 1,
      region || options.trim ? 9 : 0,
    );
    if (
      plan.width * plan.height > ocrPolicy.maxPixels ||
      Math.max(plan.width, plan.height) > ocrPolicy.maxSide
    )
      throw new OcrError('limit');
    const { canvas, drawing } = drawRaster(bitmap, box, plan, options.invert);
    try {
      if (
        options.grayscale ||
        options.brightness ||
        options.contrast ||
        options.denoise ||
        options.sharpen ||
        options.flatten ||
        options.binary ||
        options.invert
      ) {
        const image = drawing.getImageData(0, 0, plan.width, plan.height);
        adjustPixels(image, options);
        drawing.putImageData(image, 0, 0);
      }
      const pixels = await canvas.convertToBlob({ type: 'image/png' });
      return { ...plan, pixels, adjustments: applied, deskewDegrees: angle };
    } finally {
      canvas.width = canvas.height = 0;
    }
  } finally {
    bitmap.close();
  }
}
