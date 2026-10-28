import type { ImageAsset, AddedGraphic } from './graphic-editor';
import type { PdfTextPage } from './text';
import type { JobContext } from '@pdf/core';
import {
  invertMatrix,
  multiplyMatrices,
  pdfToVisible,
  type PageMatrix,
  type PageBox,
  transformPoint,
  type PageGeometryEdit,
} from './geometry';
import { MutationError } from './mutation';

export type TextFont = 'noto-sans' | 'liberation-serif';
export interface TextStyle {
  readonly font: TextFont;
  readonly size: number;
  readonly color: string;
  readonly bold: boolean;
  readonly italic: boolean;
  readonly align: 'left' | 'center' | 'right';
  readonly lineHeight: number;
}
export interface TextBox {
  readonly text: string;
  readonly style: TextStyle;
  /** Physical PDF points in the local box, independent of source UserUnit. */
  readonly width: number;
  readonly height: number;
}
export interface AddedText extends TextBox {
  readonly id: string;
  /** Local top-left/downward box coordinates -> original/source PDF coordinates. */
  readonly matrix: PageMatrix;
  /** Source-space clip retained when a later Resize changes the visible canvas. */
  readonly clip?: PageBox;
}
export interface TextLine {
  readonly text: string;
  readonly x: number;
  readonly baseline: number;
  readonly width: number;
}
export interface TextLayout {
  readonly ascent: number;
  readonly descent: number;
  readonly lines: readonly TextLine[];
  readonly height: number;
  /** Same shaped glyph outlines as output; bounded, transient preview data. */
  readonly path: string;
}
export interface TextLayoutEngine {
  /** Keep only image assets reachable from the current document or its history. */
  retainImageAssets?(assets: readonly ImageAsset[]): void;
  importImage?(file: File, context: JobContext): Promise<ImageAsset>;
  layout(box: TextBox, context: JobContext): Promise<TextLayout>;
  augment(
    base: PdfTextPage,
    objects: readonly AddedText[],
    edit: PageGeometryEdit,
    context: JobContext,
  ): Promise<PdfTextPage>;
  paint(
    canvas: HTMLCanvasElement,
    objects: readonly AddedText[],
    edit: PageGeometryEdit,
    context: JobContext,
    graphics?: readonly AddedGraphic[],
    order?: readonly string[],
  ): Promise<void>;
  dispose(): void;
}
export const textEditorPolicy = Object.freeze({
  maxCharacters: 10_000,
  maxObjects: 2_000,
  maxPageObjects: 200,
  maxDocumentCharacters: 200_000,
  maxHistoryBytes: 16 * 1024 * 1024,
  maxPreviewBytes: 4 * 1024 * 1024,
  minSize: 4,
  maxSize: 288,
  maxDimension: 14_400,
});
export const defaultTextStyle: TextStyle = Object.freeze({
  font: 'noto-sans',
  size: 16,
  color: '#18243a',
  bold: false,
  italic: false,
  align: 'left',
  lineHeight: 1.4,
});
export function validateTextBox(box: TextBox): void {
  const s = box.style;
  if (
    typeof box.text !== 'string' ||
    box.text.length > textEditorPolicy.maxCharacters ||
    /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(
      box.text,
    ) ||
    Array.from(box.text).some((c) => {
      const n = c.charCodeAt(0);
      return (n < 32 && ![9, 10, 13].includes(n)) || n === 127;
    }) ||
    !['noto-sans', 'liberation-serif'].includes(s.font) ||
    !Number.isFinite(s.size) ||
    s.size < textEditorPolicy.minSize ||
    s.size > textEditorPolicy.maxSize ||
    !Number.isFinite(s.lineHeight) ||
    s.lineHeight < 1 ||
    s.lineHeight > 3 ||
    !['left', 'center', 'right'].includes(s.align) ||
    !/^#[0-9a-f]{6}$/i.test(s.color) ||
    typeof s.bold !== 'boolean' ||
    typeof s.italic !== 'boolean' ||
    ![box.width, box.height].every(
      (n) => Number.isFinite(n) && n >= 1 && n <= textEditorPolicy.maxDimension,
    )
  )
    throw new MutationError('invalid-operation');
}
export function validateAddedText(value: AddedText): void {
  validateTextBox(value);
  validateObjectFrame(value);
}
export function validateObjectFrame(
  value: Pick<AddedText, 'id' | 'matrix' | 'clip' | 'width' | 'height'>,
): void {
  if (
    ![value.width, value.height].every(
      (n) => Number.isFinite(n) && n >= 1 && n <= textEditorPolicy.maxDimension,
    )
  )
    throw new MutationError('invalid-operation');
  if (
    value.clip &&
    (value.clip.length !== 4 ||
      !value.clip.every(Number.isFinite) ||
      value.clip[0] > value.clip[2] ||
      value.clip[1] > value.clip[3])
  )
    throw new MutationError('invalid-operation');
  if (
    !value.id ||
    value.id.length > 100 ||
    value.matrix.length !== 6 ||
    !value.matrix.every((n) => Number.isFinite(n) && Math.abs(n) <= 1e8) ||
    Math.abs(
      value.matrix[0] * value.matrix[3] - value.matrix[1] * value.matrix[2],
    ) < 1e-12
  )
    throw new MutationError('invalid-operation');
}
export function textVisibleMatrix(
  object: Pick<AddedText, 'matrix'>,
  edit: PageGeometryEdit,
): PageMatrix {
  return multiplyMatrices(
    pdfToVisible(edit.geometry),
    multiplyMatrices(edit.transform, object.matrix),
  );
}
export function textPlacement(
  edit: PageGeometryEdit,
  x: number,
  y: number,
): PageMatrix {
  return multiplyMatrices(
    invertMatrix(multiplyMatrices(pdfToVisible(edit.geometry), edit.transform)),
    [1, 0, 0, 1, x, y],
  );
}

export function textClipPolygon(
  object: Pick<AddedText, 'matrix' | 'clip'>,
): readonly (readonly [number, number])[] | undefined {
  if (!object.clip) return undefined;
  const [x0, y0, x1, y1] = object.clip,
    inverse = invertMatrix(object.matrix);
  return [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ].map((p) => transformPoint(inverse, [p[0]!, p[1]!]));
}

/** Recheck aggregate budgets after page duplication and at the Worker trust boundary. */
export function validateTextPlan(
  pages: readonly { readonly addedText?: readonly AddedText[] }[],
): void {
  let objects = 0,
    characters = 0;
  for (const page of pages) {
    const values = page.addedText ?? [];
    if (
      values.length > textEditorPolicy.maxPageObjects ||
      new Set(values.map((v) => v.id)).size !== values.length
    )
      throw new MutationError('invalid-operation');
    for (const value of values) {
      validateAddedText(value);
      objects++;
      characters += value.text.length;
    }
  }
  if (
    objects > textEditorPolicy.maxObjects ||
    characters > textEditorPolicy.maxDocumentCharacters
  )
    throw new MutationError('memory-pressure');
}
