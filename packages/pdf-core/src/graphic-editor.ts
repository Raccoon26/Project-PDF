import type { AddedText } from './text-editor';
import {
  validateObjectFrame,
  textEditorPolicy,
  textPlacement,
} from './text-editor';
import { visibleSize, type PageGeometryEdit } from './geometry';
import { MutationError } from './mutation';
export type ObjectFrame = Pick<
  AddedText,
  'id' | 'matrix' | 'clip' | 'width' | 'height'
>;
export type ShapeKind =
  'rectangle' | 'ellipse' | 'line' | 'arrow' | 'double-arrow';
export interface ImageAsset {
  readonly id: string;
  /** Immutable and shared by page/history copies. Sanitized locally before admission. */
  readonly blob: Blob;
  readonly preview?: Blob;
  readonly format: 'png' | 'jpeg';
  readonly width: number;
  readonly height: number;
  readonly orientation: number;
}
export interface ImageObject extends ObjectFrame {
  readonly kind: 'image';
  readonly asset: ImageAsset;
  readonly aspectLocked: boolean;
  readonly opacity: number;
}
export interface ShapeObject extends ObjectFrame {
  readonly kind: 'shape';
  readonly shape: ShapeKind;
  readonly stroke: string;
  readonly fill: string | null;
  readonly strokeWidth: number;
  readonly opacity: number;
  /** Endpoints in local physical points. Box dimensions do not determine line direction. */
  readonly start: readonly [number, number];
  readonly end: readonly [number, number];
}
/** Fit the oriented image into the center of the visible page in physical points. */
export function centeredImage(
  edit: PageGeometryEdit,
  id: string,
  asset: ImageAsset,
): ImageObject {
  const [pageWidth, pageHeight] = visibleSize(edit.geometry);
  const [assetWidth, assetHeight] =
    asset.orientation >= 5
      ? [asset.height, asset.width]
      : [asset.width, asset.height];
  const ratio = assetWidth / assetHeight;
  const width = Math.min(
    pageWidth * 0.6,
    pageHeight * 0.6 * ratio,
    320 * Math.min(1, ratio),
  );
  const height = width / ratio;
  return {
    id,
    kind: 'image',
    asset,
    width,
    height,
    matrix: textPlacement(
      edit,
      (pageWidth - width) / 2,
      (pageHeight - height) / 2,
    ),
    aspectLocked: true,
    opacity: 1,
  };
}
export type AddedGraphic = ImageObject | ShapeObject;
export type PageObject = AddedText | AddedGraphic;
export interface PageObjects {
  readonly addedText?: readonly AddedText[];
  readonly graphics?: readonly AddedGraphic[];
  readonly objectOrder?: readonly string[];
}
export const graphicPolicy = Object.freeze({
  maxAssetBytes: 20 * 1024 * 1024,
  maxDocumentBytes: 64 * 1024 * 1024,
  maxPixels: 32_000_000,
});
export function isGraphic(value: PageObject): value is AddedGraphic {
  return 'kind' in value;
}
const color = (value: string) => /^#[0-9a-f]{6}$/i.test(value);
export function validateGraphic(value: AddedGraphic): void {
  validateObjectFrame(value);
  if (!Number.isFinite(value.opacity) || value.opacity < 0 || value.opacity > 1)
    throw new MutationError('invalid-operation');
  if (value.kind === 'image') {
    const a = value.asset;
    if (
      !a.id ||
      a.id.length > 100 ||
      !(a.blob instanceof Blob) ||
      a.blob.size < 1 ||
      a.blob.size > graphicPolicy.maxAssetBytes ||
      !['png', 'jpeg'].includes(a.format) ||
      ![a.width, a.height].every((n) => Number.isSafeInteger(n) && n > 0) ||
      a.width * a.height > graphicPolicy.maxPixels ||
      !Number.isInteger(a.orientation) ||
      a.orientation < 1 ||
      a.orientation > 8 ||
      typeof value.aspectLocked !== 'boolean'
    )
      throw new MutationError('invalid-operation');
  } else if (value.kind === 'shape') {
    if (
      !['rectangle', 'ellipse', 'line', 'arrow', 'double-arrow'].includes(
        value.shape,
      ) ||
      !color(value.stroke) ||
      (value.fill !== null && !color(value.fill)) ||
      !Number.isFinite(value.strokeWidth) ||
      value.strokeWidth < 0.1 ||
      value.strokeWidth > 144 ||
      ![value.start, value.end].every(
        (p) =>
          p.length === 2 &&
          p.every(
            (n) =>
              Number.isFinite(n) &&
              Math.abs(n) <= textEditorPolicy.maxDimension,
          ),
      ) ||
      (!['rectangle', 'ellipse'].includes(value.shape) &&
        Math.hypot(
          value.end[0] - value.start[0],
          value.end[1] - value.start[1],
        ) < 1)
    )
      throw new MutationError('invalid-operation');
  } else throw new MutationError('invalid-operation');
}
export function orderedPageObjects(page: PageObjects): readonly PageObject[] {
  const values: PageObject[] = [
    ...(page.addedText ?? []),
    ...(page.graphics ?? []),
  ];
  const byId = new Map(values.map((v) => [v.id, v]));
  if (byId.size !== values.length) throw new MutationError('invalid-operation');
  if (!page.objectOrder) return values;
  if (
    page.objectOrder.length !== values.length ||
    new Set(page.objectOrder).size !== values.length ||
    page.objectOrder.some((id) => !byId.has(id))
  )
    throw new MutationError('invalid-operation');
  return page.objectOrder.map((id) => byId.get(id)!);
}
export function validateGraphicPlan(pages: readonly PageObjects[]): void {
  const assets = new Map<string, ImageAsset>();
  let bytes = 0,
    count = 0;
  for (const page of pages) {
    const values = orderedPageObjects(page);
    if (values.length > textEditorPolicy.maxPageObjects)
      throw new MutationError('memory-pressure');
    count += values.length;
    for (const graphic of page.graphics ?? []) {
      validateGraphic(graphic);
      if (graphic.kind !== 'image') continue;
      const prior = assets.get(graphic.asset.id);
      if (prior && prior !== graphic.asset)
        throw new MutationError('invalid-operation');
      if (!prior) {
        assets.set(graphic.asset.id, graphic.asset);
        bytes += graphic.asset.blob.size;
      }
    }
  }
  if (
    count > textEditorPolicy.maxObjects ||
    bytes > graphicPolicy.maxDocumentBytes
  )
    throw new MutationError('memory-pressure');
}
export type PathSegment = {
  readonly op: 'M' | 'L' | 'C' | 'Z';
  readonly values: readonly number[];
};
export interface ShapePaths {
  readonly body: readonly PathSegment[];
  readonly heads: readonly PathSegment[];
}
/** Physical-point geometry shared by preview, raster export and PDF vector output. */
export function shapePaths(value: ShapeObject): ShapePaths {
  validateGraphic(value);
  const { width: w, height: h } = value;
  const p = (op: PathSegment['op'], ...values: number[]): PathSegment => ({
    op,
    values,
  });
  if (value.shape === 'rectangle')
    return {
      body: [p('M', 0, 0), p('L', w, 0), p('L', w, h), p('L', 0, h), p('Z')],
      heads: [],
    };
  if (value.shape === 'ellipse') {
    const x = w / 2,
      y = h / 2,
      k = 0.5522847498307936;
    return {
      body: [
        p('M', w, y),
        p('C', w, y + k * y, x + k * x, h, x, h),
        p('C', x - k * x, h, 0, y + k * y, 0, y),
        p('C', 0, y - k * y, x - k * x, 0, x, 0),
        p('C', x + k * x, 0, w, y - k * y, w, y),
        p('Z'),
      ],
      heads: [],
    };
  }
  const [x0, y0] = value.start,
    [x1, y1] = value.end;
  const length = Math.hypot(x1 - x0, y1 - y0),
    ux = (x1 - x0) / length,
    uy = (y1 - y0) / length;
  const size = Math.min(length / 3, Math.max(8, value.strokeWidth * 3));
  const head = (x: number, y: number, direction: number) => [
    p('M', x, y),
    p(
      'L',
      x - direction * ux * size - (uy * size) / 2,
      y - direction * uy * size + (ux * size) / 2,
    ),
    p(
      'L',
      x - direction * ux * size + (uy * size) / 2,
      y - direction * uy * size - (ux * size) / 2,
    ),
    p('Z'),
  ];
  return {
    body: [p('M', x0, y0), p('L', x1, y1)],
    heads:
      value.shape === 'line'
        ? []
        : [
            ...head(x1, y1, 1),
            ...(value.shape === 'double-arrow' ? head(x0, y0, -1) : []),
          ],
  };
}
export const svgPath = (segments: readonly PathSegment[]) =>
  segments.map((p) => `${p.op}${p.values.join(' ')}`).join(' ');

export const orientationMatrices = [
  [1, 0, 0, 1, 0, 0],
  [-1, 0, 0, 1, 1, 0],
  [-1, 0, 0, -1, 1, 1],
  [1, 0, 0, -1, 0, 1],
  [0, -1, -1, 0, 1, 1],
  [0, -1, 1, 0, 0, 1],
  [0, 1, 1, 0, 0, 0],
  [0, 1, -1, 0, 1, 0],
] as const;
