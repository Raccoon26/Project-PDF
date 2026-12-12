import type { JobContext } from '@pdf/core';
import type { SourceLogicalPage, MutationInspection } from './mutation';
import type { PdfDocumentSource } from './viewer';

export interface CompositionPage extends SourceLogicalPage {
  readonly sourceId: string;
}
export interface CompositionSource {
  readonly id: string;
  readonly source: PdfDocumentSource;
}
export interface OutputPlan {
  readonly name: string;
  readonly pages: readonly CompositionPage[];
}
export interface CompositionProgress {
  readonly stage: 'reading' | 'composing' | 'validating' | 'saving';
  readonly completedPages: number;
  readonly totalPages: number;
  readonly completedOutputs: number;
  readonly totalOutputs: number;
}
export type CompatibilityWarning =
  | 'removed-destination'
  | 'merge-metadata'
  | 'form-field-renamed'
  | 'form-selection-omitted';
/** Sink acknowledges one output before the engine produces the next (bounded backpressure). */
export interface PdfOutputBatch {
  write(
    name: string,
    bytes: Uint8Array<ArrayBuffer>,
    context: JobContext,
  ): Promise<void>;
  commit(context: JobContext): Promise<void>;
  abort(): Promise<void>;
}
export interface PdfBatchSaveTarget {
  begin(
    names: readonly string[],
    title: string,
    archiveName: string,
    context: JobContext,
  ): Promise<PdfOutputBatch>;
}
export interface PdfCompositionEngine {
  inspect(
    source: PdfDocumentSource,
    context: JobContext,
  ): Promise<MutationInspection>;
  compose(
    sources: readonly CompositionSource[],
    outputs: readonly OutputPlan[],
    context: JobContext,
    consume: (
      output: OutputPlan,
      bytes: Uint8Array<ArrayBuffer>,
    ) => Promise<void>,
    progress: (value: CompositionProgress) => void,
  ): Promise<readonly CompatibilityWarning[]>;
}
/** Compressed input and aggregate output, NOT a promise about parser heap size. */
export const compositionPolicy = Object.freeze({
  maxSources: 100,
  maxAggregateSourceBytes: 64 * 1024 * 1024,
  maxAggregateOutputBytes: 128 * 1024 * 1024,
  maxPages: 20_000,
  maxOutputs: 2_000,
  warnOutputs: 100,
  maxRangeCharacters: 20_000,
});
