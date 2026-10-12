/** Canonical UI lengths are physical PDF points (72/inch), never device pixels or rounded labels. */
export type PhysicalUnit = 'pt' | 'mm' | 'in';
export type PageBox = readonly [number, number, number, number];
export type PageMatrix = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
];
export type PagePoint = readonly [number, number];
export const optionalBoxNames = ['bleedBox', 'trimBox', 'artBox'] as const;
export interface PdfPageGeometry {
  readonly mediaBox: PageBox;
  readonly cropBox: PageBox;
  readonly bleedBox: PageBox;
  readonly trimBox: PageBox;
  readonly artBox: PageBox;
  readonly rotation: number;
  readonly userUnit: number;
  /** Missing optional boxes follow CropBox dynamically; explicit prepress boxes retain their own geometry. */
  readonly explicitBoxes: readonly (typeof optionalBoxNames)[number][];
}
export interface PageGeometryEdit {
  readonly geometry: PdfPageGeometry;
  /** Original PDF coordinates -> current PDF coordinates; applied to content and annotation geometry. */
  readonly transform: PageMatrix;
  /** Original-coordinate clipping retained when fitting a previously cropped page. No content is deleted. */
  readonly clip?: PageBox;
}
export interface PageMargins {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}
export const geometryPolicy = Object.freeze({
  maxCoordinate: 10_000_000,
  maxPhysicalDimension: 14_400,
  maxUserUnit: 75_000,
  maxParentDepth: 64,
  maxBlankInsert: 100,
});
export class GeometryError extends Error {
  constructor(
    readonly reason:
      | 'invalid-box'
      | 'invalid-unit'
      | 'invalid-rotation'
      | 'invalid-size'
      | 'invalid-transform'
      | 'outside-page'
      | 'geometry-limit',
  ) {
    super(reason);
    this.name = 'GeometryError';
  }
}
export const identityMatrix: PageMatrix = [1, 0, 0, 1, 0, 0];
export const normalizePageRotation = (angle: number): number => {
  if (!Number.isFinite(angle) || angle % 90 !== 0)
    throw new GeometryError('invalid-rotation');
  return ((angle % 360) + 360) % 360;
};
export function toPoints(value: number, unit: PhysicalUnit): number {
  if (!Number.isFinite(value)) throw new GeometryError('invalid-size');
  return unit === 'mm'
    ? (value * 72) / 25.4
    : unit === 'in'
      ? value * 72
      : value;
}
export function fromPoints(value: number, unit: PhysicalUnit): number {
  if (!Number.isFinite(value)) throw new GeometryError('invalid-size');
  return unit === 'mm'
    ? (value * 25.4) / 72
    : unit === 'in'
      ? value / 72
      : value;
}
export const pageSizes = Object.freeze({
  A3: [toPoints(297, 'mm'), toPoints(420, 'mm')],
  A4: [toPoints(210, 'mm'), toPoints(297, 'mm')],
  A5: [toPoints(148, 'mm'), toPoints(210, 'mm')],
  Letter: [612, 792],
  Legal: [612, 1008],
} satisfies Record<string, readonly [number, number]>);
export function validateBox(box: PageBox): PageBox {
  if (
    box.length !== 4 ||
    box.some((n) => !Number.isFinite(n)) ||
    box[2] <= box[0] ||
    box[3] <= box[1]
  )
    throw new GeometryError('invalid-box');
  if (box.some((n) => Math.abs(n) > geometryPolicy.maxCoordinate))
    throw new GeometryError('geometry-limit');
  return box;
}
export function intersectBoxes(a: PageBox, b: PageBox): PageBox {
  return validateBox([
    Math.max(a[0], b[0]),
    Math.max(a[1], b[1]),
    Math.min(a[2], b[2]),
    Math.min(a[3], b[3]),
  ]);
}
export function validateGeometry(g: PdfPageGeometry): PdfPageGeometry {
  if (
    !Number.isFinite(g.userUnit) ||
    g.userUnit <= 0 ||
    g.userUnit > geometryPolicy.maxUserUnit
  )
    throw new GeometryError('invalid-unit');
  normalizePageRotation(g.rotation);
  for (const box of [g.mediaBox, g.cropBox, g.bleedBox, g.trimBox, g.artBox]) {
    validateBox(box);
    if (
      (box[2] - box[0]) * g.userUnit > geometryPolicy.maxPhysicalDimension ||
      (box[3] - box[1]) * g.userUnit > geometryPolicy.maxPhysicalDimension
    )
      throw new GeometryError('geometry-limit');
  }
  intersectBoxes(g.mediaBox, g.cropBox);
  return g;
}
export function visibleBox(g: PdfPageGeometry): PageBox {
  return intersectBoxes(g.mediaBox, g.cropBox);
}
export function visibleSize(g: PdfPageGeometry): readonly [number, number] {
  validateGeometry(g);
  const b = visibleBox(g),
    w = (b[2] - b[0]) * g.userUnit,
    h = (b[3] - b[1]) * g.userUnit;
  return normalizePageRotation(g.rotation) % 180 ? [h, w] : [w, h];
}
/** Raw PDF coordinates -> displayed physical points, origin at top-left, y downward. */
export function pdfToVisible(g: PdfPageGeometry): PageMatrix {
  validateGeometry(g);
  const [x0, y0, x1, y1] = visibleBox(g),
    u = g.userUnit;
  switch (normalizePageRotation(g.rotation)) {
    case 90:
      return [0, u, u, 0, -y0 * u, -x0 * u];
    case 180:
      return [-u, 0, 0, u, x1 * u, -y0 * u];
    case 270:
      return [0, -u, -u, 0, y1 * u, x1 * u];
    default:
      return [u, 0, 0, -u, -x0 * u, y1 * u];
  }
}
export function transformPoint(m: PageMatrix, p: PagePoint): PagePoint {
  return [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
}
/** a after b (a ∘ b), matching PDF affine matrices. */
export function multiplyMatrices(a: PageMatrix, b: PageMatrix): PageMatrix {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}
export function invertMatrix(m: PageMatrix): PageMatrix {
  const d = m[0] * m[3] - m[1] * m[2];
  if (m.some((n) => !Number.isFinite(n)) || Math.abs(d) < 1e-14)
    throw new GeometryError('invalid-transform');
  return [
    m[3] / d,
    -m[1] / d,
    -m[2] / d,
    m[0] / d,
    (m[2] * m[5] - m[3] * m[4]) / d,
    (m[1] * m[4] - m[0] * m[5]) / d,
  ];
}
export function transformBox(m: PageMatrix, b: PageBox): PageBox {
  const corners: readonly PagePoint[] = [
    [b[0], b[1]],
    [b[2], b[1]],
    [b[0], b[3]],
    [b[2], b[3]],
  ];
  const points = corners.map((p) => transformPoint(m, p));
  return validateBox([
    Math.min(...points.map((p) => p[0])),
    Math.min(...points.map((p) => p[1])),
    Math.max(...points.map((p) => p[0])),
    Math.max(...points.map((p) => p[1])),
  ]);
}
export function cropMargins(
  edit: PageGeometryEdit,
  margins: PageMargins,
): PageGeometryEdit {
  const [w, h] = visibleSize(edit.geometry);
  if (
    Object.values(margins).some((n) => !Number.isFinite(n) || n < 0) ||
    margins.left + margins.right >= w ||
    margins.top + margins.bottom >= h
  )
    throw new GeometryError('outside-page');
  const crop = transformBox(invertMatrix(pdfToVisible(edit.geometry)), [
    margins.left,
    margins.top,
    w - margins.right,
    h - margins.bottom,
  ]);
  const geometry = { ...edit.geometry, cropBox: crop };
  for (const field of optionalBoxNames) {
    if (!geometry.explicitBoxes.includes(field)) geometry[field] = crop;
  }
  return { ...edit, geometry };
}
export function blankGeometry(width: number, height: number): PdfPageGeometry {
  const box: PageBox = [0, 0, width, height];
  return validateGeometry({
    mediaBox: box,
    cropBox: box,
    bleedBox: box,
    trimBox: box,
    artBox: box,
    rotation: 0,
    userUnit: 1,
    explicitBoxes: [],
  });
}
export function resizePage(
  edit: PageGeometryEdit,
  width: number,
  height: number,
  mode: 'fit' | 'canvas',
): PageGeometryEdit {
  const geometry = {
      ...blankGeometry(width, height),
      explicitBoxes: edit.geometry.explicitBoxes,
    },
    [w, h] = visibleSize(edit.geometry);
  const scale = mode === 'fit' ? Math.min(width / w, height / h) : 1;
  const padX = (width - w * scale) / 2,
    padY = (height - h * scale) / 2;
  const matrix = multiplyMatrices(
    [scale, 0, 0, -scale, padX, height - padY],
    pdfToVisible(edit.geometry),
  );
  const sourceClip = transformBox(
    invertMatrix(edit.transform),
    visibleBox(edit.geometry),
  );
  for (const field of optionalBoxNames) {
    if (geometry.explicitBoxes.includes(field)) {
      geometry[field] = intersectBoxes(
        transformBox(matrix, edit.geometry[field]),
        geometry.mediaBox,
      );
    }
  }
  return {
    geometry,
    transform: multiplyMatrices(matrix, edit.transform),
    clip: edit.clip ? intersectBoxes(edit.clip, sourceClip) : sourceClip,
  };
}
