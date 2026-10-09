import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import {
  PdfError,
  throwIfCancelled,
  type PdfDocumentSource,
} from '@pdf/pdf-core';
import type { JobContext } from '@pdf/core';
interface Descriptor {
  id: string;
  name: string;
  sizeBytes: number;
}
class NativeSource implements PdfDocumentSource {
  readonly name: string;
  readonly sizeBytes: number;
  private closed = false;
  constructor(private readonly descriptor: Descriptor) {
    this.name = descriptor.name;
    this.sizeBytes = descriptor.sizeBytes;
  }
  async readRange(
    offset: number,
    length: number,
    context: JobContext,
  ): Promise<Uint8Array> {
    throwIfCancelled(context.signal);
    if (
      this.closed ||
      !Number.isSafeInteger(offset) ||
      !Number.isSafeInteger(length) ||
      offset < 0 ||
      length < 0 ||
      offset + length > this.sizeBytes
    )
      throw new PdfError('file-read');
    if (length > Math.min(512 * 1024, context.budget.maxMemoryBytes))
      throw new PdfError('resource-limit');
    try {
      const bytes = await invoke<ArrayBuffer>('read_pdf_range', {
        id: this.descriptor.id,
        offset,
        length,
      });
      throwIfCancelled(context.signal);
      return new Uint8Array(bytes);
    } catch (error) {
      if (error instanceof PdfError) throw error;
      throw new PdfError('file-read');
    }
  }
  async close(): Promise<void> {
    if (!this.closed) {
      this.closed = true;
      await invoke('close_pdf', { id: this.descriptor.id });
    }
  }
}
export async function chooseNative(
  title: string,
): Promise<PdfDocumentSource | null> {
  try {
    const descriptor = await invoke<Descriptor | null>('choose_pdf', { title });
    return descriptor ? new NativeSource(descriptor) : null;
  } catch (error) {
    throw new PdfError(
      error === 'resource-limit' ? 'resource-limit' : 'file-read',
    );
  }
}
export async function listenNativeManyDrops(
  receive: (sources: readonly PdfDocumentSource[]) => void,
  fail: () => void,
): Promise<() => void> {
  const stop = await listen<Descriptor[]>('pdf-drop', (event) =>
    receive(event.payload.map((descriptor) => new NativeSource(descriptor))),
  );
  try {
    const stopError = await listen('pdf-drop-error', fail);
    return () => {
      stop();
      stopError();
    };
  } catch (error) {
    stop();
    throw error;
  }
}

export async function chooseNativeMany(
  title: string,
): Promise<readonly PdfDocumentSource[]> {
  try {
    return (await invoke<Descriptor[]>('choose_pdfs', { title })).map(
      (descriptor) => new NativeSource(descriptor),
    );
  } catch (error) {
    throw new PdfError(
      error === 'resource-limit' ? 'resource-limit' : 'file-read',
    );
  }
}
export function listenNativeDrops(
  receive: (source: PdfDocumentSource) => void,
  fail: () => void,
): Promise<() => void> {
  return listenNativeManyDrops((sources) => {
    if (sources.length !== 1) {
      void Promise.allSettled(sources.map((source) => source.close()));
      fail();
    } else receive(sources[0]!);
  }, fail);
}
