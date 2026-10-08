import type { JobContext } from '@pdf/core';
import {
  PdfError,
  throwIfCancelled,
  type PdfDocumentSource,
} from '@pdf/pdf-core';
import { viewerPolicy } from './policy';
/** MIME and extension are hints only. Validate the local header and end marker before parsing. */
export async function validatePdf(
  source: PdfDocumentSource,
  context: JobContext,
): Promise<void> {
  throwIfCancelled(context.signal);
  if (
    !Number.isSafeInteger(source.sizeBytes) ||
    source.sizeBytes > viewerPolicy.maxFileBytes
  )
    throw new PdfError('resource-limit');
  if (source.sizeBytes < 8) throw new PdfError('invalid-pdf');
  try {
    const header = await source.readRange(
      0,
      Math.min(1024, source.sizeBytes),
      context,
    );
    if (
      !/%PDF-(?:1\.[0-7]|2\.0)(?:\s|$)/.test(
        new TextDecoder('latin1').decode(header),
      )
    )
      throw new PdfError('invalid-pdf');
    const tail = await source.readRange(
      Math.max(0, source.sizeBytes - 4096),
      Math.min(source.sizeBytes, 4096),
      context,
    );
    if (!new TextDecoder('latin1').decode(tail).includes('%%EOF'))
      throw new PdfError('corrupted-pdf');
    throwIfCancelled(context.signal);
  } catch (error) {
    if (context.signal.aborted) throw new PdfError('cancelled');
    throw error instanceof PdfError ? error : new PdfError('file-read');
  }
}
