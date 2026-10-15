import fontkit, { type Font, type Path } from '@pdf-lib/fontkit';
import {
  MutationError,
  textEditorPolicy,
  validateTextBox,
  type TextBox,
  type TextStyle,
  type TextLayout,
  type TextLine,
} from '@pdf/pdf-core';

export const shaping = { kern: false, liga: false, clig: false };
import { fontFile, oblique } from './text-font-meta';
export { fontFile, oblique } from './text-font-meta';
export type FontProvider = (file: string) => Promise<Uint8Array>;
export interface LocalFont {
  readonly font: Font;
  readonly bytes: Uint8Array;
}
export class TextFonts {
  private cache = new Map<string, Promise<LocalFont>>();
  constructor(private readonly provide: FontProvider) {}
  get(style: TextStyle): Promise<LocalFont> {
    const file = fontFile(style);
    let value = this.cache.get(file);
    if (!value) {
      value = this.provide(file).then((bytes) => {
        if (bytes.length > 24 * 1024 * 1024)
          throw new MutationError('memory-pressure');
        return { bytes, font: fontkit.create(bytes) };
      });
      this.cache.set(file, value);
      while (this.cache.size > 2)
        this.cache.delete(this.cache.keys().next().value!);
      void value.catch(() => {
        if (this.cache.get(file) === value) this.cache.delete(file);
      });
    }
    return value;
  }
  clear(): void {
    this.cache.clear();
  }
}
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
export function shape(font: Font, text: string) {
  const run = font.layout(text, shaping);
  if (run.glyphs.some((g) => g.id === 0))
    throw new MutationError('unsupported-feature');
  return run;
}
export function layoutText(
  font: Font,
  box: TextBox,
  outline = true,
): TextLayout {
  validateTextBox(box);
  const scale = box.style.size / font.unitsPerEm;
  const lineAdvance = box.style.size * box.style.lineHeight;
  const ascent = font.ascent * scale;
  const descent = -font.descent * scale;
  const lines: TextLine[] = [];
  let path = '';
  // Measure complete grapheme clusters, never split UTF-16 pairs or combining marks.
  for (const paragraph of box.text.replace(/\r\n?/g, '\n').split('\n')) {
    let text = '',
      width = 0;
    const push = () => {
      const x =
        box.style.align === 'center'
          ? (box.width - width) / 2
          : box.style.align === 'right'
            ? box.width - width
            : 0;
      lines.push({
        text,
        x,
        baseline: ascent + lines.length * lineAdvance,
        width,
      });
      text = '';
      width = 0;
    };
    for (const item of graphemes.segment(paragraph)) {
      const run = shape(font, item.segment);
      const advance =
        run.positions.reduce((sum, p) => sum + p.xAdvance, 0) * scale;
      if (advance > box.width + 1e-6)
        throw new MutationError('invalid-operation');
      if (text && width + advance > box.width) push();
      text += item.segment;
      width += advance;
    }
    push();
  }
  const height = Math.max(
    ascent + descent,
    (lines.length - 1) * lineAdvance + ascent + descent,
  );
  if (height > textEditorPolicy.maxDimension)
    throw new MutationError('memory-pressure');
  if (outline)
    for (const line of lines) {
      for (const glyph of positionedGlyphs(font, box.style, line)) {
        const transformed = glyph.path as Path & {
          transform(
            a: number,
            b: number,
            c: number,
            d: number,
            e: number,
            f: number,
          ): Path;
        };
        path += transformed
          .transform(
            scale,
            0,
            oblique(box.style) * scale,
            -scale,
            glyph.x,
            glyph.y,
          )
          .toSVG();
        if (path.length * 2 > textEditorPolicy.maxPreviewBytes)
          throw new MutationError('memory-pressure');
      }
    }
  return { lines, height, path, ascent, descent };
}
export function* positionedGlyphs(
  font: Font,
  style: TextStyle,
  line: TextLine,
) {
  const scale = style.size / font.unitsPerEm;
  let x = line.x;
  for (const item of graphemes.segment(line.text)) {
    const run = shape(font, item.segment);
    for (let i = 0; i < run.glyphs.length; i++) {
      const glyph = run.glyphs[i]!,
        position = run.positions[i]!;
      yield {
        segment: item.segment,
        index: i,
        count: run.glyphs.length,
        path: glyph.path,
        x: x + position.xOffset * scale,
        y: line.baseline - position.yOffset * scale,
      };
      x += position.xAdvance * scale;
    }
  }
}
