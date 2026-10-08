import { describe, expect, it } from 'vitest';
import {
  CompositionPlan,
  compositionFilename,
  everyNPages,
  parseSplitRanges,
  splitOutputs,
} from './composition-plan';
import { compositionPolicy } from '@pdf/pdf-core';

describe('source-aware composition plans', () => {
  it('keeps duplicate inputs independent and interleaves pages across sources without losing identity', () => {
    const plan = new CompositionPlan();
    const a = plan.add('same.pdf', 10, 3),
      b = plan.add('same.pdf', 10, 2);
    const initial = plan.getSnapshot();
    expect(new Set(initial.pages.map((p) => p.id)).size).toBe(5);
    plan.reorderPages([initial.pages[4]!.id, initial.pages[1]!.id], 0);
    expect(
      plan.getSnapshot().pages.map((p) => [p.sourceId, p.sourceIndex]),
    ).toEqual([
      [a, 1],
      [b, 1],
      [a, 0],
      [a, 2],
      [b, 0],
    ]);
    expect(initial.pages.map((p) => p.sourceIndex)).toEqual([0, 1, 2, 0, 1]);
    plan.reorderSource(b, 0);
    expect(plan.getSnapshot().pages.map((p) => p.sourceId)).toEqual([
      b,
      b,
      a,
      a,
      a,
    ]);
    plan.removeSource(a);
    expect(plan.merge('result.pdf').pages.map((p) => p.sourceIndex)).toEqual([
      1, 0,
    ]);
    expect(plan.merge('result.pdf').name).toBe('result-merged.pdf');
    plan.removePages([plan.getSnapshot().pages[0]!.id]);
    expect(() => plan.removePages([plan.getSnapshot().pages[0]!.id])).toThrow(
      'last-page',
    );
    plan.clear();
    expect(plan.getSnapshot().sources).toHaveLength(0);
    expect(plan.add('new.pdf', 1, 1)).not.toBe(a);
  });
  it('enforces aggregate resource bounds transactionally', () => {
    const plan = new CompositionPlan();
    plan.add('a.pdf', compositionPolicy.maxAggregateSourceBytes, 1);
    const before = plan.getSnapshot();
    expect(() => plan.add('b.pdf', 1, 1)).toThrow('memory-pressure');
    expect(plan.getSnapshot()).toBe(before);
    expect(() => plan.add('x', NaN, 1)).toThrow('invalid-operation');
    expect(() => plan.reorderPages(['unknown'], 0)).toThrow(
      'invalid-operation',
    );
    expect(() => plan.reorderSource('unknown', 0)).toThrow('invalid-operation');
    expect(() => plan.removePages(['unknown'])).toThrow('invalid-operation');
  });
  it('can serialize the logical plan without bytes, local paths or passwords', () => {
    const plan = new CompositionPlan();
    plan.add('a.pdf', 10, 2);
    expect(JSON.parse(JSON.stringify(plan.getSnapshot()))).toEqual(
      plan.getSnapshot(),
    );
  });
});

describe('strict split planning', () => {
  it('supports ranges, every page, every N, disjoint extraction and deliberate overlap between outputs', () => {
    expect(parseSplitRanges('1-3, 7, 10-15', 15)).toEqual([
      [0, 1, 2],
      [6],
      [9, 10, 11, 12, 13, 14],
    ]);
    expect(parseSplitRanges('1-3\n3-4; 2+5', 5)).toEqual([
      [0, 1, 2],
      [2, 3],
      [1, 4],
    ]);
    expect(everyNPages(5, 2)).toEqual([[0, 1], [2, 3], [4]]);
    expect(everyNPages(3, 1)).toEqual([[0], [1], [2]]);
    expect(parseSplitRanges('10-20', 20)[0]).toHaveLength(11);
  });
  it.each([
    '',
    '1--3',
    '0',
    '9999',
    '5-3',
    '1,',
    ',1',
    '01',
    '1.5',
    '-1',
    '1e2',
    '1 2',
    '1+1',
    '1-3+2',
  ])('rejects invalid range without correction: %s', (input) => {
    expect(() => parseSplitRanges(input, 100)).toThrow();
  });
  it('bounds outputs/page references and rejects invalid presets', () => {
    expect(() => everyNPages(3000, 1)).toThrow('too-many');
    expect(everyNPages(1000, 1)).toHaveLength(1000);
    expect(() => everyNPages(100, 0)).toThrow('bounds');
    expect(() => parseSplitRanges('1-20000,1-20000', 20000)).toThrow(
      'too-many',
    );
    expect(() => parseSplitRanges('1'.repeat(20001), 10)).toThrow('too-many');
  });
  it('derives unique Unicode-safe output names and exact page mapping', () => {
    const plan = new CompositionPlan();
    plan.add('報告서-😀.pdf', 10, 5);
    const outputs = splitOutputs('報告서-😀.pdf', plan.getSnapshot().pages, [
      [0, 2],
      [2, 4],
    ]);
    expect(outputs.map((o) => o.name)).toEqual([
      '報告서-😀-001.pdf',
      '報告서-😀-002.pdf',
    ]);
    expect(outputs.map((o) => o.pages.map((p) => p.sourceIndex))).toEqual([
      [0, 2],
      [2, 4],
    ]);
    expect(compositionFilename('CON.pdf', 'merged')).toBe(
      'document-merged.pdf',
    );
    expect(compositionFilename('e\u0301.pdf', 'merged')).toBe('é-merged.pdf');
    expect(compositionFilename('../a:?.pdf', 'merged')).not.toMatch(/[/:?]/);
    expect(
      new TextEncoder().encode(
        compositionFilename('😀'.repeat(200) + '.pdf', '001'),
      ).length,
    ).toBeLessThan(200);
    expect(() => splitOutputs('a', plan.getSnapshot().pages, [[0, 0]])).toThrow(
      'duplicate',
    );
    expect(() => splitOutputs('a', plan.getSnapshot().pages, [[9]])).toThrow(
      'bounds',
    );
  });
});
