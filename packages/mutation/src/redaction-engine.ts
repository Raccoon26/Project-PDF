import type { JobContext } from '@pdf/core';
import {
  mutationPolicy,
  RedactionError,
  redactionPolicy,
  type PdfDocumentSource,
  type RedactionEngine,
  type RedactionPlan,
  type RedactionSearch,
} from '@pdf/pdf-core';
import type {
  RedactionOperation,
  RedactionRequest,
  RedactionResponse,
} from './redaction-protocol';

export class WorkerRedactionEngine implements RedactionEngine {
  private running = false;

  async inspect(source: PdfDocumentSource, context: JobContext) {
    const reply = await this.run(source, { kind: 'inspect' }, context);
    if (reply.kind !== 'inspect')
      throw new RedactionError('engine-unavailable');
    return reply.result;
  }

  async search(
    source: PdfDocumentSource,
    query: RedactionSearch,
    context: JobContext,
  ) {
    const reply = await this.run(source, { kind: 'search', query }, context);
    if (reply.kind !== 'search') throw new RedactionError('engine-unavailable');
    return reply.result;
  }

  async apply(
    source: PdfDocumentSource,
    plan: RedactionPlan,
    context: JobContext,
  ) {
    const reply = await this.run(source, { kind: 'apply', plan }, context);
    if (reply.kind !== 'apply') throw new RedactionError('residue');
    return reply.result;
  }

  private async run(
    source: PdfDocumentSource,
    operation: RedactionOperation,
    context: JobContext,
  ) {
    if (context.signal.aborted) throw new RedactionError('cancelled');
    if (
      this.running ||
      !Number.isSafeInteger(source.sizeBytes) ||
      source.sizeBytes < 1 ||
      source.sizeBytes >
        Math.min(
          redactionPolicy.maxInputBytes,
          Math.floor(context.budget.maxMemoryBytes / 8),
        )
    )
      throw new RedactionError('resource-limit');
    this.running = true;
    let worker: Worker | undefined;
    let bytes: Uint8Array<ArrayBuffer> | undefined;
    const deadline = new AbortController();
    const signal = AbortSignal.any([context.signal, deadline.signal]);
    const timer = setTimeout(() => deadline.abort(), redactionPolicy.timeoutMs);
    let abort: (() => void) | undefined;
    try {
      return await new Promise<
        Exclude<RedactionResponse, { kind: 'error' | 'progress' }>
      >((resolve, reject) => {
        abort = () =>
          reject(
            new RedactionError(
              deadline.signal.aborted ? 'resource-limit' : 'cancelled',
            ),
          );
        signal.addEventListener('abort', abort, { once: true });
        async function transfer() {
          const input = new Uint8Array(source.sizeBytes);
          bytes = input;
          for (
            let offset = 0;
            offset < input.length;
            offset += mutationPolicy.chunkBytes
          ) {
            const length = Math.min(
              mutationPolicy.chunkBytes,
              input.length - offset,
            );
            const range = await source.readRange(offset, length, {
              ...context,
              signal,
            });
            if (signal.aborted) return;
            if (range.byteLength !== length)
              throw new RedactionError('invalid-pdf');
            input.set(range, offset);
          }
          worker = new Worker(
            new URL('./redaction-worker.ts', import.meta.url),
            { type: 'module' },
          );
          worker.onerror = (event) => {
            event.preventDefault();
            reject(new RedactionError('engine-unavailable'));
          };
          worker.onmessageerror = () =>
            reject(new RedactionError('engine-unavailable'));
          worker.onmessage = ({ data }: MessageEvent<RedactionResponse>) => {
            if (signal.aborted) return;
            if (data.kind === 'progress')
              context.onProgress?.({
                completed: data.completed,
                total: data.total,
              });
            else if (data.kind === 'error')
              reject(new RedactionError(data.code));
            else resolve(data);
          };
          worker.postMessage(
            {
              operation,
              source: input,
              memoryBytes: context.budget.maxMemoryBytes,
            } satisfies RedactionRequest,
            [input.buffer],
          );
        }
        void transfer().catch((failure: unknown) =>
          reject(
            failure instanceof RedactionError
              ? failure
              : new RedactionError('invalid-pdf'),
          ),
        );
      });
    } finally {
      if (abort) signal.removeEventListener('abort', abort);
      clearTimeout(timer);
      worker?.terminate();
      if (bytes?.byteLength) bytes.fill(0);
      this.running = false;
    }
  }
}
