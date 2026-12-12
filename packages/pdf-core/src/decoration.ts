import { MutationError } from './mutation';
import { pageLabel } from './navigation';
import { type ImageAsset, validateGraphic } from './graphic-editor';
import {
  type AddedText,
  type TextStyle,
  defaultTextStyle,
  validateTextBox,
} from './text-editor';
import {
  checkSignatureInk,
  checkSignatureCrop,
  type SignatureInk,
  type SignatureCrop,
} from './visual-signature';
import {
  identityMatrix,
  invertMatrix,
  multiplyMatrices,
  pdfToVisible,
  visibleSize,
  type PageMatrix,
  type PdfPageGeometry,
} from './geometry';

export const decorationPolicy = Object.freeze({
  maxGroups: 24,
  maxPages: 20_000,
  maxText: 512,
  maxCopies: 256,
  maxMarks: 80_000,
  maxAttachmentBytes: 32 * 1024 * 1024,
});
export type DecorationAlignment = 'left' | 'center' | 'right';
export type DecorationRow = 'top' | 'middle' | 'bottom';
export interface DecorationPosition {
  readonly horizontal: DecorationAlignment;
  readonly vertical: DecorationRow;
  readonly x: number;
  readonly y: number;
  readonly margin: number;
  readonly units: 'points' | 'percent';
}
export interface DecorationBase {
  readonly id: string;
  readonly pageIds: readonly string[];
  readonly position: DecorationPosition;
  readonly evenHorizontal?: DecorationAlignment;
  readonly opacity: number;
  readonly angle: number;
  readonly layer: 'foreground' | 'background';
  readonly repeat?: { readonly x: number; readonly y: number };
  readonly signature?: 'handwriting' | 'typed' | 'image' | 'stamp';
  readonly signatureCaption?: string;
}
export type Decoration =
  | (DecorationBase & {
      readonly kind: 'text';
      readonly text: string;
      readonly style: TextStyle;
      readonly width: number;
    })
  | (DecorationBase & {
      readonly kind: 'image';
      readonly asset: ImageAsset;
      readonly width: number;
      readonly crop?: SignatureCrop;
    })
  | (DecorationBase & {
      readonly kind: 'ink';
      readonly signature: 'handwriting';
      readonly ink: SignatureInk;
      readonly width: number;
    })
  | (DecorationBase & {
      readonly kind: 'number';
      readonly template: string;
      readonly style: TextStyle;
      readonly counter: 'physical' | 'selection' | 'label';
      readonly start: number;
      readonly numberStyle: 'D' | 'r' | 'R';
    })
  | (DecorationBase & {
      readonly kind: 'running';
      readonly fields: readonly [
        string,
        string,
        string,
        string,
        string,
        string,
      ];
      readonly style: TextStyle;
      readonly line: boolean;
      readonly mirrorEven?: boolean;
      readonly date: string;
      readonly title: string;
      readonly author: string;
    });
export interface DecorationPage {
  readonly id: string;
  readonly label: string;
}
export interface DecorationPlan {
  readonly groups: readonly Decoration[];
  readonly pages: readonly DecorationPage[];
}
export interface DecorationScope {
  readonly range: 'all' | 'current' | 'selected' | 'custom';
  readonly expression: string;
  readonly parity: 'all' | 'odd' | 'even';
  readonly excludeFirst: boolean;
  readonly excludeLast: boolean;
}

const invalid = (): never => {
  throw new MutationError('invalid-operation');
};
const inRange = (n: number, min: number, max: number) =>
  Number.isFinite(n) && n >= min && n <= max;
const validId = (v: unknown): v is string =>
  typeof v === 'string' && /^[a-z0-9_-]{1,72}$/i.test(v);
const alignments = ['left', 'center', 'right'];
const rows = ['top', 'middle', 'bottom'];

export function scopePages(
  pages: readonly { readonly id: string }[],
  scope: DecorationScope,
  current: string,
  selected: ReadonlySet<string>,
): readonly string[] {
  const intervals: [number, number][] = [];
  if (scope.range === 'custom') {
    if (scope.expression.length > 20_000) invalid();
    for (const token of scope.expression.split(',')) {
      const match = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(token);
      if (!match) return invalid();
      const first = Number(match[1]),
        last = Number(match[2] ?? match[1]);
      if (
        !inRange(first, 1, pages.length) ||
        !inRange(last, first, pages.length)
      )
        invalid();
      intervals.push([first, last]);
    }
    intervals.sort((a, b) => a[0] - b[0]);
  }
  let cursor = 0;
  return pages.flatMap(({ id }, index) => {
    const number = index + 1;
    while (intervals[cursor] && intervals[cursor]![1] < number) cursor++;
    const included =
      scope.range === 'all' ||
      (scope.range === 'custom' &&
        (intervals[cursor]?.[0] ?? Infinity) <= number) ||
      (scope.range === 'current' && current === id) ||
      (scope.range === 'selected' && selected.has(id));
    return included &&
      (scope.parity === 'all' ||
        number % 2 === Number(scope.parity === 'odd')) &&
      (!scope.excludeFirst || index !== 0) &&
      (!scope.excludeLast || number !== pages.length)
      ? [id]
      : [];
  });
}

const validateText = (text: string, style: TextStyle) => {
  if (typeof text !== 'string' || text.length > decorationPolicy.maxText)
    invalid();
  validateTextBox({ text, style, width: 200, height: 200 });
};
export function validateDecorations(groups: readonly Decoration[]): void {
  if (
    groups.length > decorationPolicy.maxGroups ||
    new Set(groups.map((group) => group.id)).size !== groups.length
  )
    invalid();
  const assets = new Set<Blob>();
  let bytes = 0;
  for (const group of groups) {
    const p = group.position;
    if (
      !validId(group.id) ||
      !group.pageIds.length ||
      group.pageIds.length > decorationPolicy.maxPages ||
      new Set(group.pageIds).size !== group.pageIds.length ||
      group.pageIds.some((id) => !validId(id)) ||
      !alignments.includes(p.horizontal) ||
      !rows.includes(p.vertical) ||
      !['points', 'percent'].includes(p.units) ||
      !inRange(p.x, -14400, 14400) ||
      !inRange(p.y, -14400, 14400) ||
      !inRange(p.margin, 0, 14400) ||
      !inRange(group.opacity, 0, 1) ||
      !inRange(group.angle, -360, 360) ||
      !['foreground', 'background'].includes(group.layer) ||
      (group.signature !== undefined &&
        (group.signature !== 'handwriting' || group.kind !== 'ink') &&
        (group.signature !== 'typed' || group.kind !== 'text') &&
        (!['image', 'stamp'].includes(group.signature) ||
          group.kind !== 'image')) ||
      (group.evenHorizontal !== undefined &&
        !alignments.includes(group.evenHorizontal)) ||
      (group.repeat &&
        (group.signature ||
          !['text', 'image'].includes(group.kind) ||
          !inRange(group.repeat.x, 8, 14400) ||
          !inRange(group.repeat.y, 8, 14400)))
    )
      invalid();
    if (group.signatureCaption !== undefined) {
      if (!group.signature) invalid();
      validateText(group.signatureCaption, defaultTextStyle);
    }
    switch (group.kind) {
      case 'text':
        if (!group.text.trim() || !inRange(group.width, 1, 100)) invalid();
        validateText(group.text, group.style);
        break;
      case 'image':
        if (!inRange(group.width, 1, 100)) invalid();
        if (group.crop) {
          if (!group.signature) invalid();
          checkSignatureCrop(group.crop);
        }
        validateGraphic({
          kind: 'image',
          id: group.id,
          matrix: identityMatrix,
          width: 30,
          height: 30,
          opacity: group.opacity,
          aspectLocked: true,
          asset: group.asset,
        });
        if (!assets.has(group.asset.blob)) {
          assets.add(group.asset.blob);
          bytes += group.asset.blob.size;
        }
        break;
      case 'ink':
        if (group.signature !== 'handwriting' || !inRange(group.width, 1, 100))
          invalid();
        checkSignatureInk(group.ink);
        break;
      case 'number':
        if (
          !['physical', 'selection', 'label'].includes(group.counter) ||
          !['D', 'r', 'R'].includes(group.numberStyle) ||
          !Number.isInteger(group.start) ||
          !inRange(group.start, 1, 20_000) ||
          !group.template.trim()
        )
          invalid();
        validateText(group.template, group.style);
        break;
      case 'running':
        if (
          group.fields.length !== 6 ||
          !group.fields.some((field) => field.trim()) ||
          typeof group.line !== 'boolean' ||
          (group.mirrorEven !== undefined &&
            typeof group.mirrorEven !== 'boolean')
        )
          invalid();
        for (const value of [
          ...group.fields,
          group.date,
          group.title,
          group.author,
        ])
          validateText(value, group.style);
        break;
      default:
        invalid();
    }
  }
  if (bytes > decorationPolicy.maxAttachmentBytes)
    throw new MutationError('memory-pressure');
}

export interface DecorationFields {
  readonly physical: number;
  readonly selected: number;
  readonly total: number;
  readonly count: number;
  readonly label: string;
}
export function decorationText(
  group: Extract<Decoration, { kind: 'number' | 'running' }>,
  template: string,
  fields: DecorationFields,
): string {
  const number =
    group.kind !== 'number'
      ? String(fields.physical)
      : group.counter === 'label'
        ? fields.label
        : pageLabel({
            style: group.numberStyle,
            prefix: '',
            start:
              (group.counter === 'physical'
                ? fields.physical
                : fields.selected) +
              group.start -
              1,
          });
  const variables: Record<string, string> = {
    page: number,
    total: String(fields.total),
    count: String(fields.count),
    label: fields.label,
    physical: String(fields.physical),
    selected: String(fields.selected),
    date: group.kind === 'running' ? group.date : '',
    title: group.kind === 'running' ? group.title : '',
    author: group.kind === 'running' ? group.author : '',
  };
  return template.replace(/\{([a-z]+)\}/g, (token: string, name: string) =>
    Object.hasOwn(variables, name) ? variables[name]! : token,
  );
}

export interface DecorationBox {
  readonly width: number;
  readonly height: number;
  readonly position: DecorationPosition;
  readonly text?: string;
  readonly rule?: boolean;
  readonly companionOf?: { readonly height: number };
}
export function decorationBoxes(
  group: Decoration,
  geometry: PdfPageGeometry,
  fields: DecorationFields,
): readonly DecorationBox[] {
  const [pageWidth, pageHeight] = visibleSize(geometry);
  const margin = group.position.margin;
  const space = pageWidth - 2 * margin,
    height = pageHeight - 2 * margin;
  if (space < 3 || height < 1) invalid();
  const position =
    fields.physical % 2 === 0 && group.evenHorizontal
      ? { ...group.position, horizontal: group.evenHorizontal }
      : group.position;
  if (group.kind === 'image') {
    const turned = group.asset.orientation >= 5;
    const originalAspect = turned
      ? group.asset.height / group.asset.width
      : group.asset.width / group.asset.height;
    const aspect = group.crop
      ? (originalAspect * (1 - group.crop.left - group.crop.right)) /
        (1 - group.crop.top - group.crop.bottom)
      : originalAspect;
    const width = Math.min((space * group.width) / 100, height * aspect);
    return signatureBoxes(group, { width, height: width / aspect, position });
  }
  if (group.kind === 'ink') {
    const aspect = group.ink.width / group.ink.height;
    const width = Math.min((space * group.width) / 100, height * aspect);
    return signatureBoxes(group, { width, height: width / aspect, position });
  }
  if (group.kind === 'running')
    return group.fields.flatMap((value, index) => {
      const text = decorationText(group, value, fields);
      const horizontal = alignments[index % 3] as DecorationAlignment;
      const slot =
        fields.physical % 2 === 0 && group.mirrorEven
          ? horizontal === 'left'
            ? 'right'
            : horizontal === 'right'
              ? 'left'
              : horizontal
          : horizontal;
      return text
        ? [
            {
              text,
              width: space / 3,
              height: height / 3,
              position: {
                ...position,
                horizontal: slot,
                vertical: index < 3 ? ('top' as const) : ('bottom' as const),
              },
              rule: group.line,
            },
          ]
        : [];
    });
  const text =
    group.kind === 'number'
      ? decorationText(group, group.template, fields)
      : [group.text, group.signatureCaption].filter(Boolean).join('\n');
  return text
    ? [
        {
          text,
          width:
            group.kind === 'number' ? space / 3 : (space * group.width) / 100,
          height,
          position,
        },
      ]
    : [];
}

function signatureBoxes(
  group: Decoration,
  box: DecorationBox,
): readonly DecorationBox[] {
  if (!group.signatureCaption?.trim()) return [box];
  return [
    box,
    {
      ...box,
      companionOf: { height: box.height },
      text: group.signatureCaption,
      height: 72,
    },
  ];
}

/** Coordinates are physical display points. A 90-degree page uses the same visible anchors. */
export function decorationMatrices(
  group: Decoration,
  geometry: PdfPageGeometry,
  box: Pick<DecorationBox, 'width' | 'height' | 'position' | 'companionOf'>,
  output = false,
): readonly PageMatrix[] {
  if (box.companionOf) {
    const height = box.companionOf.height;
    return decorationMatrices(
      group,
      geometry,
      { height, width: box.width, position: box.position },
      output,
    ).map((matrix) => multiplyMatrices(matrix, [1, 0, 0, 1, 0, height + 4]));
  }
  const [pageWidth, pageHeight] = visibleSize(geometry);
  const p = box.position,
    w = box.width,
    h = box.height;
  const rotation = (group.angle * Math.PI) / 180;
  const a = Math.cos(rotation),
    b = Math.sin(rotation);
  const boundsWidth = Math.abs(a) * w + Math.abs(b) * h;
  const boundsHeight = Math.abs(b) * w + Math.abs(a) * h;
  const margin = p.margin;
  const x =
    (p.horizontal === 'left'
      ? margin
      : p.horizontal === 'center'
        ? (pageWidth - boundsWidth) / 2
        : pageWidth - margin - boundsWidth) +
    (p.units === 'percent' ? (p.x * pageWidth) / 100 : p.x);
  const y =
    (p.vertical === 'top'
      ? margin
      : p.vertical === 'middle'
        ? (pageHeight - boundsHeight) / 2
        : pageHeight - margin - boundsHeight) +
    (p.units === 'percent' ? (p.y * pageHeight) / 100 : p.y);
  const base = output ? invertMatrix(pdfToVisible(geometry)) : identityMatrix;
  if (
    group.signature &&
    (x >= pageWidth ||
      y >= pageHeight ||
      x + boundsWidth <= 0 ||
      y + boundsHeight <= 0)
  )
    throw new MutationError('invalid-operation');
  const position = (left: number, top: number): PageMatrix =>
    multiplyMatrices(base, [
      a,
      b,
      -b,
      a,
      left + (boundsWidth - a * w + b * h) / 2,
      top + (boundsHeight - b * w - a * h) / 2,
    ]);
  if (!group.repeat) return [position(x, y)];
  const stepX = group.repeat.x,
    stepY = group.repeat.y;
  const columns = Math.ceil((pageWidth + boundsWidth) / stepX) + 1;
  const lines = Math.ceil((pageHeight + boundsHeight) / stepY) + 1;
  if (columns * lines > decorationPolicy.maxCopies)
    throw new MutationError('memory-pressure');
  const startX = (((x % stepX) + stepX) % stepX) - stepX;
  const startY = (((y % stepY) + stepY) % stepY) - stepY;
  return Array.from({ length: columns * lines }, (_, i) =>
    position(
      startX + (i % columns) * stepX,
      startY + Math.floor(i / columns) * stepY,
    ),
  );
}

export const decorationTextBox = (
  group: Decoration,
  box: DecorationBox,
): AddedText => ({
  id: group.id,
  text: box.text ?? '',
  width: box.width,
  height: box.height,
  style:
    group.kind === 'running'
      ? { ...group.style, align: box.position.horizontal }
      : group.kind === 'image' || group.kind === 'ink'
        ? { ...defaultTextStyle, size: 10, align: 'center' }
        : group.style,
  matrix: identityMatrix,
});
