import { afterEach, expect, it, vi } from 'vitest';
import { LocalTextEditor } from '../../packages/mutation/src/text-session';
import { defaultTextStyle } from '@pdf/pdf-core';
class WorkerProbe {
  static instances: WorkerProbe[] = [];
  onmessage?: (event: { data: unknown }) => void;
  onerror?: (event: { preventDefault(): void }) => void;
  onmessageerror?: () => void;
  terminated = false;
  messages: unknown[] = [];
  constructor() {
    WorkerProbe.instances.push(this);
  }
  postMessage(value: unknown) {
    this.messages.push(value);
  }
  terminate() {
    this.terminated = true;
  }
  complete() {
    this.onmessage?.({
      data: {
        layout: { lines: [], height: 20, path: 'M0 0', ascent: 16, descent: 4 },
      },
    });
  }
}
const box = { text: 'Test', style: defaultTextStyle, width: 200, height: 60 };
const context = (signal: AbortSignal) => ({
  signal,
  budget: {
    maxMemoryBytes: 4 * 1024 * 1024,
    maxConcurrency: 1,
    maxQueuedJobs: 16,
  },
});
afterEach(() => {
  vi.unstubAllGlobals();
  WorkerProbe.instances = [];
});
function setup() {
  vi.stubGlobal('Worker', WorkerProbe);
  vi.stubGlobal('document', { fonts: { delete: vi.fn() } });
  return new LocalTextEditor();
}
it('active cancellation terminates layout parsing, starts next job, and disposal rejects queued work', async () => {
  const editor = setup(),
    a = new AbortController(),
    b = new AbortController();
  const first = editor.layout(box, context(a.signal));
  const cancelled = expect(first).rejects.toMatchObject({ code: 'cancelled' });
  const second = editor.layout({ ...box, text: 'Next' }, context(b.signal));
  expect(WorkerProbe.instances).toHaveLength(1);
  expect(WorkerProbe.instances[0]!.messages).toHaveLength(1);
  a.abort();
  await cancelled;
  expect(WorkerProbe.instances[0]!.terminated).toBe(true);
  expect(WorkerProbe.instances).toHaveLength(2);
  WorkerProbe.instances[1]!.complete();
  await expect(second).resolves.toMatchObject({ height: 20 });
  const third = editor.layout({ ...box, text: 'Pending' }, context(b.signal));
  const pending = expect(third).rejects.toMatchObject({ code: 'cancelled' });
  editor.dispose();
  await pending;
  expect(WorkerProbe.instances[1]!.terminated).toBe(true);
});
it('same layout is reused across placement changes and overflow remains bounded/recoverable', async () => {
  const editor = setup(),
    controller = new AbortController();
  const first = editor.layout(box, context(controller.signal));
  WorkerProbe.instances[0]!.complete();
  await first;
  await editor.layout({ ...box }, context(controller.signal));
  expect(WorkerProbe.instances[0]!.messages).toHaveLength(1);
  const jobs = Array.from({ length: 17 }, (_, i) =>
    editor.layout({ ...box, text: String(i) }, context(controller.signal)),
  );
  const results = Promise.allSettled(jobs);
  await expect(
    editor.layout({ ...box, text: 'overflow' }, context(controller.signal)),
  ).rejects.toMatchObject({ code: 'memory-pressure' });
  controller.abort();
  expect((await results).every((v) => v.status === 'rejected')).toBe(true);
  editor.dispose();
});
it('Worker startup failure settles promptly and the next request can retry', async () => {
  const editor = setup(),
    controller = new AbortController();
  vi.stubGlobal(
    'Worker',
    class {
      constructor() {
        throw new Error('Unavailable');
      }
    },
  );
  await expect(
    editor.layout(box, context(controller.signal)),
  ).rejects.toMatchObject({ code: 'unsupported-feature' });
  vi.stubGlobal('Worker', WorkerProbe);
  const retry = editor.layout(box, context(controller.signal));
  WorkerProbe.instances[0]!.complete();
  await expect(retry).resolves.toMatchObject({ height: 20 });
  editor.dispose();
});
