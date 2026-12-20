import type { AddedGraphic } from './graphic-editor';
import type { AnnotationChange, PdfAnnotation } from './annotation';
import type { AddedText } from './text-editor';
import type { PageGeometryEdit, PdfPageGeometry } from './geometry';
import type { CompatibilityWarning } from './composition';
import type { CapabilityReason, CompatibilitySummary } from './compatibility';
import type { JobContext } from '@pdf/core';
import type { PdfDocumentSource } from './viewer';
import type { NavigationEdits, PdfNavigation } from './navigation';
import type { Decoration, DecorationPlan } from './decoration';
import type { DigitalSignatureReport } from './digital-signature';
import type { FormPlan, PdfForms } from './forms';
import type { OcrTextLayerPage } from './ocr';

/** Stable logical instance, separate from the original zero-based source page. */
export interface SourceLogicalPage {
  readonly kind: 'source';
  readonly id: string;
  readonly sourceIndex: number;
  /** Pages cloned by one command share a new, independent form field group. */
  readonly formReplica?: number;
  /** The editor projects this page's form widgets explicitly in its form plan. */
  readonly ownFormWidgets?: true;
  readonly rotation: number;
  readonly addedText?: readonly AddedText[];
  readonly graphics?: readonly AddedGraphic[];
  readonly annotations?: readonly AnnotationChange[];
  readonly objectOrder?: readonly string[];
  readonly edit?: PageGeometryEdit;
}
export interface GeneratedBlankPage {
  readonly kind: 'generatedBlank';
  readonly id: string;
  readonly rotation: number;
  readonly addedText?: readonly AddedText[];
  readonly graphics?: readonly AddedGraphic[];
  readonly annotations?: readonly AnnotationChange[];
  readonly objectOrder?: readonly string[];
  readonly edit: PageGeometryEdit;
}
export type LogicalPage = SourceLogicalPage | GeneratedBlankPage;
export type MutationErrorCode =
  | 'invalid-pdf'
  | 'unsupported-feature'
  | 'encrypted'
  | 'memory-pressure'
  | 'export-failed'
  | 'write-failed'
  | 'partial-output'
  | 'cancelled'
  | 'permission-denied'
  | 'storage-full'
  | 'invalid-output'
  | 'last-page'
  | 'invalid-operation';
export class MutationError extends Error {
  constructor(readonly code: MutationErrorCode) {
    super(code);
    this.name = 'MutationError';
  }
}
export function mutationErrorCode(error: unknown): MutationErrorCode {
  return error instanceof MutationError ? error.code : 'export-failed';
}
export interface MutationInspection {
  readonly pageCount: number;
  readonly geometries?: readonly PdfPageGeometry[];
  readonly compatibility?: CompatibilitySummary;
  readonly annotations?: readonly (readonly PdfAnnotation[])[];
  readonly annotationOnly?: CapabilityReason;
  readonly navigation?: PdfNavigation;
  readonly decorations?: readonly Decoration[];
  readonly foreignWatermarks?: number;
  readonly signatures?: DigitalSignatureReport;
  readonly editRestriction?: CapabilityReason;
  readonly forms?: PdfForms;
}
/** Adapter may reject unsupported structures before any editing; no password API. */
export interface PdfMutationEngine {
  exportOcr?(
    source: PdfDocumentSource,
    layers: readonly OcrTextLayerPage[],
    context: JobContext,
    progress: (fraction: number) => void,
  ): Promise<Uint8Array<ArrayBuffer>>;
  readonly warnings?: readonly CompatibilityWarning[];
  inspect(
    source: PdfDocumentSource,
    context: JobContext,
  ): Promise<MutationInspection>;
  export(
    source: PdfDocumentSource,
    pages: readonly LogicalPage[],
    context: JobContext,
    progress: (fraction: number) => void,
    navigation?: NavigationEdits,
    decorations?: DecorationPlan,
    forms?: FormPlan,
  ): Promise<Uint8Array<ArrayBuffer>>;
}
/** Platform owns destination choice, write/commit, cancellation and output release. */
export interface PdfSaveTarget {
  save(
    bytes: Uint8Array<ArrayBuffer>,
    name: string,
    title: string,
    context: JobContext,
  ): Promise<void>;
}
export const mutationPolicy = Object.freeze({
  maxSourceBytes: 64 * 1024 * 1024,
  maxOutputBytes: 128 * 1024 * 1024,
  maxPages: 20_000,
  maxHistory: 50,
  maxHistoryReferences: 200_000,
  chunkBytes: 256 * 1024,
  timeoutMs: 120_000,
});
