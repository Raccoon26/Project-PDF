import type { PageBox } from './geometry';

/** An installed model, independent of the interface language. */
export const ocrLanguages = ['eng'] as const;
export type OcrLanguage = (typeof ocrLanguages)[number];
export const ocrPolicy = Object.freeze({
  maxPages: 100,
  maxPixels: 5_000_000,
  maxImageBytes: 24 * 1024 * 1024,
  maxRegionsPerPage: 4_000,
  maxTextPerPage: 48_000,
  maxBatchRegions: 60_000,
  maxBatchCharacters: 800_000,
  lowConfidence: 75,
});

export interface OcrRegion {
  readonly text: string;
  /** Pixel coordinates in the engine output, PDF user space after projection. */
  readonly box: PageBox;
  /** Engine score from 0 to 100 without probability calibration. */
  readonly confidence: number;
}
export interface OcrRecognition {
  readonly text: string;
  readonly confidence: number;
  /** In engine reading order. */
  readonly words: readonly OcrRegion[];
  readonly lines: readonly OcrRegion[];
  readonly sentences: readonly OcrSentence[];
}
export interface OcrSentence {
  readonly text: string;
  readonly confidence: number;
  /** One box per line fragment, kept in reading order. */
  readonly boxes: readonly PageBox[];
}
export type OcrErrorCode = 'engine' | 'image' | 'page' | 'limit' | 'cancelled';
export class OcrError extends Error {
  constructor(readonly code: OcrErrorCode) {
    super(code);
    this.name = 'OcrError';
  }
}
export type OcrProgress = (
  stage: 'initializing' | 'recognizing',
  fraction: number,
) => void;
export interface OcrRecognitionEngine {
  recognize(
    raster: Blob,
    language: OcrLanguage,
    signal: AbortSignal,
    progress: OcrProgress,
  ): Promise<OcrRecognition>;
  dispose(): void;
}
