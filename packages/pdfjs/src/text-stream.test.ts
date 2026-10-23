import { expect, it, vi } from 'vitest';
import type { TextContent, TextItem } from 'pdfjs-dist/types/src/display/api';
import { PdfError, textPolicy } from '@pdf/pdf-core';
import { readTextStream } from './text-stream';

const chunk = (str = '日本語 한국어 English'): TextContent => ({
  items: [
    {
      str,
      transform: [12, 0, 0, 12, 0, 0],
      width: 120,
      height: 12,
      fontName: 'F1',
      dir: 'ltr',
      hasEOL: false,
    },
  ],
  styles: {},
  lang: null,
});

it('cancels an in-flight Worker stream once with an Error and waits for acknowledgement', async () => {
  const abort = new AbortController();
  let acknowledge!: () => void;
  const acknowledgement = new Promise<void>((resolve) => {
    acknowledge = resolve;
  });
  // PDF.js MessageHandler asserts this BEFORE setting its isClosed flag.
  const cancel = vi.fn((reason: unknown) => {
    expect(reason).toBeInstanceOf(Error);
    return acknowledgement;
  });
  const stream = new ReadableStream<TextContent>({ cancel });
  const pending = readTextStream(stream, abort.signal);
  let settled = false;
  void pending.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    },
  );
  abort.abort();
  await Promise.resolve();
  await Promise.resolve();
  expect(cancel).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
  expect(settled).toBe(false);
  acknowledge();
  await expect(pending).rejects.toMatchObject({ code: 'cancelled' });
  expect(stream.locked).toBe(false);
});

it('preserves Unicode and releases a normally completed stream without cancelling it', async () => {
  const cancel = vi.fn();
  const stream = new ReadableStream<TextContent>({
    start(controller) {
      controller.enqueue(chunk());
      controller.close();
    },
    cancel,
  });
  const result = await readTextStream(stream, new AbortController().signal);
  expect((result.content.items[0] as TextItem).str).toBe(
    '日本語 한국어 English',
  );
  expect(result.characters).toBe('日本語 한국어 English'.length);
  expect(cancel).not.toHaveBeenCalled();
  expect(stream.locked).toBe(false);
});

it.each(['geometry', 'budget'] as const)(
  'cancels with a reason and preserves a %s failure',
  async (kind) => {
    const value = chunk(
      kind === 'budget' ? 'x'.repeat(textPolicy.maxCharacters + 1) : 'text',
    );
    if (kind === 'geometry') (value.items[0] as TextItem).transform[0] = NaN;
    const cancel = vi.fn((reason: unknown) => {
      expect(reason).toBeInstanceOf(Error);
    });
    const stream = new ReadableStream<TextContent>({
      start(c) {
        c.enqueue(value);
      },
      cancel,
    });
    await expect(
      readTextStream(stream, new AbortController().signal),
    ).rejects.toMatchObject({
      code: kind === 'geometry' ? 'corrupted-pdf' : 'resource-limit',
    });
    expect(cancel).toHaveBeenCalledOnce();
    expect(stream.locked).toBe(false);
  },
);

it('does not hide a cancellation protocol failure', async () => {
  const failure = new PdfError('internal');
  const abort = new AbortController();
  const stream = new ReadableStream<TextContent>({
    cancel() {
      throw failure;
    },
  });
  const pending = readTextStream(stream, abort.signal);
  abort.abort();
  await expect(pending).rejects.toBe(failure);
  expect(stream.locked).toBe(false);
});
