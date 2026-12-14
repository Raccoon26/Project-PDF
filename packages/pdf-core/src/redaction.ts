import type { JobContext } from '@pdf/core';
import type { PageBox, PdfPageGeometry } from './geometry';
import type { PdfDocumentSource } from './viewer';

export const redactionPolicy = Object.freeze({
  maxInputBytes: 24 * 1024 * 1024,
  maxOutputBytes: 40 * 1024 * 1024,
  maxMarks: 1000,
  maxPages: 1000,
  maxSearchResults: 1000,
  maxQuery: 256,
  maxPageCharacters: 40_000,
  maxSearchCharacters: 3_000_000,
  timeoutMs: 120_000,
});

export interface RedactionMark {
  readonly page: number;
  /** Original page user-space coordinates in lower-left / upper-right order. */
  readonly box: PageBox;
}

export const sanitizationOptions = [
  'metadata',
  'comments',
  'formValues',
  'attachments',
  'thumbnails',
  'actions',
] as const;
export type SanitizationOption = (typeof sanitizationOptions)[number];
export type RedactionCategory =
  SanitizationOption | 'layers' | 'tags' | 'revisions';
export interface RedactionInspection {
  readonly pages: readonly PdfPageGeometry[];
  readonly categories: readonly RedactionCategory[];
  readonly protection?: 'protected' | 'encrypted' | 'unsupported';
}

export type RedactionPattern =
  'literal' | 'email' | 'phone' | 'postal' | 'date';
export interface RedactionSearch {
  readonly pattern: RedactionPattern;
  readonly query: string;
  readonly caseSensitive: boolean;
  readonly first: number;
  readonly last: number;
}
export interface RedactionMatch {
  readonly marks: readonly RedactionMark[];
  readonly text: string;
}
export interface RedactionSearchResult {
  readonly matches: readonly RedactionMatch[];
  readonly pagesWithText: number;
  readonly limited: boolean;
}

export interface RedactionPlan {
  readonly marks: readonly RedactionMark[];
  readonly sanitize: readonly SanitizationOption[];
  /** Search literals selected for whole-output verification. */
  readonly verify: readonly string[];
  readonly color: string;
  readonly allowIntersectingAnnotations: boolean;
}

export interface RedactionOutput {
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly report: {
    readonly markedPages: number;
    readonly textRegionsChecked: number;
    readonly removedAnnotations: number;
    readonly checkedImages: number;
    readonly checkedTerms: number;
    readonly sanitized: readonly SanitizationOption[];
    readonly unmarkedImageReusePossible: boolean;
  };
}

export type RedactionErrorCode =
  | 'invalid-pdf'
  | 'protected'
  | 'encrypted'
  | 'unsupported'
  | 'invalid-plan'
  | 'residue'
  | 'resource-limit'
  | 'cancelled'
  | 'engine-unavailable';
export class RedactionError extends Error {
  constructor(readonly code: RedactionErrorCode) {
    super(code);
    this.name = 'RedactionError';
  }
}

export interface RedactionEngine {
  inspect(
    source: PdfDocumentSource,
    context: JobContext,
  ): Promise<RedactionInspection>;
  search(
    source: PdfDocumentSource,
    query: RedactionSearch,
    context: JobContext,
  ): Promise<RedactionSearchResult>;
  apply(
    source: PdfDocumentSource,
    plan: RedactionPlan,
    context: JobContext,
  ): Promise<RedactionOutput>;
}
