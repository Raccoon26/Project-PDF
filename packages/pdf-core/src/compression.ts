import type { JobContext } from '@pdf/core';
import { MutationError, mutationPolicy } from './mutation';
import type { PdfDocumentSource } from './viewer';

export const compressionPresets = {
  lossless: { dpi: 300, quality: 90 },
  high: { dpi: 300, quality: 88 },
  balanced: { dpi: 180, quality: 76 },
  maximum: { dpi: 120, quality: 59 },
} as const;
export type CompressionPreset = keyof typeof compressionPresets | 'custom';
export type CompressionPhase =
  'analysis' | 'images' | 'structure' | 'output' | 'validation';
export interface CompressionOptions {
  readonly preset: CompressionPreset;
  readonly dpi: number;
  readonly quality: number;
  readonly color: 'original' | 'gray';
  readonly jpeg: boolean;
  readonly lossless: boolean;
  readonly targetBytes?: number | undefined;
  readonly minimumQuality: number;
}
export const defaultCompressionOptions: CompressionOptions = {
  preset: 'lossless',
  ...compressionPresets.lossless,
  color: 'original',
  jpeg: true,
  lossless: true,
  minimumQuality: 50,
};
export const compressionPolicy = Object.freeze({
  maxInputBytes: mutationPolicy.maxSourceBytes,
  maxBatchBytes: 192 * 1024 * 1024,
  maxFiles: 12,
  maxObjects: 100_000,
  maxDecodedStreamBytes: 16 * 1024 * 1024,
  maxDecodedBytes: 192 * 1024 * 1024,
  maxImagePixels: 16_000_000,
  maxImageDimension: 8192,
  maxCandidates: 3,
  candidateBudgetMs: 30_000,
});
export function validateCompressionOptions(
  value: CompressionOptions,
): CompressionOptions {
  const inRange = (n: number, low: number, high: number) =>
    Number.isSafeInteger(n) && n >= low && n <= high;
  if (
    (!Object.hasOwn(compressionPresets, value.preset) &&
      value.preset !== 'custom') ||
    !inRange(value.dpi, 72, 600) ||
    !inRange(value.quality, 25, 100) ||
    !inRange(value.minimumQuality, 25, 100) ||
    !['original', 'gray'].includes(value.color) ||
    typeof value.lossless !== 'boolean' ||
    typeof value.jpeg !== 'boolean' ||
    (value.targetBytes !== undefined &&
      (!inRange(value.targetBytes, 1024, compressionPolicy.maxInputBytes) ||
        value.minimumQuality >
          (value.preset === 'custom'
            ? value.quality
            : compressionPresets[value.preset].quality)))
  )
    throw new MutationError('invalid-operation');
  return value.preset === 'custom'
    ? value
    : {
        ...value,
        ...compressionPresets[value.preset],
        color: 'original',
        jpeg: true,
        lossless: true,
      };
}
export interface CompressionAnalysis {
  readonly inputBytes: number;
  readonly pages: number;
  readonly images: number;
  readonly imageBytes: number;
  readonly fonts: number;
  readonly editableImages: number;
  readonly compressedStreams: number;
  readonly rawStreams: number;
  readonly potentialDuplicates: number;
  readonly annotations: boolean;
  readonly forms: boolean;
  readonly signed: boolean;
}
export interface CompressionResult {
  /** Omitted when the original is the smallest verified output. */
  readonly bytes?: Uint8Array<ArrayBuffer>;
  readonly inputBytes: number;
  readonly outputBytes: number;
  readonly elapsedMs: number;
  readonly images: number;
  readonly duplicates: number;
  readonly streams: number;
  readonly skippedImages: number;
  readonly exclusions: {
    readonly placement: number;
    readonly format: number;
    readonly unchanged: number;
    readonly budget: number;
  };
  readonly appliedDpi: number;
  readonly appliedQuality: number;
  readonly targetMet?: boolean;
}
export interface CompressionProgress {
  readonly phase: CompressionPhase;
  readonly fraction?: number;
}
export interface CompressionSession {
  readonly analysis: CompressionAnalysis;
  run(
    options: CompressionOptions,
    context: JobContext,
    progress: (value: CompressionProgress) => void,
  ): Promise<CompressionResult>;
  close(): void;
}
export interface PdfCompressionEngine {
  open(
    source: PdfDocumentSource,
    context: JobContext,
  ): Promise<CompressionSession>;
}
