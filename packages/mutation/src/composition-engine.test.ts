import { afterEach, describe, expect, it, vi } from 'vitest';
import { PDFDocument, PDFName } from 'pdf-lib';
import type { JobContext } from '@pdf/core';
import {
  MutationError,
  type CompositionSource,
  type OutputPlan,
  type PdfDocumentSource,
} from '@pdf/pdf-core';
import { WorkerCompositionEngine } from './composition-engine';
import { CompositionSession } from './composition-session';
import type {
  CompositionInput,
  CompositionOutput,
} from './composition-protocol';

/** Actual parser/serializer on an asynchronous Worker-shaped port; browser tests cover real isolation. */
class LocalWorker {
  static instances: LocalWorker[] = [];
  onmessage: ((event: MessageEvent<CompositionOutput>) => void) | null = null;
  onerror: ((event: { preventDefault(): void }) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  received: CompositionInput[] = [];
  sent: CompositionOutput['kind'][] = [];
  stopped = false;
  session = new CompositionSession((message, transfer = []) => {
    const cloned = structuredClone(message, { transfer });
    this.sent.push(message.kind);
    setTimeout(() => {
      if (!this.stopped) this.emit(cloned);
    }, 0);
  });
  constructor() {
    LocalWorker.instances.push(this);
  }
  postMessage(message: CompositionInput, transfer: Transferable[] = []) {
    const cloned = structuredClone(message, { transfer });
    this.received.push(cloned);
    setTimeout(() => {
      if (!this.stopped) void this.session.receive(cloned);
    }, 0);
  }
  emit(data: CompositionOutput) {
    this.onmessage?.({ data } as MessageEvent<CompositionOutput>);
  }
  terminate = vi.fn(() => {
    this.stopped = true;
  });
}
function context(abort = new AbortController()): JobContext {
  return {
    signal: abort.signal,
    budget: {
      maxMemoryBytes: 64 * 1024 * 1024,
      maxConcurrency: 1,
      maxQueuedJobs: 4,
    },
  };
}
async function source(name: string, text: string): Promise<PdfDocumentSource> {
  const pdf = await PDFDocument.create();
  pdf.addPage().drawText(text);
  const bytes = await pdf.save();
  return {
    name,
    sizeBytes: bytes.length,
    readRange: vi.fn(async (offset, length) =>
      bytes.slice(offset, offset + length),
    ),
    close: vi.fn(async () => {}),
  };
}
function plan(id: string, index = 0): OutputPlan {
  return {
    name: `part-${index}.pdf`,
    pages: [
      {
        kind: 'source',
        id: `${id}:0`,
        sourceId: id,
        sourceIndex: 0,
        rotation: 0,
      },
    ],
  };
}
function setup() {
  vi.stubGlobal('Worker', LocalWorker);
  return new WorkerCompositionEngine();
}
afterEach(() => {
  vi.unstubAllGlobals();
  LocalWorker.instances = [];
});

describe('composition Worker lifecycle with real PDF serialization', () => {
  it('inspects sources, merges/reopens exact source order and terminates every Worker', async () => {
    const engine = setup(),
      a = await source('a.pdf', 'A'),
      b = await source('b.pdf', 'B'),
      ctx = context();
    expect((await engine.inspect(a, ctx)).pageCount).toBe(1);
    await engine.inspect(b, ctx);
    const output: OutputPlan = {
      name: 'merged.pdf',
      pages: [...plan('b').pages, ...plan('a').pages],
    };
    const results: Uint8Array[] = [];
    const warnings = await engine.compose(
      [
        { id: 'a', source: a },
        { id: 'b', source: b },
      ],
      [output],
      ctx,
      async (_, bytes) => {
        results.push(bytes);
      },
      () => {},
    );
    expect(warnings).toContain('merge-metadata');
    expect((await PDFDocument.load(results[0]!)).getPageCount()).toBe(2);
    expect(
      LocalWorker.instances.every(
        (worker) => worker.terminate.mock.calls.length === 1,
      ),
    ).toBe(true);
    expect(a.close).not.toHaveBeenCalled();
  });
  it('waits for sink acknowledgment before generating the next Split output', async () => {
    const engine = setup(),
      a = await source('a.pdf', 'A'),
      ctx = context();
    await engine.inspect(a, ctx);
    let release!: () => void;
    const waiting = new Promise<void>((resolve) => {
      release = resolve;
    });
    const sink = vi.fn(async () => {
      await waiting;
    });
    const result = engine.compose(
      [{ id: 'a', source: a }],
      [plan('a'), plan('a', 1)],
      ctx,
      sink,
      () => {},
    );
    await vi.waitFor(() => expect(sink).toHaveBeenCalledTimes(1));
    const worker = LocalWorker.instances.at(-1)!;
    expect(worker.sent.filter((kind) => kind === 'output')).toHaveLength(1);
    expect(
      worker.received.filter((message) => message.kind === 'ack'),
    ).toHaveLength(0);
    release();
    await result;
    expect(sink).toHaveBeenCalledTimes(2);
    expect(
      worker.received.filter((message) => message.kind === 'ack'),
    ).toHaveLength(2);
  });
  it('refuses a changed source after inspection without invoking the sink', async () => {
    const engine = setup(),
      a = await source('a.pdf', 'A'),
      ctx = context();
    await engine.inspect(a, ctx);
    vi.mocked(a.readRange).mockImplementation(
      async (_, length) => new Uint8Array(length),
    );
    const sink = vi.fn();
    await expect(
      engine.compose(
        [{ id: 'a', source: a }],
        [plan('a')],
        ctx,
        sink,
        () => {},
      ),
    ).rejects.toMatchObject({ code: 'invalid-pdf' });
    expect(sink).not.toHaveBeenCalled();
  });
  it('propagates typed safety reasons without private field values', async () => {
    const engine = setup(),
      pdf = await PDFDocument.create();
    pdf.addPage();
    pdf.catalog.set(PDFName.of('StructTreeRoot'), pdf.context.obj({}));
    const bytes = await pdf.save();
    await expect(
      engine.inspect(
        {
          name: 'private.pdf',
          sizeBytes: bytes.length,
          readRange: async (offset, length) =>
            bytes.slice(offset, offset + length),
          close: async () => {},
        },
        context(),
      ),
    ).rejects.toMatchObject({
      code: 'unsupported-feature',
      reason: 'tagged',
      message: 'unsupported-feature',
    });
  });
  it('cancels a pending output handoff and never acknowledges a late sink completion', async () => {
    const engine = setup(),
      a = await source('a.pdf', 'A'),
      abort = new AbortController(),
      ctx = context(abort);
    await engine.inspect(a, ctx);
    let release!: () => void;
    const sink = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const result = engine.compose(
      [{ id: 'a', source: a }],
      [plan('a')],
      ctx,
      sink,
      () => {},
    );
    const rejection = expect(result).rejects.toMatchObject({
      code: 'cancelled',
    });
    await vi.waitFor(() => expect(sink).toHaveBeenCalledOnce());
    const worker = LocalWorker.instances.at(-1)!;
    abort.abort();
    await rejection;
    release();
    await Promise.resolve();
    await Promise.resolve();
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(worker.received.some((message) => message.kind === 'ack')).toBe(
      false,
    );
  });
  it('preserves filesystem failures and releases the Worker instead of reporting success', async () => {
    const engine = setup(),
      a = await source('a.pdf', 'A'),
      ctx = context();
    await engine.inspect(a, ctx);
    await expect(
      engine.compose(
        [{ id: 'a', source: a }],
        [plan('a')],
        ctx,
        async () => {
          throw new MutationError('storage-full');
        },
        () => {},
      ),
    ).rejects.toMatchObject({ code: 'storage-full' });
    expect(LocalWorker.instances.at(-1)!.terminate).toHaveBeenCalledOnce();
  });
  it('rejects uninspected inputs, aggregate limits and colliding names before allocation', async () => {
    const engine = setup(),
      a = await source('a.pdf', 'A'),
      ctx = context(),
      sources: CompositionSource[] = [{ id: 'a', source: a }];
    await expect(
      engine.compose(
        sources,
        [plan('a')],
        ctx,
        async () => {},
        () => {},
      ),
    ).rejects.toMatchObject({ code: 'invalid-operation' });
    expect(LocalWorker.instances).toHaveLength(0);
    await engine.inspect(a, ctx);
    await expect(
      engine.compose(
        sources,
        [plan('a'), plan('a')],
        ctx,
        async () => {},
        () => {},
      ),
    ).rejects.toMatchObject({ code: 'invalid-operation' });
    await expect(
      engine.inspect({ ...a, sizeBytes: 65 * 1024 * 1024 }, ctx),
    ).rejects.toMatchObject({ code: 'memory-pressure' });
    expect(LocalWorker.instances).toHaveLength(1);
  });
  it('rejects premature completion and invalid read ranges', async () => {
    const engine = setup(),
      a = await source('a.pdf', 'A');
    const result = engine.inspect(a, context());
    LocalWorker.instances
      .at(-1)!
      .emit({ kind: 'read', sourceIndex: 0, offset: 1, length: a.sizeBytes });
    await expect(result).rejects.toMatchObject({ code: 'invalid-output' });
    const second = engine.inspect(a, context());
    LocalWorker.instances.at(-1)!.emit({ kind: 'done', warnings: [] });
    await expect(second).rejects.toMatchObject({ code: 'invalid-output' });
  });
  it('rejects truncated reads and cleans up', async () => {
    const engine = setup(),
      a = await source('a.pdf', 'A');
    vi.mocked(a.readRange).mockResolvedValue(new Uint8Array(1));
    await expect(engine.inspect(a, context())).rejects.toMatchObject({
      code: 'invalid-pdf',
    });
    expect(LocalWorker.instances.at(-1)!.terminate).toHaveBeenCalledOnce();
  });
});
