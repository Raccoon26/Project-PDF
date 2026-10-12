import { afterEach, expect, it, vi } from 'vitest';
import type { JobContext } from '@pdf/core';
import type { PdfDocumentSource } from '@pdf/pdf-core';
import type { WorkerOutput } from './protocol';
import { WorkerMutationEngine } from './index';
class FakeWorker {
  static instances: FakeWorker[] = [];
  onmessage: ((event: MessageEvent<WorkerOutput>) => void) | null = null;
  onerror: ((event: { preventDefault: () => void }) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  postMessage = vi.fn();
  terminate = vi.fn();
  constructor() {
    FakeWorker.instances.push(this);
  }
  send(data: WorkerOutput) {
    this.onmessage?.({ data } as MessageEvent<WorkerOutput>);
  }
}
function setup() {
  vi.stubGlobal('Worker', FakeWorker);
  const abort = new AbortController();
  const context: JobContext = {
    signal: abort.signal,
    budget: { maxMemoryBytes: 524288, maxConcurrency: 2, maxQueuedJobs: 32 },
  };
  const source: PdfDocumentSource = {
    name: 'private.pdf',
    sizeBytes: 4,
    readRange: vi.fn(async () => new Uint8Array([1, 2, 3, 4])),
    close: vi.fn(async () => {}),
  };
  return { abort, context, source, engine: new WorkerMutationEngine() };
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  FakeWorker.instances = [];
});
it('transfers bounded reads and always terminates completed workers', async () => {
  const { source, context, engine } = setup();
  const result = engine.inspect(source, context);
  const worker = FakeWorker.instances[0]!;
  worker.send({ kind: 'read', offset: 0, length: 4 });
  await Promise.resolve();
  expect(source.readRange).toHaveBeenCalledWith(0, 4, context);
  expect(worker.postMessage).toHaveBeenLastCalledWith(
    expect.objectContaining({ kind: 'chunk' }),
    [expect.any(ArrayBuffer)],
  );
  worker.send({ kind: 'inspection', pageCount: 1, fingerprint: 'hash' });
  expect(await result).toEqual({ pageCount: 1 });
  expect(worker.terminate).toHaveBeenCalledOnce();
  const exported = engine.export(
    source,
    [{ kind: 'source', id: '1', sourceIndex: 0, rotation: 0 }],
    context,
    () => {},
  );
  const output = FakeWorker.instances[1]!;
  expect(output.postMessage).toHaveBeenCalledWith(
    expect.objectContaining({ fingerprint: 'hash' }),
    [],
  );
  output.send({ kind: 'result', bytes: new Uint8Array([5]) });
  expect(await exported).toEqual(new Uint8Array([5]));
  expect(output.terminate).toHaveBeenCalledOnce();
});
it('cancels without starting or leaking workers and never closes the viewer-owned source', async () => {
  const { source, context, engine, abort } = setup();
  const result = engine.inspect(source, context);
  const worker = FakeWorker.instances[0]!;
  abort.abort();
  await expect(result).rejects.toMatchObject({ code: 'cancelled' });
  expect(worker.terminate).toHaveBeenCalledOnce();
  expect(source.close).not.toHaveBeenCalled();
  await expect(engine.inspect(source, context)).rejects.toMatchObject({
    code: 'cancelled',
  });
  expect(FakeWorker.instances).toHaveLength(1);
});
it('reports parse errors, crash, timeout and refuses over-budget or uninspected export', async () => {
  const { source, context, engine } = setup();
  let result = engine.inspect(source, context);
  FakeWorker.instances[0]!.send({ kind: 'error', code: 'unsupported-feature' });
  await expect(result).rejects.toMatchObject({ code: 'unsupported-feature' });
  result = engine.inspect(source, context);
  FakeWorker.instances[1]!.onerror?.({ preventDefault: () => {} });
  await expect(result).rejects.toMatchObject({ code: 'export-failed' });
  vi.useFakeTimers();
  result = engine.inspect(source, context);
  const assertion = expect(result).rejects.toMatchObject({
    code: 'memory-pressure',
  });
  await vi.advanceTimersByTimeAsync(120000);
  await assertion;
  expect(
    FakeWorker.instances.every((w) => w.terminate.mock.calls.length === 1),
  ).toBe(true);
  await expect(
    engine.inspect({ ...source, sizeBytes: 65 * 1024 * 1024 }, context),
  ).rejects.toMatchObject({ code: 'memory-pressure' });
  await expect(
    engine.export(source, [], context, () => {}),
  ).rejects.toMatchObject({ code: 'invalid-operation' });
});
