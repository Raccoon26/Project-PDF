import type { JobContext } from '@pdf/core';
import type { PageGeometryEdit } from './geometry';

export interface PdfTextRequest {
  readonly pageIndex: number;
  readonly rotation: number;
  readonly edit?: PageGeometryEdit;
}
export interface PdfTextItem {
  readonly text: string;
  readonly eol: boolean;
}
/** UTF-16 offsets into original (never search-normalized) text items. */
export interface TextPosition {
  readonly item: number;
  readonly offset: number;
}
export interface TextMatch {
  readonly start: TextPosition;
  readonly end: TextPosition;
}
export interface PdfTextSurface {
  readonly promise: Promise<void>;
  readonly spans: readonly HTMLElement[];
  update(scale: number): void;
  dispose(): void;
}
/** Adapter-owned local text; no engine types cross into shared UI/controller. */
export interface PdfTextPage {
  readonly items: readonly PdfTextItem[];
  readonly bytes: number;
  mount(
    container: HTMLElement,
    scale: number,
    context: JobContext,
  ): PdfTextSurface;
}
export const textPolicy = Object.freeze({
  maxItems: 20_000,
  maxCharacters: 500_000,
  cacheBytes: 4 * 1024 * 1024,
  maxResults: 10_000,
  maxQuery: 512,
});
