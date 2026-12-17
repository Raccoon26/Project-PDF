import { expect, test } from 'vitest';
import {
  pdfToVisible,
  transformBox,
  visibleSize,
  type PdfPageGeometry,
} from '@pdf/pdf-core';
import { parseOcrRange, placeOcrResult } from './ocr-raster';

test.each([0, 90, 180, 270])(
  'projects OCR regions into nonzero PDF user space at rotation %i',
  (rotation) => {
    const cropBox = [6, 41, 206, 141] as const;
    const geometry: PdfPageGeometry = {
      mediaBox: [-15, 11, 231, 191],
      cropBox,
      rotation,
      userUnit: 2,
      artBox: cropBox,
      bleedBox: cropBox,
      trimBox: cropBox,
      explicitBoxes: [],
    };
    const pdfToPixels = pdfToVisible(geometry);
    const [width, height] = visibleSize(geometry);
    const pdfBox = [23, 49, 47, 70] as const;
    const word = {
      box: transformBox(pdfToPixels, pdfBox),
      text: 'Test',
      confidence: 91,
    };
    const result = placeOcrResult(
      {
        text: 'Test',
        rawText: 'Test\n',
        words: [word],
        lines: [word],
        sentences: [{ text: 'Test', confidence: 91, boxes: [word.box] }],
        confidence: 91,
      },
      { pixels: new Blob(), pdfToPixels, width, height, rotation },
      { kind: 'source', id: 'page-1', sourceIndex: 3, rotation: 0 },
    );
    expect(result.words[0]?.box).toEqual(pdfBox);
    expect(result.sentences[0]?.boxes).toEqual([pdfBox]);
    expect(result).toMatchObject({
      pageId: 'page-1',
      rotation,
      language: 'eng',
    });
  },
);

test('checks inclusive OCR ranges and the maximum batch size', () => {
  expect(parseOcrRange('11', '110', 1000)).toEqual({ first: 11, last: 110 });
  expect(parseOcrRange('１１', '１１０', 1000)).toEqual({
    first: 11,
    last: 110,
  });
  for (const [first, last] of [
    ['1', '101'],
    ['0', '8'],
    ['3', '2'],
    ['1', '1001'],
    ['1e1', '24'],
  ]) {
    expect(parseOcrRange(first!, last!, 1000)).toBeUndefined();
  }
});
