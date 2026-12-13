import type { JobContext } from '@pdf/core';
import {
  CompatibilityError,
  MutationError,
  compressionPolicy,
  mutationPolicy,
  validateCompressionOptions,
  type CompressionResult,
  type CompressionSession,
  type PdfCompressionEngine,
  type PdfDocumentSource,
} from '@pdf/pdf-core';
import type {
  CompressionInput,
  CompressionOutput,
} from './compression-protocol';

export class WorkerCompressionEngine implements PdfCompressionEngine {
  open(
    source: PdfDocumentSource,
    context: JobContext,
  ): Promise<CompressionSession> {
    if (context.signal.aborted)
      return Promise.reject(new MutationError('cancelled'));
    if (
      !Number.isSafeInteger(source.sizeBytes) ||
      source.sizeBytes < 1 ||
      source.sizeBytes >
        Math.min(
          compressionPolicy.maxInputBytes,
          Math.floor(context.budget.maxMemoryBytes / 3),
        )
    )
      return Promise.reject(new MutationError('memory-pressure'));
    return new Promise((resolve, reject) => {
      const worker = new Worker(
        new URL('./compression-worker.ts', import.meta.url),
        { type: 'module' },
      );
      let offset = 0;
      let reading = false;
      let closed = false;
      let ready = false;
      let task:
        | {
            result(value: CompressionResult): void;
            fail(error: unknown): void;
            progress: Parameters<CompressionSession['run']>[2];
          }
        | undefined;
      let releaseTimer = () => {};
      const send = (value: CompressionInput, transfer: Transferable[] = []) =>
        worker.postMessage(value, transfer);
      const close = (error: unknown = new MutationError('cancelled')) => {
        if (closed) return;
        closed = true;
        releaseTimer();
        worker.onmessage = worker.onerror = worker.onmessageerror = null;
        worker.terminate();
        if (!ready) reject(error);
        task?.fail(error);
        task = undefined;
      };
      const listen = (active: JobContext) => {
        const aborted = () => close(new MutationError('cancelled'));
        const timer = setTimeout(
          () => close(new MutationError('memory-pressure')),
          mutationPolicy.timeoutMs,
        );
        active.signal.addEventListener('abort', aborted, { once: true });
        releaseTimer = () => {
          clearTimeout(timer);
          active.signal.removeEventListener('abort', aborted);
        };
      };
      listen(context);
      worker.onerror = (event) => {
        event.preventDefault();
        close(new MutationError('export-failed'));
      };
      worker.onmessageerror = () => close(new MutationError('invalid-output'));
      worker.onmessage = (event: MessageEvent<CompressionOutput>) => {
        try {
          const value = event.data;
          if (value.kind === 'error') {
            close(
              value.reason
                ? new CompatibilityError(value.reason)
                : new MutationError(value.code),
            );
          } else if (value.kind === 'read') {
            if (
              ready ||
              reading ||
              value.offset !== offset ||
              value.length < 1 ||
              value.length !==
                Math.min(source.sizeBytes - offset, mutationPolicy.chunkBytes)
            )
              throw new MutationError('invalid-output');
            reading = true;
            void source
              .readRange(offset, value.length, context)
              .then((chunk) => {
                if (closed) return;
                if (chunk.length !== value.length)
                  throw new MutationError('invalid-pdf');
                const buffer =
                  chunk.buffer instanceof ArrayBuffer &&
                  !chunk.byteOffset &&
                  chunk.byteLength === chunk.buffer.byteLength
                    ? (chunk as Uint8Array<ArrayBuffer>)
                    : new Uint8Array(chunk);
                offset += value.length;
                reading = false;
                send({ kind: 'chunk', offset: value.offset, chunk: buffer }, [
                  buffer.buffer,
                ]);
              })
              .catch(close);
          } else if (value.kind === 'ready') {
            if (
              ready ||
              reading ||
              offset !== source.sizeBytes ||
              value.analysis.inputBytes !== source.sizeBytes
            )
              throw new MutationError('invalid-output');
            releaseTimer();
            ready = true;
            resolve({
              analysis: value.analysis,
              close,
              run(options, job, progress) {
                if (closed || task || job.signal.aborted)
                  return Promise.reject(
                    new MutationError(
                      job.signal.aborted ? 'cancelled' : 'invalid-operation',
                    ),
                  );
                return new Promise((result, fail) => {
                  validateCompressionOptions(options);
                  task = { result, fail, progress };
                  listen(job);
                  send({ kind: 'run', options });
                });
              },
            });
          } else if (value.kind === 'progress' && task)
            task.progress(value.progress);
          else if (value.kind === 'done' && task) {
            const result = value.result;
            if (
              result.inputBytes !== source.sizeBytes ||
              result.outputBytes < 1 ||
              result.outputBytes > source.sizeBytes ||
              (result.bytes?.length ?? source.sizeBytes) !== result.outputBytes
            )
              throw new MutationError('invalid-output');
            releaseTimer();
            const pending = task;
            task = undefined;
            pending.result(result);
          } else throw new MutationError('invalid-output');
        } catch (error) {
          close(error);
        }
      };
      send({
        kind: 'open',
        size: source.sizeBytes,
        memoryBytes: context.budget.maxMemoryBytes,
      });
    });
  }
}
