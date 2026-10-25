import { expect, it } from 'vitest';
import type { SearchResult, SearchState } from '@pdf/viewer';
import { textSearchSnapshot } from './text-search-snapshot';

it('keeps mounted highlights stable on other-page progress but invalidates selection, content and generation', () => {
  const match = (page: number): SearchResult => ({
    page,
    start: { item: 0, offset: 0 },
    end: { item: 0, offset: 3 },
  });
  const first = match(0),
    later = match(9);
  let state: SearchState = {
    query: 'hit',
    phase: 'searching',
    results: [first],
    current: 0,
    scanned: 1,
    total: 1000,
    revision: 1,
  };
  const read = textSearchSnapshot(() => state, 0);
  const initial = read();
  state = { ...state, results: [first, later], scanned: 10 };
  expect(read()).toBe(initial);
  state = { ...state, phase: 'complete', scanned: 1000 };
  expect(read()).toBe(initial);
  state = { ...state, current: 1 };
  const unselected = read();
  expect(unselected).not.toBe(initial);
  expect(unselected.active).toBeUndefined();
  const replaced = match(0);
  state = { ...state, results: [replaced, later] };
  expect(read().results).toEqual([replaced]);
  expect(read()).not.toBe(unselected);
  const beforeClear = read();
  state = { ...state, revision: 2, results: [], current: -1 };
  expect(read()).not.toBe(beforeClear);
  expect(read().results).toEqual([]);
});
