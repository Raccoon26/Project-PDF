import { PdfError, type PdfErrorCode } from '@pdf/pdf-core';
/** Translate diagnostics once, never expose raw parser messages (may contain document text). */
export function mapPdfJsError(
  error: unknown,
  fallback: PdfErrorCode = 'internal',
): PdfError {
  if (error instanceof PdfError) return error;
  const item = error instanceof Error ? error : { name: '', message: '' };
  if (item.name === 'RenderingCancelledException' || item.name === 'AbortError')
    return new PdfError('cancelled');
  if (
    /unsupported.*(?:encrypt|security)|unknown encryption|invalid key length/i.test(
      item.message,
    )
  )
    return new PdfError('unsupported-encryption');
  if (item.name === 'PasswordException')
    return new PdfError('password-required');
  if (item.name === 'InvalidPDFException') return new PdfError('corrupted-pdf');
  if (
    item.name === 'MissingPDFException' ||
    item.name === 'UnexpectedResponseException'
  )
    return new PdfError('file-read');
  if (
    item instanceof RangeError ||
    /out of memory|allocation|canvas.*size/i.test(item.message)
  )
    return new PdfError('resource-limit');
  if (/unsupported|not implemented/i.test(item.message))
    return new PdfError('unsupported-feature');
  return new PdfError(fallback);
}
