import { describe, expect, it } from 'vitest';
import { readTesseractResult } from './ocr-result';

describe('OCR result conversion', () => {
  it('keeps the engine line and word order, coordinates and individual confidence', () => {
    const result = readTesseractResult({
      confidence: 90,
      text: 'First word\nSecond\n',
      tsv: [
        'level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext',
        '4\t1\t1\t1\t1\t0\t10\t22\t50\t9\t-1\t',
        '5\t1\t1\t1\t1\t1\t10\t22\t15\t9\t94.5\tFirst',
        '5\t1\t1\t1\t1\t2\t40\t22\t20\t9\t65.5\tword',
        '4\t1\t1\t1\t2\t0\t12\t48\t30\t10\t-1\t',
        '5\t1\t1\t1\t2\t1\t12\t48\t30\t10\t87\tSecond',
      ].join('\n'),
    });
    expect(result.text).toBe('First word\nSecond');
    expect(result.lines[0]).toEqual({
      text: 'First word',
      box: [10, 22, 60, 31],
      confidence: 80,
      lineIndex: 1,
    });
    expect(
      result.words.map(({ text, confidence }) => [text, confidence]),
    ).toEqual([
      ['First', 94.5],
      ['word', 65.5],
      ['Second', 87],
    ]);
  });

  it('keeps separate boxes when a sentence wraps and shares a line with another sentence', () => {
    const result = readTesseractResult({
      confidence: 90,
      text: 'First\nsentence. Next.',
      tsv: [
        '4\t1\t1\t1\t1\t0\t10\t22\t16\t9\t-1\t',
        '5\t1\t1\t1\t1\t1\t10\t22\t16\t9\t90\tFirst',
        '4\t1\t1\t1\t2\t0\t10\t40\t64\t9\t-1\t',
        '5\t1\t1\t1\t2\t1\t10\t40\t30\t9\t80\tsentence.',
        '5\t1\t1\t1\t2\t2\t54\t40\t20\t9\t100\tNext.',
      ].join('\n'),
    });
    expect(result.sentences).toEqual([
      {
        text: 'First sentence.',
        confidence: 85,
        boxes: [
          [10, 22, 26, 31],
          [10, 40, 40, 49],
        ],
      },
      { text: 'Next.', confidence: 100, boxes: [[54, 40, 74, 49]] },
    ]);
  });

  it('rejects excessive output and ignores malformed bounding boxes', () => {
    expect(() =>
      readTesseractResult({
        tsv: 'x'.repeat(800_001),
        text: '',
        confidence: 0,
      }),
    ).toThrow('limit');
    expect(
      readTesseractResult({
        tsv: '5\t1\t1\t1\t1\t1\tInfinity\t22\t15\t9\t94.5\tFirst',
        text: 'First',
        confidence: -1,
      }),
    ).toMatchObject({ confidence: 0, words: [], lines: [] });
  });

  it('keeps verbatim text and right-to-left vertical column geometry', () => {
    const rawText = '雪 が 降る 。\n風 が 吹く 。\n';
    const result = readTesseractResult(
      {
        confidence: 92,
        text: rawText,
        tsv: [
          '4\t1\t1\t1\t1\t0\t136\t9\t16\t85\t-1\t',
          '5\t1\t1\t1\t1\t1\t136\t9\t16\t14\t90\t雪',
          '5\t1\t1\t1\t1\t2\t137\t25\t15\t14\t90\tが',
          '5\t1\t1\t1\t1\t3\t136\t42\t16\t52\t90\t降る。',
          '4\t1\t1\t1\t2\t0\t100\t11\t16\t84\t-1\t',
          '5\t1\t1\t1\t2\t1\t100\t11\t16\t84\t90\t風が吹く。',
        ].join('\n'),
      },
      'jpn_vert',
    );
    expect(result.rawText).toBe(rawText);
    expect(result.text).toBe(rawText.trim());
    expect(result.lines.map(({ text, box }) => [text, box[0]])).toEqual([
      ['雪が降る。', 136],
      ['風が吹く。', 100],
    ]);
    expect(result.sentences.map(({ text }) => text)).toEqual([
      '雪が降る。',
      '風が吹く。',
    ]);
  });
});
