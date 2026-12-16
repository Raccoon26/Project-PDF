import { assertJobActive, type JobContext } from '@pdf/core';
import { PdfError, type PdfDocumentSource } from '@pdf/pdf-core';
/** Only a user-selected Blob/File; no URL, fetch, upload or full-document read. */
export class BrowserFileSource implements PdfDocumentSource {
  readonly name: string;
  readonly sizeBytes: number;
  private file: Blob | undefined;
  constructor(file: Blob & { readonly name?: string }) {
    this.file = file;
    this.sizeBytes = file.size;
    this.name = file.name ?? '';
  }
  async readRange(
    offset: number,
    length: number,
    context: JobContext,
  ): Promise<Uint8Array> {
    assertJobActive(context);
    if (!this.file) throw new PdfError('file-read');
    if (
      !Number.isSafeInteger(offset) ||
      !Number.isSafeInteger(length) ||
      offset < 0 ||
      length < 0 ||
      offset + length > this.sizeBytes ||
      length > context.budget.maxMemoryBytes
    )
      throw new PdfError('resource-limit');
    try {
      const data = new Uint8Array(
        await this.file.slice(offset, offset + length).arrayBuffer(),
      );
      assertJobActive(context);
      return data;
    } catch (error) {
      if (context.signal.aborted) throw new PdfError('cancelled');
      throw error instanceof PdfError ? error : new PdfError('file-read');
    }
  }
  close(): Promise<void> {
    this.file = undefined;
    return Promise.resolve();
  }
}

export { browserSaveTarget } from './save';

export { browserBatchSaveTarget } from './batch-save';
export { browserSignatureLibrary } from './signature-library';
export { BrowserOcrEngine } from './ocr-engine';
