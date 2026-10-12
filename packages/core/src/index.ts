/** Local job contracts. This package must never depend on network or UI adapters. */
export interface ResourceBudget {
  readonly maxMemoryBytes: number;
  readonly maxConcurrency: number;
  readonly maxQueuedJobs: number;
}
export interface JobProgress {
  readonly completed: number;
  readonly total?: number;
}
export interface JobContext {
  readonly signal: AbortSignal;
  readonly budget: ResourceBudget;
  readonly onProgress?: (progress: JobProgress) => void;
}
export type LocalErrorCode =
  | 'cancelled'
  | 'unsupported'
  | 'malformed-document'
  | 'resource-limit'
  | 'password-required'
  | 'io';
export class LocalProcessingError extends Error {
  constructor(readonly code: LocalErrorCode) {
    super(code);
    this.name = 'LocalProcessingError';
  }
}
export function assertBudget(budget: ResourceBudget): void {
  for (const value of [
    budget.maxMemoryBytes,
    budget.maxConcurrency,
    budget.maxQueuedJobs,
  ]) {
    if (!Number.isSafeInteger(value) || value < 1)
      throw new LocalProcessingError('resource-limit');
  }
}
/** Check before allocating or scheduling, and periodically inside worker/native loops. */
export function assertJobActive(context: JobContext): void {
  if (context.signal.aborted) throw new LocalProcessingError('cancelled');
  assertBudget(context.budget);
}

export * from './performance';
