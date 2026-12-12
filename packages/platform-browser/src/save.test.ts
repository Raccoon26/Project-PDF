import { afterEach, expect, it, vi } from 'vitest';
import { performancePolicy } from '@pdf/core';
import { downloadBlob } from './save';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('acknowledges download initiation while keeping the navigation URL alive', async () => {
  vi.useFakeTimers();
  const href = 'blob:pdfneko-download';
  vi.spyOn(URL, 'createObjectURL').mockReturnValue(href);
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  const anchor = { href: '', download: '', click: vi.fn(), remove: vi.fn() };
  vi.stubGlobal('document', {
    createElement: vi.fn(() => anchor),
    body: { append: vi.fn() },
  });
  const completed = vi.fn();
  const download = downloadBlob(new Blob(['test']), 'example.pdf', {
    signal: new AbortController().signal,
    budget: performancePolicy({}),
  }).then(completed);
  await Promise.resolve();

  expect(anchor.href).toBe(href);
  expect(anchor.download).toBe('example.pdf');
  expect(anchor.click).toHaveBeenCalledOnce();
  expect(anchor.remove).toHaveBeenCalledOnce();
  expect(completed).toHaveBeenCalledOnce();
  expect(revoke).not.toHaveBeenCalled();

  await vi.runAllTimersAsync();
  await download;
  expect(revoke).toHaveBeenCalledExactlyOnceWith(href);
});
