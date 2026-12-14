import {
  invertMatrix,
  identityMatrix,
  multiplyMatrices,
  RedactionError,
  transformBox,
  type PageMatrix,
  type RedactionMark,
} from '@pdf/pdf-core';
import type { Ptr } from '@embedpdf/engine-runtime';
import { intersects, type PdfiumRedaction } from './redaction-runtime';

const unitBox = [0, 0, 1, 1] as const;
const maxBitmapBytes = 32 * 1024 * 1024;

/**
 * Check image dimensions before decode. With a verification budget, also
 * inspect stored samples through the image object, bypassing the fill path.
 */
export function checkImageSamples(
  runtime: PdfiumRedaction,
  page: Ptr,
  marks: readonly RedactionMark[],
  budget?: { samples: number },
) {
  const { fn, mem } = runtime;
  const values = mem.alloc(24);
  let inspected = 0;

  function placement(object: Ptr): PageMatrix {
    if (!fn.FPDFPageObj_GetMatrix(object, values))
      throw new RedactionError('unsupported');
    const result = Array.from({ length: 6 }, (_, index) =>
      Number(mem.peek(values, 'f32', index * 4)),
    );
    if (!result.every(Number.isFinite)) throw new RedactionError('unsupported');
    return result as unknown as PageMatrix;
  }

  function pixels(object: Ptr, matrix: PageMatrix) {
    const affected = marks.filter(({ box }) =>
      intersects(box, transformBox(matrix, unitBox)),
    );
    if (!affected.length) return;
    if (
      !fn.FPDFImageObj_GetImagePixelSize(object, values, (values + 4n) as Ptr)
    )
      throw new RedactionError('unsupported');
    const widthHint = Number(mem.peek(values, 'i32')) >>> 0;
    const heightHint = Number(mem.peek(values, 'i32', 4)) >>> 0;
    const estimated = widthHint * heightHint * 4;
    if (estimated <= 0 || estimated > maxBitmapBytes)
      throw new RedactionError('resource-limit');
    if (!budget) return;
    const inverse = invertMatrix(matrix);
    const bitmap = fn.FPDFImageObj_GetBitmap(object);
    if (!bitmap) throw new RedactionError('unsupported');
    try {
      const width = fn.FPDFBitmap_GetWidth(bitmap);
      const height = fn.FPDFBitmap_GetHeight(bitmap);
      const stride = fn.FPDFBitmap_GetStride(bitmap);
      const format = fn.FPDFBitmap_GetFormat(bitmap);
      const components = format === 1 ? 1 : format === 2 ? 3 : 4;
      const buffer = fn.FPDFBitmap_GetBuffer(bitmap);
      if (
        !buffer ||
        width <= 0 ||
        height <= 0 ||
        stride < width * components ||
        stride * height > maxBitmapBytes ||
        format < 1 ||
        format > 4
      )
        throw new RedactionError('unsupported');
      const data = mem.readBytes(buffer, stride * height);
      try {
        let sample: number | undefined;
        for (const { box } of affected) {
          const [left, bottom, right, top] = transformBox(inverse, box);
          const x0 = Math.max(0, Math.floor(left * width + 0.0001));
          const x1 = Math.min(width, Math.ceil(right * width - 0.0001));
          const y0 = Math.max(0, Math.floor((1 - top) * height + 0.0001));
          const y1 = Math.min(
            height,
            Math.ceil((1 - bottom) * height - 0.0001),
          );
          budget.samples += Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
          if (budget.samples > 24_000_000)
            throw new RedactionError('resource-limit');
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const at = y * stride + x * components;
              const first = data[at]!;
              sample ??= first;
              if (
                (first !== 0 && first !== 255) ||
                first !== sample ||
                (components > 1 &&
                  (data[at + 1] !== first || data[at + 2] !== first)) ||
                (format === 4 && data[at + 3] !== 255)
              )
                throw new RedactionError('residue');
            }
          }
        }
        inspected++;
      } finally {
        data.fill(0);
      }
    } finally {
      fn.FPDFBitmap_Destroy(bitmap);
    }
  }

  let objects = 0;
  function walk(holder: Ptr, transform: PageMatrix, depth: number) {
    const count = depth
      ? fn.FPDFFormObj_CountObjects(holder)
      : fn.FPDFPage_CountObjects(holder);
    objects += count;
    if (count < 0 || depth > 24 || objects > 40_000)
      throw new RedactionError('resource-limit');
    for (let index = 0; index < count; index++) {
      const object = depth
        ? fn.FPDFFormObj_GetObject(holder, index)
        : fn.FPDFPage_GetObject(holder, index);
      if (!object) throw new RedactionError('unsupported');
      const type = fn.FPDFPageObj_GetType(object);
      if (type !== 3 && type !== 5) continue;
      const matrix = multiplyMatrices(transform, placement(object));
      if (!matrix.every(Number.isFinite))
        throw new RedactionError('unsupported');
      if (type === 3) pixels(object, matrix);
      else walk(object, matrix, depth + 1);
    }
  }
  try {
    walk(page, identityMatrix, 0);
    return inspected;
  } finally {
    mem.free(values);
  }
}
