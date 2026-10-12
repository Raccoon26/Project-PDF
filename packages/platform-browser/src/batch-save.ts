import {
  outputExtension,
  MutationError,
  mutationPolicy,
  validateOutputNames,
  type PdfBatchSaveTarget,
  type PdfOutputBatch,
} from '@pdf/pdf-core';
import type { JobContext } from '@pdf/core';
import { browserSaveTarget, downloadBlob } from './save';
import type { ZipInput, ZipOutput } from './zip-worker';
export const browserBatchSaveTarget: PdfBatchSaveTarget = {
  async begin(names, _title, archiveName, context) {
    outputExtension(names);
    validateOutputNames([archiveName], 'zip');
    if (context.signal.aborted) throw new MutationError('cancelled');
    if (names.length === 1) {
      let output: Uint8Array<ArrayBuffer> | undefined;
      return {
        async write(name, bytes, ctx) {
          if (ctx.signal.aborted) throw new MutationError('cancelled');
          if (
            output ||
            name !== names[0] ||
            !bytes.length ||
            bytes.length > mutationPolicy.maxOutputBytes
          )
            throw new MutationError('invalid-output');
          output = bytes;
        },
        async commit(ctx) {
          if (!output) throw new MutationError('invalid-output');
          try {
            await browserSaveTarget.save(output, names[0]!, '', ctx);
          } finally {
            output = undefined;
          }
        },
        async abort() {
          output = undefined;
        },
      };
    }
    const batch = new ZipBatch(archiveName, context);
    try {
      await batch.start(names);
      return batch;
    } catch (error) {
      await batch.abort();
      throw error;
    }
  },
};
class ZipBatch implements PdfOutputBatch {
  private readonly worker = new Worker(
    new URL('./zip-worker.ts', import.meta.url),
    { type: 'module' },
  );
  private stopped = false;
  private pending:
    | {
        resolve: (message: ZipOutput) => void;
        reject: (error: unknown) => void;
      }
    | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly cancelled = () => this.stop(new MutationError('cancelled'));
  constructor(
    private readonly name: string,
    private readonly context: JobContext,
  ) {
    context.signal.addEventListener('abort', this.cancelled, { once: true });
    this.worker.onmessage = (event: MessageEvent<ZipOutput>) => {
      if (event.data.kind === 'error') {
        this.stop(new MutationError(event.data.code));
        return;
      }
      clearTimeout(this.timer);
      const pending = this.pending;
      this.pending = undefined;
      pending?.resolve(event.data);
    };
    this.worker.onerror = (event) => {
      event.preventDefault();
      this.stop(new MutationError('write-failed'));
    };
    this.worker.onmessageerror = () =>
      this.stop(new MutationError('invalid-output'));
  }
  private request(
    message: ZipInput,
    transfer: Transferable[] = [],
  ): Promise<ZipOutput> {
    if (this.stopped || this.context.signal.aborted)
      return Promise.reject(new MutationError('cancelled'));
    if (this.pending)
      return Promise.reject(new MutationError('invalid-operation'));
    return new Promise((resolve, reject) => {
      this.pending = { resolve, reject };
      this.timer = setTimeout(
        () => this.stop(new MutationError('memory-pressure')),
        mutationPolicy.timeoutMs,
      );
      try {
        this.worker.postMessage(message, transfer);
      } catch (error) {
        this.stop(error);
      }
    });
  }
  async start(names: readonly string[]): Promise<void> {
    await this.request({ kind: 'start', names });
  }
  async write(
    name: string,
    bytes: Uint8Array<ArrayBuffer>,
    context: JobContext,
  ): Promise<void> {
    if (context.signal.aborted) throw new MutationError('cancelled');
    const response = await this.request({ kind: 'append', name, bytes }, [
      bytes.buffer,
    ]);
    if (response.kind !== 'ready') throw new MutationError('invalid-output');
  }
  async commit(context: JobContext): Promise<void> {
    try {
      const result = await this.request({ kind: 'finish' });
      if (result.kind !== 'result') throw new MutationError('invalid-output');
      if (context.signal.aborted) throw new MutationError('cancelled');
      await downloadBlob(result.blob, this.name, context);
    } finally {
      this.stop();
    }
  }
  async abort(): Promise<void> {
    this.stop(new MutationError('cancelled'));
  }
  private stop(error?: unknown): void {
    if (this.stopped) return;
    this.stopped = true;
    clearTimeout(this.timer);
    this.context.signal.removeEventListener('abort', this.cancelled);
    this.worker.onmessage = null;
    this.worker.onerror = null;
    this.worker.onmessageerror = null;
    this.worker.terminate();
    this.pending?.reject(error ?? new MutationError('cancelled'));
    this.pending = undefined;
  }
}
