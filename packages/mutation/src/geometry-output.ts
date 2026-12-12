import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFStream,
  PDFNull,
  type PDFPage,
  type PDFObject,
  type PDFDocument,
} from 'pdf-lib';
import {
  CompatibilityError,
  GeometryError,
  identityMatrix,
  invertMatrix,
  multiplyMatrices,
  transformBox,
  transformPoint,
  validateBox,
  validateGeometry,
  geometryPolicy,
  type PageGeometryEdit,
  type PageMatrix,
  type PageBox,
  type PdfPageGeometry,
} from '@pdf/pdf-core';
const key = PDFName.of;
export const isIdentity = (matrix: PageMatrix): boolean =>
  matrix.every((n, i) => n === identityMatrix[i]);
export function validateEdit(edit: PageGeometryEdit): void {
  validateGeometry(edit.geometry);
  const [a, b, c, d, e, f] = edit.transform;
  invertMatrix(edit.transform);
  const scale = Math.hypot(a, b);
  if (
    edit.transform.some(
      (n) => !Number.isFinite(n) || Math.abs(n) > geometryPolicy.maxCoordinate,
    ) ||
    scale < 1e-7 ||
    Math.abs(scale - Math.hypot(c, d)) > 1e-7 * scale ||
    Math.abs(a * c + b * d) > 1e-7 * scale * scale ||
    a * d - b * c <= 0 ||
    !((b === 0 && c === 0) || (a === 0 && d === 0)) ||
    !Number.isFinite(e + f)
  )
    throw new GeometryError('invalid-transform');
  if (edit.clip) validateBox(edit.clip);
}
export function writeGeometry(page: PDFPage, geometry: PdfPageGeometry): void {
  validateGeometry(geometry);
  const names = [
    'mediaBox',
    'cropBox',
    'bleedBox',
    'trimBox',
    'artBox',
  ] as const;
  for (const field of names) {
    const name = key(field[0]!.toUpperCase() + field.slice(1));
    if (
      field === 'mediaBox' ||
      field === 'cropBox' ||
      geometry.explicitBoxes.includes(field)
    )
      page.node.set(name, page.doc.context.obj([...geometry[field]]));
    else page.node.delete(name);
  }
  page.node.set(key('Rotate'), PDFNumber.of(geometry.rotation));
  page.node.set(key('UserUnit'), PDFNumber.of(geometry.userUnit));
}
const numbers = (values: readonly number[]): string =>
  values.map((n) => PDFNumber.of(n).toString()).join(' ');
/** Preserve the original stream objects, using one isolated graphics-state wrapper per page instance. */
export function transformContent(page: PDFPage, edit: PageGeometryEdit): void {
  validateEdit(edit);
  if (isIdentity(edit.transform) && !edit.clip) return;
  const context = page.doc.context,
    contents = page.node.get(key('Contents'));
  const resolved = context.lookup(contents);
  const streams =
    resolved instanceof PDFArray
      ? resolved.asArray()
      : contents
        ? [contents]
        : [];
  if (!streams.length) return;
  let prefix = `q\n${numbers(edit.transform)} cm\n`;
  if (edit.clip) {
    const [x0, y0, x1, y1] = edit.clip;
    prefix += `${numbers([x0, y0, x1 - x0, y1 - y0])} re W n\n`;
  }
  page.node.set(
    key('Contents'),
    context.obj([
      context.register(context.stream(prefix)),
      ...streams,
      context.register(context.stream('\nQ\n')),
    ]),
  );
}
function arrayNumbers(
  pdf: PDFDocument,
  object: PDFObject | undefined,
  count?: number,
): number[] {
  const value = pdf.context.lookup(object);
  if (
    !(value instanceof PDFArray) ||
    (count !== undefined && value.size() !== count) ||
    value.size() > 100_000
  )
    throw new CompatibilityError('annotation-geometry');
  return value.asArray().map((v) => {
    const n = pdf.context.lookup(v);
    if (
      !(n instanceof PDFNumber) ||
      !Number.isFinite(n.asNumber()) ||
      Math.abs(n.asNumber()) > geometryPolicy.maxCoordinate
    )
      throw new CompatibilityError('annotation-geometry');
    return n.asNumber();
  });
}
function asBox(values: readonly number[]): PageBox {
  if (values.length !== 4) throw new CompatibilityError('annotation-geometry');
  return validateBox([values[0]!, values[1]!, values[2]!, values[3]!]);
}
function appearance(
  pdf: PDFDocument,
  value: PDFObject,
  rect: PageBox,
  matrix: PageMatrix,
): PDFObject {
  const stream = pdf.context.lookup(value);
  if (!(stream instanceof PDFStream))
    throw new CompatibilityError('annotation-geometry');
  const box = asBox(arrayNumbers(pdf, stream.dict.get(key('BBox')), 4));
  const rawMatrix = stream.dict.has(key('Matrix'))
    ? arrayNumbers(pdf, stream.dict.get(key('Matrix')), 6)
    : [...identityMatrix];
  const m: PageMatrix = [
    rawMatrix[0]!,
    rawMatrix[1]!,
    rawMatrix[2]!,
    rawMatrix[3]!,
    rawMatrix[4]!,
    rawMatrix[5]!,
  ];
  const bound = transformBox(m, box),
    sx = (rect[2] - rect[0]) / (bound[2] - bound[0]),
    sy = (rect[3] - rect[1]) / (bound[3] - bound[1]);
  const fit: PageMatrix = [
    sx,
    0,
    0,
    sy,
    rect[0] - sx * bound[0],
    rect[1] - sy * bound[1],
  ];
  const transform = multiplyMatrices(matrix, fit);
  return pdf.context.register(
    pdf.context.stream(`q\n${numbers(transform)} cm\n/Original Do\nQ\n`, {
      Type: 'XObject',
      Subtype: 'Form',
      BBox: [...transformBox(matrix, rect)],
      Matrix: [...identityMatrix],
      Resources: { XObject: { Original: value } },
    }),
  );
}

/** Widget appearances may be maps keyed by the button state. */
export function transformWidget(
  pdf: PDFDocument,
  dict: PDFDict,
  matrix: PageMatrix,
  clip?: PageBox,
): void {
  if (isIdentity(matrix)) return;
  const flags = dict.lookupMaybe(key('F'), PDFNumber)?.asNumber() ?? 0;
  if (flags & (8 | 16))
    throw new CompatibilityError('annotation-geometry', 'fixed-widget');
  const rect = asBox(arrayNumbers(pdf, dict.get(key('Rect')), 4));
  if (
    clip &&
    (rect[0] < clip[0] - 1e-7 ||
      rect[1] < clip[1] - 1e-7 ||
      rect[2] > clip[2] + 1e-7 ||
      rect[3] > clip[3] + 1e-7)
  )
    throw new CompatibilityError('annotation-geometry', 'clipped-widget');
  const ap = dict.lookupMaybe(key('AP'), PDFDict);
  if (ap) {
    const resized = ap.clone();
    for (const [mode, value] of ap.entries()) {
      const resolved = pdf.context.lookup(value);
      if (resolved instanceof PDFDict) {
        const states = resolved.clone();
        for (const [state, stream] of resolved.entries())
          states.set(state, appearance(pdf, stream, rect, matrix));
        resized.set(mode, states);
      } else resized.set(mode, appearance(pdf, value, rect, matrix));
    }
    dict.set(key('AP'), resized);
  }
  const angle = Math.round((Math.atan2(matrix[1], matrix[0]) * 180) / Math.PI);
  if (angle) {
    const mk =
      dict.lookupMaybe(key('MK'), PDFDict)?.clone() ?? pdf.context.obj({});
    const prior = mk.lookupMaybe(key('R'), PDFNumber)?.asNumber() ?? 0;
    mk.set(key('R'), PDFNumber.of((((prior + angle) % 360) + 360) % 360));
    dict.set(key('MK'), mk);
  }
  dict.set(key('Rect'), pdf.context.obj([...transformBox(matrix, rect)]));
}
/** Called only for affine Resize. Crop keeps every annotation byte/position untouched. */
export function transformAnnotation(
  pdf: PDFDocument,
  dict: PDFDict,
  matrix: PageMatrix,
  clip?: PageBox,
): void {
  if (isIdentity(matrix)) return;
  const flags = dict.lookupMaybe(key('F'), PDFNumber)?.asNumber() ?? 0;
  if (flags & (8 | 16))
    throw new CompatibilityError('annotation-geometry', 'fixed-appearance');
  const rect = asBox(arrayNumbers(pdf, dict.get(key('Rect')), 4));
  if (
    clip &&
    (rect[0] < clip[0] - 1e-7 ||
      rect[1] < clip[1] - 1e-7 ||
      rect[2] > clip[2] + 1e-7 ||
      rect[3] > clip[3] + 1e-7)
  )
    throw new CompatibilityError('annotation-geometry', 'cropped-appearance');
  const scale = Math.hypot(matrix[0], matrix[1]);
  const allowed = new Set([
    'Type',
    'Subtype',
    'Rect',
    'Contents',
    'P',
    'NM',
    'M',
    'F',
    'AP',
    'AS',
    'Border',
    'C',
    'StructParent',
    'OC',
    'AF',
    'Lang',
    'A',
    'Dest',
    'H',
    'QuadPoints',
    'T',
    'Popup',
    'CA',
    'RC',
    'CreationDate',
    'Subj',
    'RT',
    'IT',
    'ExData',
    'Name',
    'Open',
    'State',
    'StateModel',
    'Parent',
    'DA',
    'Q',
    'DS',
    'CL',
    'RD',
    'LE',
    'BS',
    'IC',
    'Vertices',
    'InkList',
    'L',
    'LL',
    'LLE',
    'LLO',
    'CO',
    'Measure',
    'Cap',
  ]);
  for (const name of dict.keys())
    if (
      !allowed.has(name.decodeText()) ||
      ['Measure', 'ExData', 'StructParent', 'OC', 'AF'].includes(
        name.decodeText(),
      )
    )
      throw new CompatibilityError('annotation-geometry', 'unknown-field');
  if (dict.get(key('Subtype')) === key('FreeText') && !dict.has(key('AP')))
    throw new CompatibilityError('annotation-geometry', 'freetext-appearance');
  dict.set(key('Rect'), pdf.context.obj([...transformBox(matrix, rect)]));
  for (const field of ['QuadPoints', 'Vertices', 'L', 'CL']) {
    if (!dict.has(key(field))) continue;
    const values = arrayNumbers(pdf, dict.get(key(field)));
    if (
      !values.length ||
      values.length % (field === 'QuadPoints' ? 8 : 2) ||
      (field === 'L' && values.length !== 4) ||
      (field === 'CL' && values.length !== 4 && values.length !== 6)
    )
      throw new CompatibilityError('annotation-geometry', field);
    const transformed: number[] = [];
    for (let i = 0; i < values.length; i += 2)
      transformed.push(...transformPoint(matrix, [values[i]!, values[i + 1]!]));
    dict.set(key(field), pdf.context.obj(boundedCoordinates(transformed)));
  }
  if (dict.has(key('InkList'))) {
    const ink = dict.lookup(key('InkList'), PDFArray);
    if (ink.size() > 20_000) throw new CompatibilityError('structure-limit');
    dict.set(
      key('InkList'),
      pdf.context.obj(
        ink.asArray().map((stroke) => {
          const v = arrayNumbers(pdf, stroke);
          if (!v.length || v.length % 2)
            throw new CompatibilityError('annotation-geometry', 'InkList');
          return boundedCoordinates(
            Array.from({ length: v.length / 2 }, (_, i) =>
              transformPoint(matrix, [v[2 * i]!, v[2 * i + 1]!]),
            ).flat(),
          );
        }),
      ),
    );
  }
  if (dict.has(key('AP'))) {
    const ap = dict.lookup(key('AP'), PDFDict),
      copy = ap.clone();
    for (const [state, value] of ap.entries()) {
      if (!['N', 'R', 'D'].includes(state.decodeText()))
        throw new CompatibilityError('annotation-geometry', 'AP');
      copy.set(state, appearance(pdf, value, rect, matrix));
    }
    dict.set(key('AP'), copy);
  }
  if (dict.has(key('RD'))) {
    const rd = arrayNumbers(pdf, dict.get(key('RD')), 4);
    if (rd.some((n) => n < 0))
      throw new CompatibilityError('annotation-geometry', 'RD');
    const inner = transformBox(
      matrix,
      asBox([
        rect[0] + rd[0]!,
        rect[1] + rd[1]!,
        rect[2] - rd[2]!,
        rect[3] - rd[3]!,
      ]),
    );
    const outer = transformBox(matrix, rect);
    dict.set(
      key('RD'),
      pdf.context.obj([
        inner[0] - outer[0],
        inner[1] - outer[1],
        outer[2] - inner[2],
        outer[3] - inner[3],
      ]),
    );
  }
  if (dict.has(key('Border'))) {
    const border = dict.lookup(key('Border'), PDFArray);
    if (border.size() !== 3 && border.size() !== 4)
      throw new CompatibilityError('annotation-geometry', 'Border');
    const first = arrayNumbers(
      pdf,
      pdf.context.obj(border.asArray().slice(0, 3)),
      3,
    ).map((n) => n * scale);
    if (matrix[0] === 0) [first[0], first[1]] = [first[1]!, first[0]!];
    const dash =
      border.size() === 4
        ? [arrayNumbers(pdf, border.get(3)).map((n) => n * scale)]
        : [];
    dict.set(key('Border'), pdf.context.obj([...first, ...dash]));
  }
  if (dict.has(key('BS'))) {
    const bs = dict.lookup(key('BS'), PDFDict).clone();
    if (bs.has(key('W')))
      bs.set(key('W'), PDFNumber.of(scalar(bs.get(key('W'))) * scale));
    if (bs.has(key('D')))
      bs.set(
        key('D'),
        pdf.context.obj(
          arrayNumbers(pdf, bs.get(key('D'))).map((n) => n * scale),
        ),
      );
    dict.set(key('BS'), bs);
  }
  for (const field of ['LL', 'LLE', 'LLO'])
    if (dict.has(key(field)))
      dict.set(key(field), PDFNumber.of(scalar(dict.get(key(field))) * scale));
  if (dict.has(key('CO'))) {
    const v = arrayNumbers(pdf, dict.get(key('CO')), 2);
    dict.set(
      key('CO'),
      pdf.context.obj([
        ...transformPoint(
          [matrix[0], matrix[1], matrix[2], matrix[3], 0, 0],
          [v[0]!, v[1]!],
        ),
      ]),
    );
  }
}
function boundedCoordinates(values: number[]): number[] {
  if (
    values.some(
      (n) => !Number.isFinite(n) || Math.abs(n) > geometryPolicy.maxCoordinate,
    )
  )
    throw new CompatibilityError('annotation-geometry', 'coordinate-limit');
  return values;
}
function scalar(value: PDFObject | undefined): number {
  if (
    !(value instanceof PDFNumber) ||
    !Number.isFinite(value.asNumber()) ||
    Math.abs(value.asNumber()) > geometryPolicy.maxCoordinate
  )
    throw new CompatibilityError('destination-geometry');
  return value.asNumber();
}
/** A right-angle, uniform affine mapping can preserve PDF's partially-null destinations exactly. */
export function transformDestination(
  tail: readonly PDFObject[],
  matrix: PageMatrix,
  physicalScale: number,
): readonly PDFObject[] {
  if (isIdentity(matrix) && physicalScale === 1) return tail;
  const kind = tail[0] instanceof PDFName ? tail[0].decodeText() : '';
  const coord = (
    v: PDFObject | undefined,
    coefficient: number,
    offset: number,
  ): PDFObject =>
    v === PDFNull ? PDFNull : PDFNumber.of(scalar(v) * coefficient + offset);
  const [a, b, c, d, e, f] = matrix;
  if (kind === 'XYZ') {
    const zoom =
      tail[3] === PDFNull
        ? PDFNull
        : scalar(tail[3]) === 0
          ? PDFNumber.of(0)
          : PDFNumber.of(scalar(tail[3]) / physicalScale);
    return [
      key('XYZ'),
      a !== 0 ? coord(tail[1], a, e) : coord(tail[2], c, e),
      d !== 0 ? coord(tail[2], d, f) : coord(tail[1], b, f),
      zoom,
    ];
  }
  if (['FitH', 'FitBH', 'FitV', 'FitBV'].includes(kind)) {
    const horizontal = kind.endsWith('H'),
      swap = a === 0;
    const name = swap ? kind.slice(0, -1) + (horizontal ? 'V' : 'H') : kind;
    return [
      key(name),
      horizontal
        ? swap
          ? coord(tail[1], c, e)
          : coord(tail[1], d, f)
        : swap
          ? coord(tail[1], b, f)
          : coord(tail[1], a, e),
    ];
  }
  if (kind === 'FitR')
    return [
      key('FitR'),
      ...transformBox(matrix, asBox(tail.slice(1).map(scalar))).map(
        PDFNumber.of,
      ),
    ];
  if (kind === 'Fit' || kind === 'FitB') return tail;
  throw new CompatibilityError('destination-geometry');
}
export function sameGeometry(a: PdfPageGeometry, b: PdfPageGeometry): boolean {
  return (
    (['mediaBox', 'cropBox', 'bleedBox', 'trimBox', 'artBox'] as const).every(
      (field) => a[field].every((v, i) => Math.abs(v - b[field][i]!) < 1e-6),
    ) &&
    a.rotation === b.rotation &&
    a.userUnit === b.userUnit &&
    a.explicitBoxes.join() === b.explicitBoxes.join()
  );
}
