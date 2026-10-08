import type { ResourceBudget, JobContext } from '@pdf/core';
export const testBudget: ResourceBudget = {
  maxMemoryBytes: 8 * 1024 * 1024,
  maxConcurrency: 2,
  maxQueuedJobs: 4,
};
export function testJobContext(
  signal = new AbortController().signal,
): JobContext {
  return { signal, budget: testBudget };
}
