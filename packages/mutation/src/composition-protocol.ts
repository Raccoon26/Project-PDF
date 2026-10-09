import type {
  CapabilityReason,
  CompatibilitySummary,
  CompatibilityWarning,
  CompositionProgress,
  MutationErrorCode,
  OutputPlan,
} from '@pdf/pdf-core';
export interface InputDescriptor {
  readonly id: string;
  readonly name: string;
  readonly size: number;
  readonly fingerprint?: string;
}
export type CompositionInput =
  | {
      kind: 'start';
      sources: readonly InputDescriptor[];
      outputs?: readonly OutputPlan[];
    }
  | {
      kind: 'chunk';
      sourceIndex: number;
      offset: number;
      bytes: Uint8Array<ArrayBuffer>;
    }
  | { kind: 'ack'; outputIndex: number };
export type CompositionOutput =
  | { kind: 'read'; sourceIndex: number; offset: number; length: number }
  | {
      kind: 'inspection';
      pageCount: number;
      fingerprint: string;
      compatibility: CompatibilitySummary;
    }
  | { kind: 'progress'; value: CompositionProgress }
  | { kind: 'output'; outputIndex: number; bytes: Uint8Array<ArrayBuffer> }
  | { kind: 'done'; warnings: readonly CompatibilityWarning[] }
  | { kind: 'error'; code: MutationErrorCode; reason?: CapabilityReason };
