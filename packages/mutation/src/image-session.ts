import {
  MutationError,
  type ImageConversionEngine,
  type ImagePreview,
  type ImageAsset,
  type MutationErrorCode,
} from '@pdf/pdf-core';
import type { JobContext } from '@pdf/core';
import type { ImageWorkerInput } from './image-worker';
/** One disposable worker per job; cancellation terminates even a blocked decoder. Files are immutable Blob handles. */
function run<T>(message: ImageWorkerInput, context: JobContext): Promise<T> {
  if (context.signal.aborted)
    return Promise.reject(new MutationError('cancelled'));
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./image-worker.ts', import.meta.url), {
      type: 'module',
    });
    const stop = () => {
      clearTimeout(timer);
      context.signal.removeEventListener('abort', cancel);
      worker.terminate();
    };
    const cancel = () => {
      stop();
      reject(new MutationError('cancelled'));
    };
    const timer = setTimeout(() => {
      stop();
      reject(new MutationError('memory-pressure'));
    }, 120_000);
    context.signal.addEventListener('abort', cancel, { once: true });
    worker.onerror = (event) => {
      event.preventDefault();
      stop();
      reject(new MutationError('unsupported-feature'));
    };
    worker.onmessageerror = () => {
      stop();
      reject(new MutationError('invalid-output'));
    };
    worker.onmessage = ({
      data,
    }: MessageEvent<{
      kind: string;
      code: MutationErrorCode;
      completed: number;
      total: number;
      preview: ImagePreview;
      bytes: Uint8Array<ArrayBuffer>;
      asset: ImageAsset;
    }>) => {
      if (data.kind === 'progress') {
        context.onProgress?.(data);
        return;
      }
      stop();
      if (data.kind === 'error') reject(new MutationError(data.code));
      else
        resolve(
          (data.kind === 'asset'
            ? data.asset
            : data.kind === 'preview'
              ? data.preview
              : data.bytes) as T,
        );
    };
    try {
      worker.postMessage(message);
    } catch {
      stop();
      reject(new MutationError('export-failed'));
    }
  });
}
export const imageConversionEngine: ImageConversionEngine = {
  inspect: (file, context) =>
    run(
      {
        kind: 'inspect',
        file,
        maxBytes: Math.min(
          128 * 1024 * 1024,
          Math.floor(context.budget.maxMemoryBytes / 3),
        ),
        maxPixels: Math.min(
          32_000_000,
          Math.floor(context.budget.maxMemoryBytes / 16),
        ),
      },
      context,
    ),
  createPdf: (files, options, context) =>
    run(
      {
        kind: 'pdf',
        files,
        options,
        maxBytes: Math.min(
          128 * 1024 * 1024,
          Math.floor(context.budget.maxMemoryBytes / 3),
        ),
        maxPixels: Math.min(
          32_000_000,
          Math.floor(context.budget.maxMemoryBytes / 16),
        ),
      },
      context,
    ),
};

export function importGraphicImage(
  file: File,
  context: JobContext,
): Promise<ImageAsset> {
  return run(
    {
      kind: 'asset',
      file,
      maxBytes: Math.min(20 * 1024 * 1024, context.budget.maxMemoryBytes / 4),
      maxPixels: Math.min(
        32_000_000,
        Math.floor(context.budget.maxMemoryBytes / 16),
      ),
    },
    context,
  );
}
