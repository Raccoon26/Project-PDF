import { describe, expect, it } from 'vitest';
import { assertBudget, assertJobActive, LocalProcessingError } from './index';
const budget = { maxMemoryBytes: 1024, maxConcurrency: 2, maxQueuedJobs: 4 };
describe('local job policy', () => {
  it.each([0, -1, NaN, Infinity, 1.5, Number.MAX_SAFE_INTEGER + 1])(
    'rejects unsafe budget %s',
    (value) => {
      for (const key of Object.keys(budget))
        expect(() => assertBudget({ ...budget, [key]: value })).toThrow(
          LocalProcessingError,
        );
    },
  );
  it('accepts finite bounded work without network state', () => {
    expect(() =>
      assertJobActive({ budget, signal: new AbortController().signal }),
    ).not.toThrow();
  });
  it('rejects cancelled work before scheduling', () => {
    const controller = new AbortController();
    controller.abort();
    expect(() =>
      assertJobActive({ budget, signal: controller.signal }),
    ).toThrow('cancelled');
  });
});
