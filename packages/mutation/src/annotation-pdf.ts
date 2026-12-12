import {
  annotationBounds,
  annotationKinds,
  annotationPolicy,
  annotationWeight,
  geometryPolicy,
  inkCurves,
  markupEdge,
  MutationError,
  validateBox,
  validateAnnotation,
  type AnnotationChange,
  type AnnotationKind,
  type AnnotationQuad,
  type InkPoint,
  type PageBox,
  type PagePoint,
  type PdfAnnotation,
} from '@pdf/pdf-core';
import {
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFString,
  type PDFDocument,
  type PDFObject,
  type PDFPage,
} from 'pdf-lib';
import { key } from './compatibility';

function numbers(pdf: PDFDocument, raw: PDFObject | undefined, limit: number) {
  const array = pdf.context.lookup(raw);
  if (!(array instanceof PDFArray) || array.size() > limit) return;
  const values = array.asArray().map((item) => pdf.context.lookup(item));
  if (
    values.some(
      (item) =>
        !(item instanceof PDFNumber) ||
        !Number.isFinite(item.asNumber()) ||
        Math.abs(item.asNumber()) > geometryPolicy.maxCoordinate,
    )
  )
    return;
  return (values as PDFNumber[]).map((item) => item.asNumber());
}
const points = (v: readonly number[]): PagePoint[] =>
  Array.from({ length: v.length / 2 }, (_, i) => [v[i * 2]!, v[i * 2 + 1]!]);

function readColor(raw?: readonly number[]): string {
  if (
    !raw?.length ||
    ![1, 3, 4].includes(raw.length) ||
    raw.some((n) => n < 0 || n > 1)
  )
    return '#ffdb38';
  const rgb =
    raw.length === 1
      ? [raw[0]!, raw[0]!, raw[0]!]
      : raw.length === 4
        ? raw.slice(0, 3).map((n) => (1 - n) * (1 - raw[3]!))
        : raw;
  return (
    '#' +
    rgb
      .map((n) =>
        Math.round(n * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

/** Convert the PDF perimeter form to Z order when the supplied edges run around the boundary. */
function normalizeQuad(q: AnnotationQuad): AnnotationQuad {
  const turn = (a: PagePoint, b: PagePoint, c: PagePoint) =>
    (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
  const directions = q.map((p, i) => turn(p, q[(i + 1) % 4]!, q[(i + 2) % 4]!));
  return directions.every((n) => n > 0) || directions.every((n) => n < 0)
    ? [q[3], q[2], q[0], q[1]]
    : q;
}

function readAnnotation(
  pdf: PDFDocument,
  value: PDFObject,
  slot: number,
  page: PDFPage,
  referenced: ReadonlySet<PDFObject>,
): PdfAnnotation | undefined {
  const dict = pdf.context.lookup(value);
  if (!(dict instanceof PDFDict)) return;
  const subtype = dict.lookup(key('Subtype'));
  if (!(subtype instanceof PDFName)) return;
  const kind = subtype.decodeText() as AnnotationKind;
  if (!annotationKinds.includes(kind)) return;
  const number = (raw: PDFObject | undefined, fallback: number) => {
    const item = pdf.context.lookup(raw);
    return item instanceof PDFNumber ? item.asNumber() : fallback;
  };
  const flags = number(dict.get(key('F')), 0);
  // Hidden annotations remain in the source graph and are never revealed by this UI.
  if (flags & (1 | 2 | 32)) return;
  const style = dict.lookup(key('BS'));
  const child = (parent: PDFObject | undefined, field: string) =>
    parent instanceof PDFDict ? parent.lookup(key(field)) : undefined;
  const normal = child(dict.lookup(key('AP')), 'N');
  const alpha =
    normal instanceof PDFRawStream
      ? child(child(child(normal.dict, 'Resources'), 'ExtGState'), 'Alpha')
      : undefined;
  const width =
    style instanceof PDFDict
      ? number(style.get(key('W')), 1)
      : number(
          child(alpha, 'LW'),
          numbers(pdf, dict.get(key('Border')), 4)?.[2] ?? 1,
        );
  const owner = dict.get(key('P'));
  const data = {
    id: `source-${slot}`,
    source: {
      slot,
      ...(value instanceof PDFRef
        ? { renderId: `${value.objectNumber}R${value.generationNumber || ''}` }
        : {}),
      locked:
        !(value instanceof PDFRef) ||
        !!(flags & (8 | 16 | 64 | 128 | 512)) ||
        (!!owner && owner !== page.ref) ||
        referenced.has(dict) ||
        [
          'A',
          'AA',
          'Parent',
          'Popup',
          'IRT',
          'OC',
          'AF',
          'StructParent',
          'RC',
          'ExData',
        ].some((field) => dict.has(key(field))),
    },
    color: readColor(numbers(pdf, dict.get(key('C')), 4)),
    opacity: number(dict.get(key('CA')), 1),
    width: width > 0 ? width : 1,
  };
  let annotation: PdfAnnotation;
  if (kind === 'Text') {
    const rect = numbers(pdf, dict.get(key('Rect')), 4);
    if (rect?.length !== 4) return;
    const value = dict.lookup(key('Contents'));
    // Bound the encoded string before allocating its decoded counterpart.
    if (
      (value instanceof PDFString || value instanceof PDFHexString) &&
      value.sizeInBytes() > annotationPolicy.maxNote * 12
    )
      return;
    const contents =
      value instanceof PDFString || value instanceof PDFHexString
        ? value.decodeText()
        : '';
    annotation = { ...data, kind, contents, box: rect as unknown as PageBox };
  } else if (kind === 'Ink') {
    const array = dict.lookup(key('InkList'));
    if (
      !(array instanceof PDFArray) ||
      array.size() > annotationPolicy.maxInkPoints
    )
      return;
    const strokes: PagePoint[][] = [];
    let budget = annotationPolicy.maxInkPoints;
    for (const stroke of array.asArray()) {
      const v = numbers(pdf, stroke, budget * 2);
      if (!v?.length || v.length % 2) return;
      const list = points(v);
      budget -= list.length;
      strokes.push(list);
    }
    annotation = { ...data, kind, strokes };
  } else {
    const values = numbers(
      pdf,
      dict.get(key('QuadPoints')),
      annotationPolicy.maxQuads * 8,
    );
    if (!values?.length || values.length % 8) return;
    const quads: AnnotationQuad[] = [];
    for (let i = 0; i < values.length; i += 8)
      quads.push(
        normalizeQuad(
          points(values.slice(i, i + 8)) as unknown as AnnotationQuad,
        ),
      );
    annotation = { ...data, kind, quads };
  }
  try {
    validateAnnotation(annotation);
    return annotation;
  } catch {
    return;
  }
}

/** Short-lived parser projection. Unsupported, hidden and oversized entries stay in the PDF. */
export function readAnnotations(
  pdf: PDFDocument,
): readonly (readonly PdfAnnotation[])[] {
  let remaining = annotationPolicy.maxDocument,
    geometry = annotationPolicy.maxPoints,
    contents = annotationPolicy.maxNoteCharacters;
  return pdf.getPages().map((page) => {
    const array = page.node.lookup(key('Annots'));
    if (
      !(array instanceof PDFArray) ||
      !remaining ||
      array.size() > annotationPolicy.maxDocument
    )
      return [];
    const values = array.asArray();
    const referenced = relatedAnnotations(pdf, values);
    const result: PdfAnnotation[] = [];
    for (
      let i = 0;
      i < values.length &&
      remaining > 0 &&
      result.length < annotationPolicy.maxPage;
      i++
    ) {
      const value = readAnnotation(pdf, values[i]!, i, page, referenced);
      if (!value) continue;
      const weight = annotationWeight(value);
      const textLength = value.kind === 'Text' ? value.contents.length : 0;
      if (weight > geometry || textLength > contents) continue;
      geometry -= weight;
      contents -= textLength;
      remaining--;
      result.push(value);
    }
    return result;
  });
}

export function relatedAnnotations(
  pdf: PDFDocument,
  values: readonly PDFObject[],
) {
  const referenced = new Set<PDFObject>();
  for (const value of values) {
    const dict = pdf.context.lookup(value);
    if (!(dict instanceof PDFDict)) continue;
    for (const field of ['Parent', 'Popup', 'IRT']) {
      const target = dict.lookup(key(field));
      if (target instanceof PDFDict) referenced.add(target);
    }
  }
  return referenced;
}

export function checkedAnnotationChange(
  pdf: PDFDocument,
  page: PDFPage,
  original: PDFObject,
  slot: number,
  change: AnnotationChange,
  related: ReadonlySet<PDFObject>,
): void {
  const source = readAnnotation(pdf, original, slot, page, related);
  if (
    !source ||
    source.source?.locked ||
    (change.value && change.value.kind !== source.kind)
  )
    throw new MutationError('invalid-operation');
}

const pdfNum = (n: number) =>
  n.toFixed(7).replace(/0+$/, '').replace(/\.$/, '');
function appearance(pdf: PDFDocument, a: PdfAnnotation, rect: PageBox) {
  const p = (point: InkPoint) =>
    `${pdfNum(point[0]! - rect[0])} ${pdfNum(point[1]! - rect[1])}`;
  const n = pdfNum;
  const rgb = [1, 3, 5].map((i) => parseInt(a.color.slice(i, i + 2), 16) / 255);
  const color = rgb.map(n).join(' ');
  const ops = [
    'q',
    '/Alpha gs',
    `${color} rg`,
    `${color} RG`,
    '1 J 1 j',
    `${n(a.width)} w`,
  ];
  const line = (start: PagePoint, end: PagePoint) =>
    ops.push(`${p(start)} m ${p(end)} l S`);
  if (a.kind === 'Text') {
    const [x, y, x1, y1] = rect;
    const w = x1 - x,
      h = y1 - y;
    ops.push(
      `0 0 ${n(w)} ${n(h)} re f`,
      '0.18 0.16 0.12 RG',
      `${n(Math.min(w, h) / 12)} w`,
    );
    for (const at of [0.32, 0.5, 0.68])
      line([x + w * 0.22, y + h * at], [x + w * 0.78, y + h * at]);
  } else if (a.kind === 'Ink') {
    for (const stroke of a.strokes) paintStroke(stroke);
  } else
    for (const q of a.quads) {
      if (a.kind === 'Highlight')
        ops.push(`${p(q[0])} m ${p(q[1])} l ${p(q[3])} l ${p(q[2])} l h f`);
      else line(...markupEdge(q, a.kind));
    }
  function paintStroke(stroke: readonly InkPoint[]) {
    const first = stroke[0]!;
    if (stroke.every((v) => v[0] === first[0] && v[1] === first[1])) {
      const width =
        first[2] === undefined ? a.width : pressureWidth(a.width, first[2]);
      ops.push(
        `${n(width)} w ${p(first)} m ${p([first[0] + 1e-6, first[1]])} l S`,
      );
      return;
    }
    const pressure = stroke.some((v) => v[2] !== undefined);
    ops.push(`${p(first)} m`);
    for (const curve of inkCurves(stroke)) {
      if (pressure)
        ops.push(
          `${n(pressureWidth(a.width, curve.pressure))} w ${p(curve.start)} m`,
        );
      ops.push(`${p(curve.c1)} ${p(curve.c2)} ${p(curve.end)} c`);
      if (pressure) ops.push('S');
    }
    if (!pressure) ops.push('S');
  }
  ops.push('Q');
  return pdf.context.register(
    pdf.context.flateStream(ops.join('\n'), {
      Type: 'XObject',
      Subtype: 'Form',
      FormType: 1,
      BBox: [0, 0, rect[2] - rect[0], rect[3] - rect[1]],
      Resources: {
        ExtGState: {
          Alpha: {
            Type: 'ExtGState',
            CA: a.opacity,
            ca: a.opacity,
            LW: a.width,
            BM: a.kind === 'Highlight' ? 'Multiply' : 'Normal',
          },
        },
      },
    }),
  );
}
const pressureWidth = (width: number, pressure: number) =>
  width * (0.25 + pressure * 0.75);

export function writeAnnotation(
  pdf: PDFDocument,
  page: PDFPage,
  a: PdfAnnotation,
  id: string,
  original?: PDFDict,
): PDFDict {
  validateAnnotation(a);
  const rect = validateBox(
    annotationBounds(a, a.kind === 'Highlight' ? 0 : a.width * 0.5 + 0.001),
  );
  const dict =
    original ??
    pdf.context.obj({
      Type: 'Annot',
      Subtype: a.kind,
      F: 4,
      NM: PDFHexString.fromText(id),
    });
  dict.set(key('Rect'), pdf.context.obj([...rect]));
  dict.set(key('P'), page.ref);
  dict.set(
    key('C'),
    pdf.context.obj(
      [1, 3, 5].map((i) => parseInt(a.color.slice(i, i + 2), 16) / 255),
    ),
  );
  dict.set(key('CA'), PDFNumber.of(a.opacity));
  if (a.date !== undefined) {
    const date = PDFString.fromDate(new Date(a.date));
    dict.set(key('M'), date);
    if (!original)
      dict.set(
        key('CreationDate'),
        a.created === undefined
          ? date
          : PDFString.fromDate(new Date(a.created)),
      );
  }
  if (a.kind === 'Text') {
    if (!original) dict.set(key('Name'), key('Note'));
    dict.set(key('Contents'), PDFHexString.fromText(a.contents));
  } else if (a.kind === 'Ink') {
    dict.set(
      key('InkList'),
      pdf.context.obj(
        a.strokes.map((s) =>
          s.flatMap((point) => [
            point[0],
            point[1],
            ...(s.length === 1 ? [point[0], point[1]] : []),
          ]),
        ),
      ),
    );
    const prior = dict.lookup(key('BS'));
    const style =
      prior instanceof PDFDict ? prior.clone() : pdf.context.obj({ S: 'S' });
    style.set(key('W'), PDFNumber.of(a.width));
    dict.set(key('BS'), style);
  } else dict.set(key('QuadPoints'), pdf.context.obj(a.quads.flat(2)));
  const existing = dict.lookup(key('AP'));
  const ap =
    existing instanceof PDFDict ? existing.clone() : pdf.context.obj({});
  ap.set(key('N'), appearance(pdf, a, rect));
  dict.set(key('AP'), ap);
  return dict;
}
