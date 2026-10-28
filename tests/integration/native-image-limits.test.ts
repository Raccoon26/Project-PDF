import { expect, it, vi } from 'vitest';
import { imageFiles } from '../../apps/desktop/src/native-source';
import { testJobContext } from '@pdf/testing';
import type { PdfDocumentSource } from '@pdf/pdf-core';

function source(sizeBytes: number) {
  return {
    name: 'local.png',
    sizeBytes,
    readRange: vi.fn(
      async (_offset: number, length: number) => new Uint8Array(length),
    ),
    close: vi.fn(async () => {}),
  } satisfies PdfDocumentSource;
}
const limits = { perFile: 10, total: 15 };

it('rejects an oversized native image before reading and closes all grants', async () => {
  const a = source(11),
    b = source(1);
  await expect(
    imageFiles([a, b], testJobContext(), limits),
  ).rejects.toMatchObject({ code: 'resource-limit' });
  expect(a.readRange).not.toHaveBeenCalled();
  expect(b.readRange).not.toHaveBeenCalled();
  expect(a.close).toHaveBeenCalledOnce();
  expect(b.close).toHaveBeenCalledOnce();
});

it('rejects an aggregate over the admission budget before reading', async () => {
  const a = source(8),
    b = source(8);
  await expect(
    imageFiles([a, b], testJobContext(), limits),
  ).rejects.toMatchObject({ code: 'resource-limit' });
  expect(a.readRange).not.toHaveBeenCalled();
  expect(b.readRange).not.toHaveBeenCalled();
  expect(a.close).toHaveBeenCalledOnce();
  expect(b.close).toHaveBeenCalledOnce();
});

it('rejects multiple images for a single-object picker before reading', async () => {
  const a = source(3),
    b = source(4);
  await expect(
    imageFiles([a, b], testJobContext(), { ...limits, maxFiles: 1 }),
  ).rejects.toMatchObject({ code: 'resource-limit' });
  expect(a.readRange).not.toHaveBeenCalled();
  expect(b.readRange).not.toHaveBeenCalled();
  expect(a.close).toHaveBeenCalledOnce();
  expect(b.close).toHaveBeenCalledOnce();
});

it('closes grants without reading when cancelled before admission', async () => {
  const a = source(5),
    abort = new AbortController();
  abort.abort();
  await expect(
    imageFiles([a], testJobContext(abort.signal), limits),
  ).rejects.toThrow();
  expect(a.readRange).not.toHaveBeenCalled();
  expect(a.close).toHaveBeenCalledOnce();
});

it('reads admitted images and closes their grants', async () => {
  const a = source(5),
    b = source(6);
  const files = await imageFiles([a, b], testJobContext(), limits);
  expect(files.map((f) => f.size)).toEqual([5, 6]);
  expect(a.readRange).toHaveBeenCalledOnce();
  expect(b.readRange).toHaveBeenCalledOnce();
  expect(a.close).toHaveBeenCalledOnce();
  expect(b.close).toHaveBeenCalledOnce();
});
