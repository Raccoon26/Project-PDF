import type { PageBox, PageMatrix, PagePoint } from './geometry';
import type { OcrLayoutRegion } from './ocr-layout';

/** Ordered model combinations are explicit and independent of the interface language. */
export const ocrHorizontalLanguages = [
  'eng',
  'jpn',
  'kor',
  'jpn+eng',
  'kor+eng',
  'jpn+kor+eng',
] as const;
export type OcrHorizontalLanguage = (typeof ocrHorizontalLanguages)[number];
export type OcrLanguage = OcrHorizontalLanguage | 'jpn_vert';
export const ocrPolicy = Object.freeze({
  maxPages: 100,
  maxPixels: 5_000_000,
  maxSide: 4096,
  analysisSide: 336,
  maxImageBytes: 24 * 1024 * 1024,
  maxRegionsPerPage: 4_000,
  maxTextPerPage: 48_000,
  maxBatchRegions: 60_000,
  maxBatchCharacters: 800_000,
  lowConfidence: 75,
});

export type OcrPreprocessMode = 'auto' | 'original' | 'custom';
export type OcrQuarterTurn = 0 | 90 | 180 | 270;
export interface OcrAdjustments {
  readonly grayscale: boolean;
  readonly brightness: number;
  readonly contrast: number;
  readonly denoise: boolean;
  readonly sharpen: boolean;
  readonly flatten: boolean;
  readonly binary: boolean;
  readonly invert: boolean;
  readonly deskew: boolean;
  readonly trim: boolean;
  readonly upscale: boolean;
  readonly turn: OcrQuarterTurn;
}
export const defaultOcrAdjustments: OcrAdjustments = Object.freeze({
  grayscale: false,
  brightness: 0,
  contrast: 0,
  denoise: false,
  sharpen: false,
  flatten: false,
  binary: false,
  invert: false,
  deskew: false,
  trim: false,
  upscale: false,
  turn: 0,
});
export interface OcrPreparation {
  readonly mode: OcrPreprocessMode;
  readonly writing: 'horizontal' | 'vertical';
  /** Rectangle in normalized coordinates of the original upright preview. */
  readonly region?: PageBox;
  readonly adjustments?: OcrAdjustments;
}
interface OcrRasterData {
  readonly pixels: Blob;
  readonly width: number;
  readonly height: number;
}
export interface OcrRasterSample {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}
export interface OcrRasterInput extends OcrRasterData {
  /** Small sample taken while the original page canvas is still available. */
  readonly sample?: OcrRasterSample;
}
export interface OcrPreparedRaster extends OcrRasterData {
  readonly sourceToPrepared: PageMatrix;
  readonly adjustments: OcrAdjustments;
  /** Applied fine correction, clockwise degrees. */
  readonly deskewDegrees: number;
}

export interface OcrRegion {
  readonly text: string;
  /** Pixel coordinates in the engine output, PDF user space after projection. */
  readonly box: PageBox;
  /** Exact outline if deskew made the original box non-axis-aligned. */
  readonly polygon?: readonly PagePoint[];
  /** Four corners in OCR reading coordinates, top-left first, in PDF user space. */
  readonly quad?: readonly PagePoint[];
  readonly lineIndex?: number;
  /** Explicit model for reviewed mixed-direction layout runs. */
  readonly language?: OcrLanguage;
  readonly layoutGroup?: number;
  /** Engine score from 0 to 100 without probability calibration. */
  readonly confidence: number;
}

export interface OcrTextLayerPage {
  readonly index: number;
  readonly language: OcrLanguage;
  readonly lines: readonly OcrRegion[];
  readonly words?: readonly OcrRegion[];
  readonly region?: true;
  /** Reviewed region order; line geometry and language remain explicit. */
  readonly structured?: true;
}

export function ocrNeedsNumberReview(region: OcrRegion): boolean {
  return (
    region.confidence < ocrPolicy.lowConfidence &&
    /[\p{N}\p{Sc}]/u.test(region.text)
  );
}
export interface OcrRecognition {
  readonly text: string;
  /** Verbatim engine text, including whitespace and character forms. */
  readonly rawText: string;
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
  readonly polygons?: readonly (readonly PagePoint[])[];
}
export type OcrErrorCode =
  | 'engine'
  | 'image'
  | 'page'
  | 'limit'
  | 'cancelled'
  | 'preprocess'
  | 'existing-text';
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
  analyzeLayout?(
    raster: OcrRasterInput,
    language: OcrLanguage,
    signal: AbortSignal,
  ): Promise<readonly OcrLayoutRegion[]>;
  preprocess(
    raster: OcrRasterInput,
    preparation: OcrPreparation,
    signal: AbortSignal,
  ): Promise<OcrPreparedRaster>;
  recognize(
    raster: Blob,
    language: OcrLanguage,
    signal: AbortSignal,
    progress: OcrProgress,
    scope?: 'region',
  ): Promise<OcrRecognition>;
  dispose(): void;
}
