import type { TextContent } from 'pdfjs-dist/types/src/display/api';
import { PdfError, textPolicy, throwIfCancelled } from '@pdf/pdf-core';

/** Consume bounded PDF.js text without leaving its Worker stream open on cancellation. */
export async function readTextStream(
  stream: ReadableStream<TextContent>,
  signal: AbortSignal,
): Promise<{ content: TextContent; characters: number }> {
  const reader = stream.getReader();
  let finished = false;
  let cancellation: Promise<void> | undefined;
  const cancel = () =>
    (cancellation ??= reader.cancel(new PdfError('cancelled')));
  const abort = () => {
    // Observe immediately; the finally block awaits this same promise and propagates failure.
    void cancel().catch(() => {});
  };
  signal.addEventListener('abort', abort, { once: true });
  const content: TextContent = { items: [], styles: {}, lang: null };
  let characters = 0;
  try {
    throwIfCancelled(signal);
    for (;;) {
      const { value, done } = await reader.read();
      throwIfCancelled(signal);
      if (done) {
        finished = true;
        break;
      }
      Object.assign(content.styles, value.styles);
      content.lang = value.lang;
      for (const item of value.items) {
        if (!('str' in item)) continue;
        if (
          item.transform.length !== 6 ||
          !item.transform.every(Number.isFinite) ||
          !Number.isFinite(item.width) ||
          !Number.isFinite(item.height)
        )
          throw new PdfError('corrupted-pdf');
        characters += item.str.length;
        if (
          characters > textPolicy.maxCharacters ||
          content.items.length >= textPolicy.maxItems
        )
          throw new PdfError('resource-limit');
        content.items.push(item);
      }
    }
    return { content, characters };
  } finally {
    signal.removeEventListener('abort', abort);
    try {
      if (!finished) await cancel();
    } finally {
      reader.releaseLock();
    }
  }
}
