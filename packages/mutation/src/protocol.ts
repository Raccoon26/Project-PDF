import type { LogicalPage, MutationErrorCode } from '@pdf/pdf-core';
export type WorkerInput =
  | {
      kind: 'start';
      size: number;
      fingerprint?: string;
      pages?: readonly LogicalPage[];
    }
  | { kind: 'chunk'; offset: number; bytes: Uint8Array<ArrayBuffer> };
export type WorkerOutput =
  | { kind: 'read'; offset: number; length: number }
  | { kind: 'progress'; value: number }
  | { kind: 'inspection'; pageCount: number; fingerprint: string }
  | { kind: 'result'; bytes: Uint8Array<ArrayBuffer> }
  | { kind: 'error'; code: MutationErrorCode };
