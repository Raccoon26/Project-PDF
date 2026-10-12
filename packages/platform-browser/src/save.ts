import type { JobContext } from '@pdf/core';
import { MutationError, outputMime, type PdfSaveTarget } from '@pdf/pdf-core';
/** Browser confirms download initiation only; the user/browser controls its final disk destination. */
export const browserSaveTarget: PdfSaveTarget = {
  async save(bytes, name, _title, context) {
    await downloadBlob(
      new Blob([bytes], { type: outputMime(name) }),
      name,
      context,
    );
  },
};

export async function downloadBlob(
  blob: Blob,
  name: string,
  context: JobContext,
): Promise<void> {
  if (context.signal.aborted) throw new MutationError('cancelled');
  let url: string | undefined;
  try {
    url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    // Keep the Blob alive until the browser has consumed the queued download navigation.
    await new Promise<void>((resolve) => setTimeout(resolve, 1000));
  } catch {
    throw new MutationError('write-failed');
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}
