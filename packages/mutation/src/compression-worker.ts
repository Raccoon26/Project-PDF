import {
  CompatibilityError,
  MutationError,
  compressionPolicy,
  mutationErrorCode,
  mutationPolicy,
} from '@pdf/pdf-core';
import { openCompression, compressOpened } from './compression-backend';
import type {
  CompressionInput,
  CompressionOutput,
} from './compression-protocol';

let bytes: Uint8Array<ArrayBuffer> | undefined;
let offset = 0;
let processing = false;
let opened: Awaited<ReturnType<typeof openCompression>> | undefined;
let memoryBytes = 0;
const send = (message: CompressionOutput, transfer: Transferable[] = []) =>
  self.postMessage(message, { transfer });
const next = () =>
  send({
    kind: 'read',
    offset,
    length: Math.min(mutationPolicy.chunkBytes, bytes!.length - offset),
  });

self.onmessage = (event: MessageEvent<CompressionInput>) => {
  async function receive() {
    const message = event.data;
    if (processing) throw new MutationError('invalid-operation');
    if (message.kind === 'open') {
      if (
        bytes ||
        opened ||
        !Number.isSafeInteger(message.size) ||
        message.size < 1 ||
        message.size > compressionPolicy.maxInputBytes
      )
        throw new MutationError('memory-pressure');
      memoryBytes = Math.min(message.memoryBytes, 384 * 1024 * 1024);
      if (!Number.isSafeInteger(memoryBytes) || memoryBytes < message.size * 3)
        throw new MutationError('memory-pressure');
      bytes = new Uint8Array(message.size);
      next();
    } else if (message.kind === 'chunk') {
      if (
        !bytes ||
        message.offset !== offset ||
        message.chunk.length !==
          Math.min(bytes.length - offset, mutationPolicy.chunkBytes)
      )
        throw new MutationError('invalid-pdf');
      bytes.set(message.chunk, offset);
      offset += message.chunk.length;
      if (offset < bytes.length) next();
      else {
        processing = true;
        opened = await openCompression(bytes, memoryBytes);
        bytes = undefined;
        processing = false;
        send({ kind: 'ready', analysis: opened.analysis });
      }
    } else {
      if (!opened) throw new MutationError('invalid-operation');
      processing = true;
      try {
        const result = await compressOpened(
          opened,
          message.options,
          (progress) => send({ kind: 'progress', progress }),
          memoryBytes,
        );
        send(
          { kind: 'done', result },
          result.bytes ? [result.bytes.buffer] : [],
        );
      } finally {
        processing = false;
      }
    }
  }
  void receive().catch((error) =>
    send({
      kind: 'error',
      code: mutationErrorCode(error),
      ...(error instanceof CompatibilityError ? { reason: error.reason } : {}),
    }),
  );
};
