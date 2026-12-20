import { expect, it } from 'vitest';
import type { OcrRecognition, OcrRegion, PageBox } from '@pdf/pdf-core';
import {
  assembleLayout,
  completeLayout,
  correctLayoutLine,
  inferBorderlessTable,
  layoutTable,
  type LayoutBlock,
} from './ocr-layout';

function recognition(text: string, boxes: readonly PageBox[]): OcrRecognition {
  const lines: OcrRegion[] = text.split('\n').map((value, index) => ({
    text: value,
    box: boxes[index]!,
    confidence: 92,
    lineIndex: index,
  }));
  return {
    text,
    rawText: text,
    lines,
    words: lines,
    sentences: [],
    confidence: 92,
  };
}
const raster = { pixels: new Blob(), width: 1000, height: 1000, rotation: 0 };

it('preserves original recognition while applying explicit text and order review', () => {
  const first: LayoutBlock = {
    id: 'a',
    area: [0, 0, 0.45, 1],
    language: 'eng',
    kind: 'paragraph',
    review: true,
    recognition: recognition('Raw 125.5O', [[20, 30, 300, 50]]),
  };
  const second: LayoutBlock = {
    id: 'b',
    area: [0.55, 0, 1, 1],
    language: 'jpn_vert',
    kind: 'text',
    review: true,
    recognition: recognition('日本語', [[700, 30, 725, 150]]),
  };
  const corrected = {
    ...first,
    reviewed: correctLayoutLine(first.recognition!, 0, 'Raw 125.50'),
  };
  const result = assembleLayout(raster, undefined, 'jpn+eng', [
    second,
    corrected,
  ]);
  expect(result.text).toBe('日本語\nRaw 125.50');
  expect(result.rawText).toBe('日本語\nRaw 125.5O');
  expect(result.lines.map((line) => [line.language, line.layoutGroup])).toEqual(
    [
      ['jpn_vert', 0],
      ['eng', 1],
    ],
  );
  expect(result.words).toHaveLength(1);
  expect(completeLayout([second, corrected])).toBe(true);
  expect(completeLayout([second, { ...corrected, area: [0, 0, 0.8, 1] }])).toBe(
    false,
  );
});

it('preserves complete numeric columns in a simple borderless table', () => {
  const left: LayoutBlock = {
    id: 'a',
    area: [0.1, 0.1, 0.35, 0.6],
    kind: 'text',
    language: 'eng',
    review: true,
    recognition: recognition('Item\nPaper\nPens', [
      [100, 100, 200, 130],
      [100, 300, 220, 330],
      [100, 500, 180, 530],
    ]),
  };
  const right: LayoutBlock = {
    id: 'b',
    area: [0.6, 0.1, 0.9, 0.6],
    kind: 'text',
    language: 'eng',
    review: true,
    recognition: recognition('Price\n$10.00\n$2.50', [
      [600, 100, 700, 130],
      [600, 300, 720, 330],
      [600, 500, 690, 530],
    ]),
  };
  const table = inferBorderlessTable([left, right], raster);
  expect(table).toHaveLength(1);
  expect(table[0]!.grid?.ruled).toBe(false);
  expect(layoutTable(table[0]!)).toEqual([
    ['Item', 'Price'],
    ['Paper', '$10.00'],
    ['Pens', '$2.50'],
  ]);
  expect(completeLayout(table)).toBe(true);
  expect(assembleLayout(raster, undefined, 'eng', table).text).toBe(
    'Item\nPrice\nPaper\n$10.00\nPens\n$2.50',
  );
});
