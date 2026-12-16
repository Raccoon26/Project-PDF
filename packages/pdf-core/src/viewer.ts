import type { PdfTextPage, PdfTextRequest } from './text';
import type { PageGeometryEdit, PageMatrix } from './geometry';
import type { JobContext } from '@pdf/core';
import type { LocalDocumentSource, PdfDocument, PdfEngine } from './index';

export type PdfErrorCode =
  | 'invalid-pdf'
  | 'corrupted-pdf'
  | 'password-required'
  | 'incorrect-password'
  | 'unsupported-encryption'
  | 'unsupported-feature'
  | 'file-read'
  | 'render-failed'
  | 'resource-limit'
  | 'cancelled'
  | 'internal';
export class PdfError extends Error {
  constructor(readonly code: PdfErrorCode) {
    super(code);
    this.name = 'PdfError';
  }
}
export interface PdfDocumentSource extends LocalDocumentSource {
  /** Display locally only; must never be logged or passed to optional network modules. */
  readonly name: string;
}
export interface PdfPageMetrics {
  /** Rotated crop-box dimensions at scale 1 in CSS pixels (PDF units). */
  readonly width: number;
  readonly height: number;
  readonly rotation: number;
}
export interface PdfCanvasRequest {
  /** Additional clockwise rotation of a logical page instance. */
  readonly rotation?: number;
  readonly edit?: PageGeometryEdit;
  readonly pageIndex: number;
  /** Explicit image export; reject oversize rather than silently downsample. */
  readonly exactSize?: { readonly width: number; readonly height: number };
  /** The exact logical PDF coordinate to output pixel transform after rendering. */
  readonly onRasterTransform?: (matrix: PageMatrix) => void;
  readonly transparent?: boolean;
  /** Source appearances replaced by this logical page's live annotation edits. */
  readonly suppressedAnnotationIds?: readonly string[];
  readonly suppressedDecorationIds?: readonly string[];
  readonly canvas: HTMLCanvasElement;
  readonly scale: number;
  readonly pixelRatio: number;
  readonly maxPixels: number;
}
export interface PdfRenderTask {
  readonly promise: Promise<void>;
  cancel(): void;
}
export interface PdfViewerDocument extends PdfDocument {
  textPage?(request: PdfTextRequest, context: JobContext): Promise<PdfTextPage>;
  pageMetrics(pageIndex: number, context: JobContext): Promise<PdfPageMetrics>;
  renderPage(request: PdfCanvasRequest, context: JobContext): PdfRenderTask;
}
export interface PdfLoadEvents {
  readonly onPassword?: (
    reason: 'password-required' | 'incorrect-password',
  ) => void;
  readonly onProgress?: (loaded: number, total: number) => void;
}
export interface PdfLoadTask {
  readonly promise: Promise<PdfViewerDocument>;
  submitPassword(password: string): void;
  destroy(): Promise<void>;
}
/** Additive surface API avoids legacy RenderedPage readback/copies. Legacy contracts remain intact. */
export interface PdfViewerEngine extends PdfEngine {
  createLoad(
    source: PdfDocumentSource,
    context: JobContext,
    events: PdfLoadEvents,
  ): PdfLoadTask;
}
export function pdfErrorCode(
  error: unknown,
  fallback: PdfErrorCode = 'internal',
): PdfErrorCode {
  return error instanceof PdfError ? error.code : fallback;
}
export function throwIfCancelled(signal: AbortSignal): void {
  if (signal.aborted) throw new PdfError('cancelled');
}
