import type { TextStyle } from '@pdf/pdf-core';
export function fontFile(style: TextStyle): string {
  return style.font === 'noto-sans'
    ? `NotoSansCJKjp-${style.bold ? 'Bold' : 'Regular'}.ttf`
    : `LiberationSerif-${style.bold ? (style.italic ? 'BoldItalic' : 'Bold') : style.italic ? 'Italic' : 'Regular'}.ttf`;
}
export const oblique = (style: TextStyle): number =>
  style.font === 'noto-sans' && style.italic ? Math.tan(Math.PI / 15) : 0;
