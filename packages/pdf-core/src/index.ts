import type { JobContext } from '@pdf/core';

/** Opaque local ID: never a URL, telemetry field or serializable document body. */
export type DocumentId = string & { readonly __documentId: unique symbol };
export interface LocalDocumentSource {
  readonly sizeBytes: number;
  /** Bounded range read; adapters reject out-of-range/over-budget requests. No readAll API. */
  readRange(
    offset: number,
    length: number,
    context: JobContext,
  ): Promise<Uint8Array>;
  close(): Promise<void>;
}
/** Save As target. commit is atomic where supported; abort removes only owned temp output. */
export interface LocalOutputSink {
  write(chunk: Uint8Array, context: JobContext): Promise<void>;
  commit(context: JobContext): Promise<void>;
  abort(): Promise<void>;
}
export interface PdfDocument {
  readonly id: DocumentId;
  readonly pageCount: number;
  close(): Promise<void>;
}
export type PdfCapability =
  'render' | 'page-management' | 'edit' | 'convert' | 'ocr' | 'compress';
export interface PdfEngine {
  readonly id: string;
  readonly capabilities: ReadonlySet<PdfCapability>;
  open(source: LocalDocumentSource, context: JobContext): Promise<PdfDocument>;
}
export interface RenderRequest {
  readonly pageIndex: number;
  readonly width: number;
  readonly height: number;
}
/** Explicit ownership: release the render surface on eviction from the viewport cache. */
export interface RenderedPage {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8ClampedArray;
  dispose(): void;
}
export interface PdfRenderer {
  render(
    pdf: PdfDocument,
    request: RenderRequest,
    context: JobContext,
  ): Promise<RenderedPage>;
}
/** Initial command boundary; later DEVs extend this union with tested, versioned commands. */
export type PdfEdit =
  | {
      readonly kind: 'rotate';
      readonly pageIndices: readonly number[];
      readonly degrees: 90 | 180 | 270;
    }
  | { readonly kind: 'reorder'; readonly pageIndices: readonly number[] };
export interface PdfEditor {
  apply(
    pdf: PdfDocument,
    edits: readonly PdfEdit[],
    output: LocalOutputSink,
    context: JobContext,
  ): Promise<void>;
}
export type ConversionFormat =
  'jpg' | 'png' | 'webp' | 'text' | 'docx' | 'xlsx' | 'pptx';
export interface PdfConverter {
  readonly formats: ReadonlySet<ConversionFormat>;
  convert(
    pdf: PdfDocument,
    format: ConversionFormat,
    output: LocalOutputSink,
    context: JobContext,
  ): Promise<void>;
}
export interface OcrEngine {
  /** Installed local models only. Missing assets yield unsupported; never cloud fallback. */
  readonly installedLanguages: readonly string[];
  recognize(
    pdf: PdfDocument,
    languages: readonly string[],
    output: LocalOutputSink,
    context: JobContext,
  ): Promise<void>;
}

export * from './viewer';
export * from './mutation';
export * from './navigation';
export * from './decoration';
export * from './digital-signature';
export * from './visual-signature';
export * from './composition';
export * from './compatibility';

export * from './output-names';

export * from './geometry';
export * from './annotation';

export * from './images';

export * from './image-color';

export * from './text';

export * from './text-editor';

export * from './graphic-editor';
export * from './forms';
export * from './compression';
export * from './document-security';
export * from './redaction';
export * from './ocr';
export * from './ocr-layout';
