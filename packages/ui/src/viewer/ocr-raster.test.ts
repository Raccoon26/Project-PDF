import { expect, test } from 'vitest';
import {
  defaultOcrAdjustments,
  pdfToVisible,
  transformBox,
  visibleSize,
  type PdfPageGeometry,
  type PageMatrix,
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

test('restores an oblique crop to PDF points and omits a detection entirely on padding', () => {
  const pixels = new Blob();
  const pdfToPixels: PageMatrix = [0, 2, 2, 0, -50, -20];
  const sourceToPrepared: PageMatrix = [1, 0.1, -0.1, 1, -8, -10];
  const line = { box: [12, 20, 42, 32], text: '¥500', confidence: 61 } as const;
  const padding = {
    box: [190, 190, 200, 200],
    text: 'noise',
    confidence: 8,
  } as const;
  const result = placeOcrResult(
    {
      text: '¥500',
      rawText: '¥500\n',
      words: [line],
      lines: [line, padding],
      sentences: [],
      confidence: 61,
    },
    { pixels, width: 100, height: 100, pdfToPixels, rotation: 90 },
    { kind: 'source', id: 'rotated', sourceIndex: 0, rotation: 90 },
    'jpn',
    {
      pixels,
      width: 200,
      height: 200,
      sourceToPrepared,
      adjustments: defaultOcrAdjustments,
      deskewDegrees: 5.7,
    },
  );
  expect(result.lines).toHaveLength(1);
  const polygon = result.lines[0]?.polygon;
  expect(polygon).toHaveLength(4);
  expect(polygon?.[0]?.[0]).toBeCloseTo(23.861386, 5);
  expect(polygon?.[0]?.[1]).toBeCloseTo(36.386139, 5);
  expect(result.rawText).toBe('¥500\n');
});
