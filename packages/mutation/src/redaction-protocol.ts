import type {
  RedactionErrorCode,
  RedactionInspection,
  RedactionOutput,
  RedactionPlan,
  RedactionSearch,
  RedactionSearchResult,
} from '@pdf/pdf-core';

export type RedactionOperation =
  | { kind: 'inspect' }
  | { kind: 'search'; query: RedactionSearch }
  | { kind: 'apply'; plan: RedactionPlan };

export interface RedactionRequest {
  readonly operation: RedactionOperation;
  readonly source: Uint8Array<ArrayBuffer>;
  readonly memoryBytes: number;
}

export type RedactionResponse =
  | { kind: 'progress'; completed: number; total: number }
  | { kind: 'error'; code: RedactionErrorCode }
  | { kind: 'inspect'; result: RedactionInspection }
  | { kind: 'search'; result: RedactionSearchResult }
  | { kind: 'apply'; result: RedactionOutput };
