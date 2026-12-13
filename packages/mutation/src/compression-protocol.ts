import type {
  CapabilityReason,
  CompressionAnalysis,
  CompressionOptions,
  CompressionProgress,
  CompressionResult,
  MutationErrorCode,
} from '@pdf/pdf-core';

export type CompressionInput =
  | {
      readonly kind: 'open';
      readonly size: number;
      readonly memoryBytes: number;
    }
  | {
      readonly kind: 'chunk';
      readonly offset: number;
      readonly chunk: Uint8Array<ArrayBuffer>;
    }
  | { readonly kind: 'run'; readonly options: CompressionOptions };
export type CompressionOutput =
  | { readonly kind: 'read'; readonly offset: number; readonly length: number }
  | { readonly kind: 'ready'; readonly analysis: CompressionAnalysis }
  | { readonly kind: 'progress'; readonly progress: CompressionProgress }
  | { readonly kind: 'done'; readonly result: CompressionResult }
  | {
      readonly kind: 'error';
      readonly code: MutationErrorCode;
      readonly reason?: CapabilityReason;
    };
