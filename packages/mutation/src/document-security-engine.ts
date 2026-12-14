import type { JobContext } from '@pdf/core';
import {
  DocumentSecurityError,
  documentSecurityPolicy,
  mutationPolicy,
  type DocumentProperties,
  type DocumentSecurityChange,
  type DocumentSecurityEngine,
  type PdfDocumentSource,
} from '@pdf/pdf-core';
import type {
  SecurityRequest,
  SecurityResponse,
} from './document-security-protocol';

export class WorkerDocumentSecurityEngine implements DocumentSecurityEngine {
  private running = false;

  async inspect(
    source: PdfDocumentSource,
    password: Uint8Array<ArrayBuffer> | undefined,
    context: JobContext,
  ): Promise<DocumentProperties> {
    const message = await this.run(source, password, context);
    if (message.kind !== 'properties')
      throw new DocumentSecurityError('invalid-output');
    return message.result;
  }

  async save(
    source: PdfDocumentSource,
    password: Uint8Array<ArrayBuffer> | undefined,
    change: DocumentSecurityChange,
    context: JobContext,
  ): Promise<Uint8Array<ArrayBuffer>> {
    const message = await this.run(source, password, context, change);
    if (
      message.kind !== 'saved' ||
      !message.result.length ||
      message.result.length > documentSecurityPolicy.maxOutputBytes
    )
      throw new DocumentSecurityError('invalid-output');
    return message.result;
  }

  private async run(
    source: PdfDocumentSource,
    password: Uint8Array<ArrayBuffer> | undefined,
    context: JobContext,
    change?: DocumentSecurityChange,
  ) {
    if (context.signal.aborted) throw new DocumentSecurityError('cancelled');
    if (
      this.running ||
      !Number.isSafeInteger(source.sizeBytes) ||
      source.sizeBytes < 1 ||
      source.sizeBytes >
        Math.min(
          documentSecurityPolicy.maxInputBytes,
          Math.floor(context.budget.maxMemoryBytes / 7),
        )
    )
      throw new DocumentSecurityError('memory-pressure');
    this.running = true;
    const stop = new AbortController();
    let worker: Worker | undefined;
    let bytes: Uint8Array<ArrayBuffer> | undefined;
    let auth: Uint8Array<ArrayBuffer> | undefined;
    let encryption:
      Extract<DocumentSecurityChange, { kind: 'encrypt' }> | undefined;
    try {
      return await new Promise<Exclude<SecurityResponse, { kind: 'error' }>>(
        (resolve, reject) => {
          const cancel = () =>
            stop.abort(new DocumentSecurityError('cancelled'));
          const timeout = setTimeout(
            () => stop.abort(new DocumentSecurityError('memory-pressure')),
            documentSecurityPolicy.timeoutMs,
          );
          function cleanup() {
            clearTimeout(timeout);
            context.signal.removeEventListener('abort', cancel);
          }
          const fail = (error: DocumentSecurityError) => {
            cleanup();
            reject(error);
          };
          stop.signal.addEventListener(
            'abort',
            () => fail(stop.signal.reason as DocumentSecurityError),
            { once: true },
          );
          context.signal.addEventListener('abort', cancel, { once: true });
          const dispatch = async () => {
            const sourceBytes = new Uint8Array(source.sizeBytes);
            bytes = sourceBytes;
            for (
              let offset = 0;
              offset < sourceBytes.length;
              offset += mutationPolicy.chunkBytes
            ) {
              const length = Math.min(
                sourceBytes.length - offset,
                mutationPolicy.chunkBytes,
              );
              const chunk = await source.readRange(offset, length, {
                ...context,
                signal: stop.signal,
              });
              if (stop.signal.aborted) return;
              if (chunk.byteLength !== length)
                throw new DocumentSecurityError('invalid-pdf');
              sourceBytes.set(chunk, offset);
            }
            auth = password?.slice();
            if (change?.kind === 'encrypt')
              encryption = {
                ...change,
                user: change.user.slice(),
                owner: change.owner.slice(),
              };
            worker = new Worker(
              new URL('./document-security-worker.ts', import.meta.url),
              { type: 'module' },
            );
            worker.onerror = (event) => {
              event.preventDefault();
              fail(new DocumentSecurityError('engine-unavailable'));
            };
            worker.onmessageerror = () =>
              fail(new DocumentSecurityError('invalid-output'));
            worker.onmessage = ({ data }: MessageEvent<SecurityResponse>) => {
              cleanup();
              if (data.kind === 'error')
                reject(new DocumentSecurityError(data.code));
              else resolve(data);
            };
            const request: SecurityRequest = {
              source: sourceBytes,
              password: auth,
              change: encryption ?? change,
              memoryBytes: context.budget.maxMemoryBytes,
            };
            worker.postMessage(request, [
              sourceBytes.buffer,
              ...(auth ? [auth.buffer] : []),
              ...(encryption
                ? [encryption.user.buffer, encryption.owner.buffer]
                : []),
            ]);
          };
          void dispatch().catch((error: unknown) =>
            fail(
              error instanceof DocumentSecurityError
                ? error
                : new DocumentSecurityError('invalid-pdf'),
            ),
          );
        },
      );
    } finally {
      worker?.terminate();
      for (const buffer of [bytes, auth, encryption?.user, encryption?.owner])
        if (buffer?.byteLength) buffer.fill(0);
      this.running = false;
    }
  }
}
