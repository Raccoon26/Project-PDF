import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import {
  PdfError,
  graphicPolicy,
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

/** Immutable File handles for the isolated image codec worker; read grants are closed on every path. */
export async function imageFiles(
  sources: readonly PdfDocumentSource[],
  context: JobContext,
  limits: {
    readonly perFile: number;
    readonly total: number;
    readonly maxFiles?: number;
  } = {
    perFile: 64 * 1024 * 1024,
    total: 128 * 1024 * 1024,
  },
): Promise<File[]> {
  const result: File[] = [];
  try {
    throwIfCancelled(context.signal);
    if (
      (limits.maxFiles !== undefined && sources.length > limits.maxFiles) ||
      sources.some(
        (s) =>
          !Number.isSafeInteger(s.sizeBytes) ||
          s.sizeBytes < 0 ||
          s.sizeBytes > limits.perFile,
      ) ||
      sources.reduce((n, s) => n + s.sizeBytes, 0) > limits.total
    )
      throw new PdfError('resource-limit');
    for (const source of sources) {
      throwIfCancelled(context.signal);
      const parts: BlobPart[] = [];
      for (let offset = 0; offset < source.sizeBytes; offset += 256 * 1024) {
        const bytes = await source.readRange(
          offset,
          Math.min(256 * 1024, source.sizeBytes - offset),
          context,
        );
        parts.push(new Uint8Array(bytes));
      }
      result.push(new File(parts, source.name));
    }
    return result;
  } finally {
    await Promise.allSettled(sources.map((source) => source.close()));
  }
}
export async function chooseNativeImages(
  title: string,
  context: JobContext,
  limits?: {
    readonly perFile: number;
    readonly total: number;
    readonly maxFiles?: number;
  },
): Promise<File[]> {
  let descriptors: Descriptor[];
  try {
    descriptors = await invoke<Descriptor[]>('choose_images', { title });
  } catch (error) {
    throw new PdfError(
      error === 'resource-limit' ? 'resource-limit' : 'file-read',
    );
  }
  return imageFiles(
    descriptors.map((d) => new NativeSource(d)),
    context,
    limits,
  );
}

function objectImageLimits(context: JobContext) {
  return {
    perFile: graphicPolicy.maxAssetBytes,
    total: Math.min(
      graphicPolicy.maxDocumentBytes,
      context.budget.maxMemoryBytes / 3,
    ),
    maxFiles: 1,
  };
}

export function chooseNativeObjectImage(title: string, context: JobContext) {
  return chooseNativeImages(title, context, objectImageLimits(context));
}

export async function readNativeObjectImage(
  source: PdfDocumentSource,
  context: JobContext,
): Promise<File> {
  const [file] = await imageFiles(
    [source],
    context,
    objectImageLimits(context),
  );
  return file!;
}

export function listenImageDrops(
  receive: (files: readonly File[]) => void,
  fail: () => void,
  context: JobContext,
): Promise<() => void> {
  return listenNativeManyDrops((sources) => {
    void imageFiles(sources, context).then(receive, fail);
  }, fail);
}
