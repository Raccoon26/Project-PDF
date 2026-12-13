import { EncryptedPDFError, PDFDocument } from 'pdf-lib';
import { MutationError, mutationPolicy } from '@pdf/pdf-core';
export function rejectEncryptedBytes(bytes: Uint8Array): void {
  if (!bytes.length) throw new MutationError('invalid-pdf');
  if (bytes.length > mutationPolicy.maxSourceBytes)
    throw new MutationError('memory-pressure');
  const decoder = new TextDecoder('latin1');
  for (let offset = 0; offset < bytes.length; offset += 65536) {
    if (
      /\/Encrypt\s+(?:[0-9]+\s+[0-9]+\s+R|<<)/.test(
        decoder.decode(
          bytes.subarray(offset, Math.min(bytes.length, offset + 65664)),
        ),
      )
    )
      throw new MutationError('encrypted');
  }
}
/** Passwords are never accepted by the editing adapter. Parsing runs only inside a disposable Worker. */
export async function loadLocalPdf(bytes: Uint8Array): Promise<PDFDocument> {
  rejectEncryptedBytes(bytes);
  try {
    const pdf = await PDFDocument.load(bytes, {
      updateMetadata: false,
      throwOnInvalidObject: true,
      capNumbers: false,
    });
    if (pdf.isEncrypted || pdf.context.trailerInfo.Encrypt)
      throw new MutationError('encrypted');
    if (!pdf.getPageCount() || pdf.getPageCount() > mutationPolicy.maxPages)
      throw new MutationError('memory-pressure');
    return pdf;
  } catch (error) {
    if (error instanceof MutationError) throw error;
    if (error instanceof EncryptedPDFError)
      throw new MutationError('encrypted');
    throw new MutationError('invalid-pdf');
  }
}
