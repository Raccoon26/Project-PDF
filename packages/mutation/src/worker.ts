import {
  MutationError,
  mutationErrorCode,
  mutationPolicy,
} from '@pdf/pdf-core';
import { exportPages, loadEditable } from './backend';
import type { WorkerInput, WorkerOutput } from './protocol';
let source: Uint8Array<ArrayBuffer> | undefined;
let start: Extract<WorkerInput, { kind: 'start' }> | undefined;
let offset = 0;
const send = (message: WorkerOutput, transfer: Transferable[] = []) =>
  postMessage(message, { transfer });
async function next(): Promise<void> {
  if (!source || !start) return;
  if (offset < source.length) {
    send({
      kind: 'read',
      offset,
      length: Math.min(mutationPolicy.chunkBytes, source.length - offset),
    });
    return;
  }
  try {
    const fingerprint = Array.from(
      new Uint8Array(await crypto.subtle.digest('SHA-256', source)),
      (byte) => byte.toString(16).padStart(2, '0'),
    ).join('');
    if (start.fingerprint && start.fingerprint !== fingerprint)
      throw new MutationError('invalid-pdf');
    if (start.pages) {
      const bytes = await exportPages(source, start.pages, (value) =>
        send({ kind: 'progress', value }),
      );
      send({ kind: 'result', bytes }, [bytes.buffer]);
    } else {
      const pdf = await loadEditable(source);
      send({ kind: 'inspection', pageCount: pdf.getPageCount(), fingerprint });
    }
  } catch (error) {
    send({ kind: 'error', code: mutationErrorCode(error) });
  } finally {
    source = undefined;
    start = undefined;
  }
}
onmessage = (event: MessageEvent<WorkerInput>) => {
  try {
    if (event.data.kind === 'start') {
      if (
        start ||
        !Number.isSafeInteger(event.data.size) ||
        event.data.size < 1 ||
        event.data.size > mutationPolicy.maxSourceBytes
      ) {
        send({ kind: 'error', code: 'memory-pressure' });
        return;
      }
      start = event.data;
      source = new Uint8Array(start.size);
      offset = 0;
    } else {
      if (
        !source ||
        event.data.offset !== offset ||
        event.data.bytes.length > mutationPolicy.chunkBytes ||
        offset + event.data.bytes.length > source.length
      ) {
        send({ kind: 'error', code: 'invalid-pdf' });
        return;
      }
      source.set(event.data.bytes, offset);
      offset += event.data.bytes.length;
    }
    void next();
  } catch {
    send({ kind: 'error', code: 'memory-pressure' });
  }
};
