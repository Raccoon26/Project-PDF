import { mutationErrorCode, type TextBox } from '@pdf/pdf-core';
import { TextFonts, layoutText } from './text-layout';
import { localFont } from './text-font-assets';
const fonts = new TextFonts(localFont);
onmessage = async ({ data }: MessageEvent<TextBox>) => {
  try {
    const font = await fonts.get(data.style);
    postMessage({ layout: layoutText(font.font, data) });
  } catch (error) {
    postMessage({ error: mutationErrorCode(error) });
  }
};
