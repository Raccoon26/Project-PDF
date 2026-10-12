import type {
  LogicalPage,
  PdfPageGeometry,
  MutationErrorCode,
  CapabilityReason,
  CompatibilitySummary,
  CompatibilityWarning,
} from '@pdf/pdf-core';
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
  | {
      kind: 'inspection';
      geometries?: readonly PdfPageGeometry[];
      pageCount: number;
      fingerprint: string;
      compatibility?: CompatibilitySummary;
    }
  | {
      kind: 'result';
      bytes: Uint8Array<ArrayBuffer>;
      warnings?: readonly CompatibilityWarning[];
    }
  | { kind: 'error'; code: MutationErrorCode; reason?: CapabilityReason };
