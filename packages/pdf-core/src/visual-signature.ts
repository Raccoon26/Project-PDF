import { annotationPolicy, type InkPoint } from './annotation';
import { MutationError } from './mutation';
import type { Decoration } from './decoration';

export interface SavedSignature {
  readonly id: string;
  readonly name: string;
  readonly mark: Decoration;
}

export interface SignatureLibrary {
  list(): Promise<readonly SavedSignature[]>;
  save(entry: SavedSignature): Promise<void>;
  delete(id?: string): Promise<void>;
}

export const signatureInkPointLimit = 512;
export interface SignatureInk {
  readonly width: number;
  readonly height: number;
  readonly color: string;
  readonly penWidth: number;
  readonly strokes: readonly (readonly InkPoint[])[];
}

export interface SignatureCrop {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export const emptySignatureCrop: SignatureCrop = Object.freeze({
  left: 0,
  top: 0,
  right: 0,
  bottom: 0,
});

export function checkSignatureCrop(crop: SignatureCrop): void {
  if (
    [crop.left, crop.top, crop.right, crop.bottom].some(
      (n) => !Number.isFinite(n) || n < 0,
    ) ||
    crop.left + crop.right > 0.95 ||
    crop.top + crop.bottom > 0.95
  )
    throw new MutationError('invalid-operation');
}

export function signatureCropFrame(
  width: number,
  height: number,
  crop: SignatureCrop,
) {
  checkSignatureCrop(crop);
  const w = width / (1 - crop.left - crop.right);
  const h = height / (1 - crop.top - crop.bottom);
  return {
    width: w,
    height: h,
    left: crop.left * w,
    top: crop.top * h,
    bottom: crop.bottom * h,
  };
}

export function checkSignatureInk(ink: SignatureInk): void {
  if (
    ![ink.width, ink.height, ink.penWidth].every(
      (n) => Number.isFinite(n) && n > 0 && n <= 2048,
    ) ||
    ink.penWidth > 32 ||
    !/^#[0-9a-f]{6}$/i.test(ink.color) ||
    !ink.strokes.length ||
    ink.strokes.length > Math.min(annotationPolicy.maxInkPoints, 64)
  )
    throw new MutationError('invalid-operation');
  let count = 0;
  let moved = false;
  for (const stroke of ink.strokes) {
    if (!stroke.length || (count += stroke.length) > signatureInkPointLimit)
      throw new MutationError('invalid-operation');
    const first = stroke[0]!;
    for (const point of stroke) {
      const [x, y, pressure] = point;
      if (
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        x < 0 ||
        x > ink.width ||
        y < 0 ||
        y > ink.height ||
        (pressure !== undefined &&
          (!Number.isFinite(pressure) || pressure < 0 || pressure > 1))
      )
        throw new MutationError('invalid-operation');
      moved ||= Math.hypot(x - first[0], y - first[1]) >= 2;
    }
  }
  if (!moved) throw new MutationError('invalid-operation');
}

export function fitSignatureInk(
  strokes: SignatureInk['strokes'],
  color: string,
  penWidth: number,
): SignatureInk {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const stroke of strokes)
    for (const [x, y] of stroke) {
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  const padding = Math.max(3, penWidth * 2);
  const round = (n: number) => Math.round(n * 10) / 10;
  const result = {
    width: Math.ceil(right - left + 2 * padding),
    height: Math.ceil(bottom - top + 2 * padding),
    color,
    penWidth,
    strokes: strokes.map((stroke) =>
      stroke.map(([x, y, pressure]): InkPoint =>
        pressure === undefined
          ? [round(x - left + padding), round(y - top + padding)]
          : [
              round(x - left + padding),
              round(y - top + padding),
              Math.round(pressure * 100) / 100,
            ],
      ),
    ),
  };
  checkSignatureInk(result);
  return result;
}
