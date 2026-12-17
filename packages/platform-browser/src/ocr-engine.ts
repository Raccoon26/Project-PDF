import {
  OcrError,
  ocrPolicy,
  type OcrRecognitionEngine,
  type OcrLanguage,
  type OcrProgress,
} from '@pdf/pdf-core';
import { readTesseractResult } from './ocr-result';

interface WorkerResponse {
  readonly jobId: string;
  readonly status: 'progress' | 'resolve' | 'reject';
  readonly data: unknown;
}
type Action = 'load' | 'loadLanguage' | 'initialize' | 'recognize';
const assetDirectory = '/pdf-assets/ocr/tesseract-7.0.0-multilingual-4.1.0/';
const phaseTimeoutMs = 90_000;
// PSM 5 segments upright vertical columns. PSM 6 avoids losing widely
// separated lines in the horizontal Korean and bilingual office samples.
const pageSegmentation: Record<OcrLanguage, '3' | '5' | '6'> = {
  eng: '3',
  jpn: '3',
  kor: '6',
  'jpn+eng': '6',
  'kor+eng': '6',
  'jpn+kor+eng': '3',
  jpn_vert: '5',
};

/**
 * The pinned Worker protocol lets us own the Worker before initialization.
 * Cancelling can terminate WASM compilation, model loading or recognition.
 */
export class BrowserOcrEngine implements OcrRecognitionEngine {
  private worker: Worker | undefined;
  private language: OcrLanguage | undefined;
  private sequence = 0;
  private busy = false;
  private interrupt: (() => void) | undefined;

  private send<T>(
    action: Action,
    payload: object,
    signal: AbortSignal,
    onProgress: (fraction: number) => void,
    transfers: Transferable[] = [],
  ): Promise<T> {
    const worker = this.worker;
    if (signal.aborted) return Promise.reject(new OcrError('cancelled'));
    if (!worker) return Promise.reject(new OcrError('engine'));
    const jobId = String(++this.sequence);
    return new Promise<T>((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timer);
        signal.removeEventListener('abort', abort);
        worker.removeEventListener('message', receive);
        worker.removeEventListener('error', fail);
        worker.removeEventListener('messageerror', fail);
        this.interrupt = undefined;
      };
      const stop = (error: OcrError) => {
        cleanup();
        this.dispose();
        reject(error);
      };
      const fail = () => stop(new OcrError('engine'));
      const abort = () => stop(new OcrError('cancelled'));
      const receive = ({ data }: MessageEvent<WorkerResponse>) => {
        if (data.jobId !== jobId) return;
        if (data.status === 'progress') {
          const { progress } = data.data as { progress?: number };
          if (typeof progress === 'number' && Number.isFinite(progress))
            onProgress(Math.min(1, Math.max(0, progress)));
        } else if (data.status === 'resolve') {
          cleanup();
          resolve(data.data as T);
        } else fail();
      };
      const timer = setTimeout(fail, phaseTimeoutMs);
      this.interrupt = abort;
      signal.addEventListener('abort', abort, { once: true });
      worker.addEventListener('message', receive);
      worker.addEventListener('error', fail);
      worker.addEventListener('messageerror', fail);
      try {
        worker.postMessage(
          { workerId: 'ocr', jobId, action, payload },
          transfers,
        );
      } catch {
        fail();
      }
    });
  }

  private async prepare(
    language: OcrLanguage,
    signal: AbortSignal,
    progress: OcrProgress,
  ) {
    if (this.worker && this.language === language) return;
    this.dispose();
    const langs = language.split('+');
    const assets = new URL(assetDirectory, location.href);
    this.worker = new Worker(new URL('worker.min.js', assets), {
      name: 'pdfneko-ocr',
    });
    const initialize = (fraction: number) => progress('initializing', fraction);
    initialize(0);
    await this.send(
      'load',
      {
        options: {
          corePath: new URL('tesseract-core-lstm.js', assets).href,
          lstmOnly: true,
        },
      },
      signal,
      (fraction) => initialize(fraction / 3),
    );
    await this.send(
      'loadLanguage',
      {
        langs,
        options: {
          langPath: assets.href,
          cacheMethod: 'none',
          gzip: false,
          lstmOnly: true,
        },
      },
      signal,
      (fraction) => initialize((1 + fraction) / 3),
    );
    await this.send(
      'initialize',
      { langs, oem: 1, config: {} },
      signal,
      (fraction) => initialize((2 + fraction) / 3),
    );
    this.language = language;
  }

  async recognize(
    raster: Blob,
    language: OcrLanguage,
    signal: AbortSignal,
    progress: OcrProgress,
  ) {
    if (this.busy || raster.size > ocrPolicy.maxImageBytes)
      throw new OcrError('limit');
    if (signal.aborted) throw new OcrError('cancelled');
    this.busy = true;
    try {
      await this.prepare(language, signal, progress);
      const bytes = await raster.arrayBuffer();
      progress('recognizing', 0);
      const output = await this.send<Parameters<typeof readTesseractResult>[0]>(
        'recognize',
        {
          image: new Uint8Array(bytes),
          options: {
            tessedit_pageseg_mode: pageSegmentation[language],
            user_defined_dpi: '180',
          },
          output: { text: true, tsv: true },
        },
        signal,
        (fraction) => progress('recognizing', fraction),
        [bytes],
      );
      return readTesseractResult(output, language);
    } catch (error) {
      this.dispose();
      throw signal.aborted
        ? new OcrError('cancelled')
        : error instanceof OcrError
          ? error
          : new OcrError('engine');
    } finally {
      this.busy = false;
    }
  }

  dispose() {
    const interrupt = this.interrupt;
    this.interrupt = undefined;
    this.worker?.terminate();
    this.worker = undefined;
    this.language = undefined;
    interrupt?.();
  }
}
