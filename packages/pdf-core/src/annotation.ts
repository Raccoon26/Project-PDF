import { geometryPolicy, type PageBox, type PagePoint } from './geometry';
import { MutationError } from './mutation';

export const markupKinds = ['Highlight', 'Underline', 'StrikeOut'] as const;
export const annotationKinds = [...markupKinds, 'Ink', 'Text'] as const;
export type AnnotationKind = (typeof annotationKinds)[number];
export type MarkupKind = (typeof markupKinds)[number];
/** Adobe-compatible Z order in text-local axes: top start/end, bottom start/end. */
export type AnnotationQuad = readonly [
  PagePoint,
  PagePoint,
  PagePoint,
  PagePoint,
];
export type InkPoint = readonly [x: number, y: number, pressure?: number];
export interface AnnotationSource {
  readonly slot: number;
  readonly renderId?: string;
  readonly locked: boolean;
}
interface AnnotationBase {
  readonly id: string;
  readonly color: string;
  readonly opacity: number;
  readonly width: number;
  readonly date?: number;
  readonly created?: number;
  readonly source?: AnnotationSource;
}
export type PdfAnnotation = AnnotationBase &
  (
    | { readonly kind: MarkupKind; readonly quads: readonly AnnotationQuad[] }
    | {
        readonly kind: 'Ink';
        readonly strokes: readonly (readonly InkPoint[])[];
      }
    | {
        readonly kind: 'Text';
        readonly box: PageBox;
        readonly contents: string;
      }
  );
export interface AnnotationChange {
  readonly id: string;
  readonly slot?: number;
  readonly value: PdfAnnotation | null;
}
export const annotationPolicy = Object.freeze({
  maxPage: 2000,
  maxDocument: 20_000,
  maxPoints: 250_000,
  maxInkPoints: 4096,
  maxQuads: 512,
  maxNote: 8192,
  maxNoteCharacters: 1_000_000,
});
export function annotationWeight(value: PdfAnnotation): number {
  return value.kind === 'Ink'
    ? value.strokes.reduce((sum, stroke) => sum + stroke.length, 0)
    : value.kind === 'Text'
      ? 2
      : value.quads.length * 4;
}
export function validateAnnotation(value: PdfAnnotation): void {
  const coordinate = (n: number) =>
    Number.isFinite(n) && Math.abs(n) <= geometryPolicy.maxCoordinate;
  const point = (p: PagePoint) => p.length === 2 && p.every(coordinate);
  const date = (n: number | undefined) =>
    n === undefined || (Number.isFinite(n) && n >= 0 && n <= 253402300799999);
  if (
    !/^[a-zA-Z0-9-]{1,80}$/.test(value.id) ||
    !/^#[\da-f]{6}$/i.test(value.color) ||
    !Number.isFinite(value.opacity) ||
    value.opacity < 0 ||
    value.opacity > 1 ||
    !Number.isFinite(value.width) ||
    value.width <= 0 ||
    value.width > 14400 ||
    !date(value.date) ||
    !date(value.created) ||
    (value.date !== undefined &&
      value.created !== undefined &&
      value.created > value.date)
  )
    throw new MutationError('invalid-operation');
  let valid = false;
  switch (value.kind) {
    case 'Text':
      valid =
        value.contents.length <= annotationPolicy.maxNote &&
        value.box.length === 4 &&
        value.box.every(coordinate) &&
        value.box[2] > value.box[0] &&
        value.box[3] > value.box[1];
      break;
    case 'Ink':
      valid =
        value.strokes.length > 0 &&
        annotationWeight(value) <= annotationPolicy.maxInkPoints &&
        value.strokes.every(
          (s) =>
            s.length > 0 &&
            s.every(
              (p) =>
                (p.length === 2 || p.length === 3) &&
                coordinate(p[0]) &&
                coordinate(p[1]) &&
                (p[2] === undefined ||
                  (Number.isFinite(p[2]) && p[2] >= 0 && p[2] <= 1)),
            ),
        );
      break;
    case 'Highlight':
    case 'Underline':
    case 'StrikeOut':
      valid =
        value.quads.length > 0 &&
        value.quads.length <= annotationPolicy.maxQuads &&
        value.quads.every(
          (q) =>
            q.length === 4 &&
            q.every(point) &&
            Math.abs(
              (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) -
                (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]),
            ) > 1e-10,
        );
      break;
  }
  if (!valid) throw new MutationError('invalid-operation');
}

export function validateAnnotationPlan(
  pages: readonly { readonly annotations?: readonly AnnotationChange[] }[],
): void {
  let count = 0,
    points = 0,
    characters = 0;
  for (const { annotations } of pages) {
    if (!annotations?.length) continue;
    count += annotations.length;
    if (
      count > annotationPolicy.maxDocument ||
      annotations.length > annotationPolicy.maxPage
    )
      throw new MutationError('memory-pressure');
    const ids = new Set<string>();
    for (const { id, slot, value } of annotations) {
      if (
        ids.has(id) ||
        (slot !== undefined &&
          (!Number.isInteger(slot) || slot < 0 || id !== `source-${slot}`)) ||
        (slot === undefined && (!value || id.startsWith('source-'))) ||
        (value && (value.id !== id || value.source?.slot !== slot))
      )
        throw new MutationError('invalid-operation');
      ids.add(id);
      if (!value) continue;
      validateAnnotation(value);
      points += annotationWeight(value);
      if (value.kind === 'Text') characters += value.contents.length;
      if (
        points > annotationPolicy.maxPoints ||
        characters > annotationPolicy.maxNoteCharacters
      )
        throw new MutationError('memory-pressure');
    }
  }
}

export function mergeAnnotations(
  original: readonly PdfAnnotation[],
  changes: readonly AnnotationChange[],
): readonly PdfAnnotation[] {
  if (!changes.length) return original;
  const byId = new Map(changes.map((c) => [c.id, c]));
  return [
    ...original.flatMap((a) => {
      const change = byId.get(a.id);
      return change ? (change.value ? [change.value] : []) : [a];
    }),
    ...changes.flatMap((c) =>
      c.slot === undefined && c.value ? [c.value] : [],
    ),
  ];
}

export function annotationBounds(
  a: PdfAnnotation,
  margin = a.width / 2,
): PageBox {
  if (a.kind === 'Text') return a.box;
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const points of a.kind === 'Ink' ? a.strokes : a.quads)
    for (const [x, y] of points) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  return [x0 - margin, y0 - margin, x1 + margin, y1 + margin];
}

export function markupEdge(q: AnnotationQuad, kind: 'Underline' | 'StrikeOut') {
  const t = kind === 'Underline' ? 0.12 : 0.5;
  const mix = (a: PagePoint, b: PagePoint): PagePoint => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
  ];
  return [mix(q[2], q[0]), mix(q[3], q[1])] as const;
}

/** Midpoint quadratics converted to cubic commands for identical SVG and PDF centerlines. */
export function inkCurves(points: readonly InkPoint[]) {
  let start: PagePoint = [points[0]![0], points[0]![1]];
  return points.slice(1).map((point, index) => {
    const previous = points[index]!;
    const end: PagePoint =
      index === points.length - 2
        ? [point[0], point[1]]
        : [(previous[0] + point[0]) / 2, (previous[1] + point[1]) / 2];
    const control: PagePoint = [previous[0], previous[1]];
    const toward = (p: PagePoint): PagePoint => [
      p[0] + ((control[0] - p[0]) * 2) / 3,
      p[1] + ((control[1] - p[1]) * 2) / 3,
    ];
    const segment = {
      start,
      c1: toward(start),
      c2: toward(end),
      end,
      pressure: ((previous[2] ?? 0.5) + (point[2] ?? 0.5)) / 2,
    };
    start = end;
    return segment;
  });
}
