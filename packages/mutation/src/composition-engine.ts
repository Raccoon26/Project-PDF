import type { JobContext } from '@pdf/core';
import {
  CompatibilityError,
  MutationError,
  compositionPolicy,
  mutationPolicy,
  type CompatibilityWarning,
  type CompositionProgress,
  type CompositionSource,
  type MutationInspection,
  type OutputPlan,
  type PdfCompositionEngine,
  type PdfDocumentSource,
} from '@pdf/pdf-core';
import type {
  CompositionInput,
  CompositionOutput,
} from './composition-protocol';

/** Main-thread transport only. No PDF parsing here. Source ownership remains with the controller. */
export class WorkerCompositionEngine implements PdfCompositionEngine {
  private readonly fingerprints = new WeakMap<PdfDocumentSource, string>();
  async inspect(
    source: PdfDocumentSource,
    context: JobContext,
  ): Promise<MutationInspection> {
    const result = await this.run(
      [{ id: 'inspection', source }],
      undefined,
      context,
      async () => {},
      () => {},
    );
    if (result.kind !== 'inspection') throw new MutationError('invalid-output');
    this.fingerprints.set(source, result.fingerprint);
    return { pageCount: result.pageCount, compatibility: result.compatibility };
  }
  async compose(
    sources: readonly CompositionSource[],
    outputs: readonly OutputPlan[],
    context: JobContext,
    consume: (
      output: OutputPlan,
      bytes: Uint8Array<ArrayBuffer>,
    ) => Promise<void>,
    progress: (value: CompositionProgress) => void,
  ): Promise<readonly CompatibilityWarning[]> {
    if (sources.some(({ source }) => !this.fingerprints.has(source)))
      throw new MutationError('invalid-operation');
    const result = await this.run(sources, outputs, context, consume, progress);
    if (result.kind !== 'done') throw new MutationError('invalid-output');
    return result.warnings;
  }
  private run(
    sources: readonly CompositionSource[],
    outputs: readonly OutputPlan[] | undefined,
    context: JobContext,
    consume: (
      output: OutputPlan,
      bytes: Uint8Array<ArrayBuffer>,
    ) => Promise<void>,
    progress: (value: CompositionProgress) => void,
  ): Promise<CompositionOutput> {
    if (context.signal.aborted)
      return Promise.reject(new MutationError('cancelled'));
    if (
      !sources.length ||
      sources.length > compositionPolicy.maxSources ||
      new Set(sources.map((s) => s.id)).size !== sources.length
    )
      return Promise.reject(new MutationError('invalid-operation'));
    if (
      sources.some(
        (s) =>
          !Number.isSafeInteger(s.source.sizeBytes) || s.source.sizeBytes < 1,
      ) ||
      sources.reduce((sum, s) => sum + s.source.sizeBytes, 0) >
        compositionPolicy.maxAggregateSourceBytes
    )
      return Promise.reject(new MutationError('memory-pressure'));
    if (
      outputs &&
      (!outputs.length ||
        outputs.length > compositionPolicy.maxOutputs ||
        outputs.reduce((sum, output) => sum + output.pages.length, 0) >
          compositionPolicy.maxPages ||
        outputs.some(
          (o) =>
            !o.pages.length ||
            !o.name ||
            o.name.length > 200 ||
            /[/\\]/.test(o.name),
        ) ||
        new Set(outputs.map((o) => o.name.normalize('NFC').toLowerCase()))
          .size !== outputs.length)
    )
      return Promise.reject(new MutationError('invalid-operation'));
    return new Promise((resolve, reject) => {
      const worker = new Worker(
        new URL('./composition-worker.ts', import.meta.url),
        { type: 'module' },
      );
      let settled = false,
        reading = false,
        consuming = false,
        readSource = 0,
        readOffset = 0,
        outputIndex = 0,
        outputBytes = 0;
      const finish = (result?: CompositionOutput, error?: unknown) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        context.signal.removeEventListener('abort', aborted);
        worker.onmessage = null;
        worker.onerror = null;
        worker.onmessageerror = null;
        worker.terminate();
        if (error) reject(error);
        else resolve(result!);
      };
      const aborted = () => finish(undefined, new MutationError('cancelled'));
      const timer = setTimeout(
        () => finish(undefined, new MutationError('memory-pressure')),
        mutationPolicy.timeoutMs,
      );
      context.signal.addEventListener('abort', aborted, { once: true });
      const send = (message: CompositionInput, transfer: Transferable[] = []) =>
        worker.postMessage(message, transfer);
      worker.onerror = (event) => {
        event.preventDefault();
        finish(undefined, new MutationError('export-failed'));
      };
      worker.onmessageerror = () =>
        finish(undefined, new MutationError('invalid-output'));
      worker.onmessage = (event: MessageEvent<CompositionOutput>) => {
        const message = event.data;
        if (message.kind === 'error') {
          finish(
            undefined,
            message.reason
              ? new CompatibilityError(message.reason)
              : new MutationError(message.code),
          );
        } else if (message.kind === 'progress') {
          try {
            progress(message.value);
          } catch (error) {
            finish(undefined, error);
          }
        } else if (message.kind === 'read') {
          const source = sources[message.sourceIndex]?.source;
          if (
            reading ||
            consuming ||
            !source ||
            message.sourceIndex !== readSource ||
            message.offset !== readOffset ||
            message.length !==
              Math.min(
                mutationPolicy.chunkBytes,
                source.sizeBytes - readOffset,
              ) ||
            message.length < 1
          ) {
            finish(undefined, new MutationError('invalid-output'));
            return;
          }
          reading = true;
          void source
            .readRange(message.offset, message.length, context)
            .then((chunk) => {
              if (settled) return;
              if (chunk.length !== message.length)
                throw new MutationError('invalid-pdf');
              const bytes =
                chunk.buffer instanceof ArrayBuffer &&
                chunk.byteOffset === 0 &&
                chunk.byteLength === chunk.buffer.byteLength
                  ? (chunk as Uint8Array<ArrayBuffer>)
                  : new Uint8Array(chunk);
              readOffset += bytes.length;
              if (readOffset === source.sizeBytes) {
                readSource++;
                readOffset = 0;
              }
              reading = false;
              send(
                {
                  kind: 'chunk',
                  sourceIndex: message.sourceIndex,
                  offset: message.offset,
                  bytes,
                },
                [bytes.buffer],
              );
            })
            .catch((error) =>
              finish(
                undefined,
                error instanceof MutationError
                  ? error
                  : new MutationError('invalid-pdf'),
              ),
            );
        } else if (message.kind === 'output') {
          const output = outputs?.[message.outputIndex];
          if (
            consuming ||
            reading ||
            readSource !== sources.length ||
            !output ||
            message.outputIndex !== outputIndex ||
            !message.bytes.length ||
            (outputBytes += message.bytes.length) >
              compositionPolicy.maxAggregateOutputBytes
          ) {
            finish(undefined, new MutationError('invalid-output'));
            return;
          }
          consuming = true;
          void Promise.resolve()
            .then(() => {
              if (!settled) return consume(output, message.bytes);
            })
            .then(() => {
              if (settled) return;
              consuming = false;
              outputIndex++;
              send({ kind: 'ack', outputIndex: message.outputIndex });
            })
            .catch((error) => finish(undefined, error));
        } else if (message.kind === 'inspection') {
          if (
            outputs ||
            reading ||
            readSource !== 1 ||
            !Number.isSafeInteger(message.pageCount) ||
            message.pageCount < 1 ||
            message.pageCount > mutationPolicy.maxPages ||
            !/^[a-f0-9]{64}$/.test(message.fingerprint)
          )
            finish(undefined, new MutationError('invalid-output'));
          else finish(message);
        } else {
          if (
            !outputs ||
            consuming ||
            reading ||
            outputIndex !== outputs.length
          )
            finish(undefined, new MutationError('invalid-output'));
          else finish(message);
        }
      };
      try {
        send({
          kind: 'start',
          sources: sources.map(({ id, source }) => ({
            id,
            name: source.name,
            size: source.sizeBytes,
            ...(outputs ? { fingerprint: this.fingerprints.get(source)! } : {}),
          })),
          ...(outputs ? { outputs } : {}),
        });
      } catch (error) {
        finish(undefined, error);
      }
    });
  }
}
