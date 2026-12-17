/// <reference lib="webworker" />
import {
  OcrError,
  type OcrErrorCode,
  type OcrPreparedRaster,
} from '@pdf/pdf-core';
import {
  prepareOcrRaster,
  type OcrPreparationRequest,
} from './ocr-preparation';

export type OcrPreparationReply =
  | { readonly raster: OcrPreparedRaster | null }
  | { readonly error: OcrErrorCode };

onmessage = async ({ data }: MessageEvent<OcrPreparationRequest>) => {
  let reply: OcrPreparationReply;
  try {
    reply = { raster: await prepareOcrRaster(data) };
  } catch (error) {
    reply = { error: error instanceof OcrError ? error.code : 'preprocess' };
  }
  postMessage(reply);
};
