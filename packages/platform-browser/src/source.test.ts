import { expect, it } from 'vitest';
import { BrowserFileSource } from './index';
const context = () => ({
  signal: new AbortController().signal,
  budget: { maxMemoryBytes: 8, maxConcurrency: 1, maxQueuedJobs: 1 },
});
it('reads only requested ranges and releases file ownership', async () => {
  const source = new BrowserFileSource(
    new File(['abcdefghij'], 'sample.pdf', { type: 'text/plain' }),
  );
  expect(
    new TextDecoder().decode(await source.readRange(2, 4, context())),
  ).toBe('cdef');
  await expect(source.readRange(0, 9, context())).rejects.toMatchObject({
    code: 'resource-limit',
  });
  await expect(source.readRange(-1, 1, context())).rejects.toMatchObject({
    code: 'resource-limit',
  });
  await source.close();
  await expect(source.readRange(0, 1, context())).rejects.toMatchObject({
    code: 'file-read',
  });
});
