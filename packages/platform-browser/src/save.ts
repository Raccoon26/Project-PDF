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
    const href = URL.createObjectURL(blob);
    url = href;
    const anchor = document.createElement('a');
    anchor.href = href;
    anchor.download = name;
    document.body.append(anchor);
    try {
      anchor.click();
    } finally {
      anchor.remove();
    }
    // Keep the URL alive for the queued navigation after acknowledging initiation.
    setTimeout(() => URL.revokeObjectURL(href), 1000);
    url = undefined;
  } catch {
    throw new MutationError('write-failed');
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}
