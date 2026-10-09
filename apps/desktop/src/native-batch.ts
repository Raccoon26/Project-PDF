import { invoke } from '@tauri-apps/api/core';
import {
  MutationError,
  mutationPolicy,
  validateOutputNames,
  type MutationErrorCode,
  type PdfBatchSaveTarget,
} from '@pdf/pdf-core';
import { nativeSaveTarget } from './native-output';
const known: readonly MutationErrorCode[] = [
  'cancelled',
  'write-failed',
  'partial-output',
  'permission-denied',
  'storage-full',
  'invalid-output',
  'invalid-operation',
  'memory-pressure',
];
function mapped(error: unknown): MutationError {
  return error instanceof MutationError
    ? error
    : new MutationError(
        known.includes(error as MutationErrorCode)
          ? (error as MutationErrorCode)
          : 'write-failed',
      );
}
export const nativeBatchSaveTarget: PdfBatchSaveTarget = {
  async begin(names, title, _archiveName, context) {
    validateOutputNames(names);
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
            await nativeSaveTarget.save(output, names[0]!, title, ctx);
          } finally {
            output = undefined;
          }
        },
        async abort() {
          output = undefined;
        },
      };
    }
    let id: string | null;
    try {
      id = await invoke<string | null>('choose_batch', { title, names });
    } catch (error) {
      throw mapped(error);
    }
    if (!id) throw new MutationError('cancelled');
    let index = 0;
    const abort = async () => {
      if (!id) return;
      const grant = id;
      id = null;
      try {
        await invoke('finish_batch', { id: grant, commit: false });
      } catch (error) {
        throw mapped(error);
      }
    };
    if (context.signal.aborted) {
      await abort();
      throw new MutationError('cancelled');
    }
    return {
      async write(name, bytes, ctx) {
        if (!id || name !== names[index] || !bytes.length)
          throw new MutationError('invalid-output');
        try {
          for (
            let offset = 0;
            offset < bytes.length;
            offset += mutationPolicy.chunkBytes
          ) {
            if (ctx.signal.aborted) throw new MutationError('cancelled');
            await invoke('write_batch', {
              id,
              name,
              size: bytes.length,
              offset,
              bytes: Array.from(
                bytes.subarray(offset, offset + mutationPolicy.chunkBytes),
              ),
            });
          }
          index++;
        } catch (error) {
          throw mapped(error);
        }
      },
      async commit(ctx) {
        if (ctx.signal.aborted) throw new MutationError('cancelled');
        if (!id || index !== names.length)
          throw new MutationError('invalid-output');
        const grant = id;
        id = null; // Rust consumes/revokes this grant on success and failure.
        try {
          await invoke('finish_batch', { id: grant, commit: true });
        } catch (error) {
          throw mapped(error);
        }
      },
      abort,
    };
  },
};
