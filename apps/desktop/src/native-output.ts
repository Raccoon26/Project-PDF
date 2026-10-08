import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import {
  MutationError,
  type MutationErrorCode,
  type PdfSaveTarget,
} from '@pdf/pdf-core';
const safeErrors: readonly MutationErrorCode[] = [
  'permission-denied',
  'storage-full',
  'write-failed',
  'memory-pressure',
  'invalid-output',
];
export const nativeSaveTarget: PdfSaveTarget = {
  async save(bytes, name, title, context) {
    let id: string | null = null;
    try {
      if (context.signal.aborted) throw new MutationError('cancelled');
      id = await invoke<string | null>('choose_output', {
        name,
        title,
        size: bytes.length,
      });
      if (!id) throw new MutationError('cancelled');
      for (let offset = 0; offset < bytes.length; offset += 256 * 1024) {
        if (context.signal.aborted) throw new MutationError('cancelled');
        await invoke('write_output', {
          id,
          bytes: Array.from(bytes.subarray(offset, offset + 256 * 1024)),
        });
      }
      if (context.signal.aborted) throw new MutationError('cancelled');
      await invoke('finish_output', { id, commit: true });
      id = null;
    } catch (error) {
      if (error instanceof MutationError) throw error;
      throw new MutationError(
        safeErrors.includes(error as MutationErrorCode)
          ? (error as MutationErrorCode)
          : 'write-failed',
      );
    } finally {
      if (id)
        await invoke('finish_output', { id, commit: false }).catch(() => {});
    }
  },
};
export async function listenNativeClose(
  guard: (close: () => void) => void,
): Promise<() => void> {
  const window = getCurrentWindow();
  return window.onCloseRequested((event) => {
    event.preventDefault();
    guard(() => {
      void window.destroy();
    });
  });
}
