import { describe, expect, it, vi } from 'vitest';
import {
  PdfError,
  MutationError,
  type PdfMutationEngine,
  type PdfDocumentSource,
  type PdfViewerDocument,
  type PdfViewerEngine,
  type DocumentId,
  type PdfLoadEvents,
} from '@pdf/pdf-core';
import {
  ViewerController,
  PageManagementController,
  RenderScheduler,
  clampZoom,
  parsePageInput,
  pageScale,
  isLargeDocument,
  validateMetrics,
  layoutPages,
  pageWindow,
  visibleRange,
  thumbnailRange,
  currentVisiblePage,
  validatePdf,
  viewerPolicy,
} from './index';
const context = () => ({
  signal: new AbortController().signal,
  budget: { maxMemoryBytes: 524288, maxConcurrency: 2, maxQueuedJobs: 32 },
});
function source(content = '%PDF-1.7\nfixture\n%%EOF'): PdfDocumentSource {
  const data = new TextEncoder().encode(content);
  return {
    name: 'local.pdf',
    sizeBytes: data.length,
    readRange: vi.fn(async (offset, length) =>
      data.slice(offset, offset + length),
    ),
    close: vi.fn(async () => {}),
  };
}
const page = { width: 600, height: 800, rotation: 0 };
function fakeEngine(password = false) {
  let events: PdfLoadEvents = {};
  let resolve: (pdf: PdfViewerDocument) => void = () => {};
  const pdf: PdfViewerDocument = {
    id: 'test' as DocumentId,
    pageCount: 3,
    close: vi.fn(async () => {}),
    pageMetrics: vi.fn(async () => page),
    renderPage: vi.fn(() => ({ promise: Promise.resolve(), cancel: vi.fn() })),
  };
  const destroy = vi.fn(async () => {});
  const engine: PdfViewerEngine = {
    id: 'test',
    capabilities: new Set(['render']),
    open: async () => pdf,
    createLoad: (_source, _job, callbacks) => {
      events = callbacks;
      const promise = password
        ? new Promise<PdfViewerDocument>((r) => {
            resolve = r;
            queueMicrotask(() => events.onPassword?.('password-required'));
          })
        : Promise.resolve(pdf);
      return {
        promise,
        destroy,
        submitPassword: (value) => {
          if (value === 'fixture-key-42') resolve(pdf);
          else events.onPassword?.('incorrect-password');
        },
      };
    },
  };
  return { engine, pdf, destroy };
}
const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};
describe('local validation', () => {
  it('checks bytes rather than trusting extension/MIME', async () => {
    const file = source();
    Object.defineProperty(file, 'name', { value: 'document.bin' });
    await expect(validatePdf(file, context())).resolves.toBeUndefined();
  });
  it.each(['', 'not a pdf', '%PDF-9.2\n%%EOF'])(
    'rejects invalid signature %s',
    async (value) => {
      await expect(validatePdf(source(value), context())).rejects.toMatchObject(
        { code: 'invalid-pdf' },
      );
    },
  );
  it('distinguishes truncation and read failure', async () => {
    await expect(
      validatePdf(source('%PDF-1.7\ntruncated'), context()),
    ).rejects.toMatchObject({ code: 'corrupted-pdf' });
    const file = source();
    vi.mocked(file.readRange).mockRejectedValue(new Error('private/path'));
    await expect(validatePdf(file, context())).rejects.toMatchObject({
      code: 'file-read',
      message: 'file-read',
    });
  });
  it('rejects impossible size and cancelled work before reading', async () => {
    const file = source();
    Object.defineProperty(file, 'sizeBytes', {
      value: viewerPolicy.maxFileBytes + 1,
    });
    await expect(validatePdf(file, context())).rejects.toMatchObject({
      code: 'resource-limit',
    });
    expect(file.readRange).not.toHaveBeenCalled();
    const abort = new AbortController();
    abort.abort();
    await expect(
      validatePdf(source(), { ...context(), signal: abort.signal }),
    ).rejects.toMatchObject({ code: 'cancelled' });
  });
});
describe('navigation, zoom and layout', () => {
  it.each(['', 'x', '0', '-1', '1.2', '1e2', '101', 'Infinity'])(
    'rejects unsafe page input %s',
    (value) => expect(parsePageInput(value, 100)).toBeNull(),
  );
  it('accepts integer navigation and constrains zoom', () => {
    expect(parsePageInput(' 42 ', 100)).toBe(42);
    expect(clampZoom(Infinity)).toBe(1);
    expect(clampZoom(0.01)).toBe(0.25);
    expect(clampZoom(100)).toBe(5);
  });
  it('fits mixed page geometries and bounds hostile dimensions', () => {
    expect(pageScale(page, { kind: 'width' }, 640, 500)).toBe(1);
    expect(pageScale(page, { kind: 'page' }, 640, 448)).toBe(0.5);
    expect(() => validateMetrics({ ...page, width: 1e10 })).toThrow(PdfError);
    expect(() => validateMetrics({ ...page, height: NaN })).toThrow(PdfError);
  });
  it('keeps 1000-page scroll geometry exact while bounded views follow viewport', () => {
    const metrics = Array.from({ length: 1000 }, (_, i) =>
      i % 2 ? { width: 800, height: 400, rotation: 90 } : page,
    );
    const layout = layoutPages(
      metrics,
      { kind: 'manual', scale: 1 },
      1000,
      900,
    );
    expect(layout.pages[2]!.top).toBe(20 + 824 + 424);
    const top = layout.pages[800]!.top;
    expect(visibleRange(layout, top, 900).length).toBeLessThanOrEqual(
      viewerPolicy.maxPageViews,
    );
    expect(visibleRange(layout, top, 900).map((x) => x.index)).toContain(800);
    expect(currentVisiblePage(layout, top, 800, 1)).toBe(801);
    expect(thumbnailRange(800 * 156, 900, 1000).length).toBeLessThanOrEqual(
      viewerPolicy.maxThumbnailViews,
    );
  });
  it('keeps stable scroll windows and updates priority at the exact page edge', () => {
    const layout = layoutPages(
      [page, page, page],
      { kind: 'manual', scale: 1 },
      1000,
      600,
    );
    const second = layout.pages[1]!;
    expect(pageWindow(layout, 100, 600)).toEqual(pageWindow(layout, 200, 600));
    expect(pageWindow(layout, second.top - 600, 600).visibleEnd).toBe(1);
    expect(pageWindow(layout, second.top - 599, 600).visibleEnd).toBe(2);
    expect(pageWindow(layout, second.top - 10, 5)).toMatchObject({
      visibleStart: 1,
      visibleEnd: 1,
    });
  });
  it('warns without blocking heavy documents', () => {
    expect(isLargeDocument(1, 1000, { platform: 'web' })).toBe(true);
    expect(
      isLargeDocument(40 * 1024 ** 2, 1, { platform: 'web', memoryGiB: 2 }),
    ).toBe(true);
    expect(isLargeDocument(1024, 2, { platform: 'desktop' })).toBe(false);
  });
});
describe('bounded scheduler', () => {
  it('promotes a pending page without replacing its render ticket', async () => {
    const scheduler = new RenderScheduler(1, 3);
    const order: string[] = [];
    const other = scheduler.schedule(1, async () => {
      order.push('other');
    });
    const promoted = scheduler.schedule(2, async () => {
      order.push('promoted');
    });
    promoted.reprioritize?.(0);
    await Promise.all([other.promise, promoted.promise]);
    expect(order).toEqual(['promoted', 'other']);
    expect(scheduler.counts.peakActive).toBe(1);
    expect(scheduler.counts.cancelled).toBe(0);
  });
  it('starts visible work first when thumbnails are enqueued earlier in the same UI commit', async () => {
    const scheduler = new RenderScheduler(1, 4);
    const order: number[] = [];
    const thumbnail = scheduler.schedule(2, async () => {
      order.push(2);
    });
    const page = scheduler.schedule(0, async () => {
      order.push(0);
    });
    await Promise.all([thumbnail.promise, page.promise]);
    expect(order).toEqual([0, 2]);
  });

  it('prioritizes visible pages and never exceeds concurrency', async () => {
    const scheduler = new RenderScheduler(1, 3);
    const order: number[] = [];
    let release: () => void = () => {};
    const first = scheduler.schedule(
      0,
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    await flush();
    const thumb = scheduler.schedule(2, async () => {
      order.push(2);
    });
    const visible = scheduler.schedule(0, async () => {
      order.push(0);
    });
    release();
    await Promise.all([first.promise, thumb.promise, visible.promise]);
    expect(order).toEqual([0, 2]);
    expect(scheduler.counts.peakActive).toBe(1);
  });
  it('shrinks concurrency under pressure without starting queued work before active buffers settle', async () => {
    const scheduler = new RenderScheduler(2, 4);
    const release: (() => void)[] = [];
    const active = [0, 1].map(() =>
      scheduler.schedule(
        0,
        () => new Promise<void>((resolve) => release.push(resolve)),
      ),
    );
    await flush();
    const order: number[] = [];
    const low = scheduler.schedule(3, async () => {
      order.push(3);
    });
    const visible = scheduler.schedule(0, async () => {
      order.push(0);
    });
    const rejected = expect(low.promise).rejects.toMatchObject({
      code: 'cancelled',
    });
    scheduler.configure(1, 1);
    await rejected;
    expect(scheduler.running).toBe(2);
    expect(scheduler.pending).toBe(1);
    release[0]!();
    await active[0]!.promise;
    await flush();
    expect(order).toEqual([]);
    release[1]!();
    await active[1]!.promise;
    await visible.promise;
    expect(order).toEqual([0]);
    expect(() => scheduler.configure(0, 1)).toThrow();
    scheduler.dispose();
  });
  it('rejects queue overflow and removes cancelled queued work', async () => {
    const scheduler = new RenderScheduler(1, 1);
    let release: () => void = () => {};
    const active = scheduler.schedule(
      0,
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    await flush();
    const queued = scheduler.schedule(1, async () => {});
    const cancelled = expect(queued.promise).rejects.toMatchObject({
      code: 'cancelled',
    });
    const overflow = scheduler.schedule(1, async () => {});
    await expect(overflow.promise).rejects.toMatchObject({
      code: 'resource-limit',
    });
    queued.cancel();
    await cancelled;
    expect(scheduler.pending).toBe(0);
    release();
    await active.promise;
  });
  it('keeps cancelled running work in its slot until renderer settlement', async () => {
    const scheduler = new RenderScheduler(1, 2);
    let release: () => void = () => {};
    const active = scheduler.schedule(
      0,
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const rejection = expect(active.promise).rejects.toMatchObject({
      code: 'cancelled',
    });
    await flush();
    active.cancel();
    expect(scheduler.running).toBe(1);
    const next = vi.fn(async () => {});
    const queued = scheduler.schedule(0, next);
    await flush();
    expect(next).not.toHaveBeenCalled();
    release();
    await rejection;
    await queued.promise;
    expect(scheduler.counts.peakActive).toBe(1);
  });
});
describe('controller ownership and state', () => {
  it('loads, navigates, zooms, replaces and resets with deterministic cleanup', async () => {
    const backend = fakeEngine();
    const controller = new ViewerController(async () => backend.engine, {
      platform: 'web',
    });
    const a = source();
    await controller.open(a);
    expect(controller.getSnapshot().phase).toBe('ready');
    expect(controller.getSnapshot().pages).toHaveLength(3);
    controller.navigate(99);
    expect(controller.getSnapshot().currentPage).toBe(3);
    controller.setZoom({ kind: 'manual', scale: 9 });
    expect(controller.getSnapshot().zoom).toEqual({ kind: 'manual', scale: 5 });
    const b = source();
    await controller.open(b);
    expect(a.close).toHaveBeenCalled();
    expect(backend.destroy).toHaveBeenCalled();
    expect(controller.getSnapshot()).toMatchObject({
      currentPage: 1,
      error: null,
      zoom: { kind: 'width' },
    });
    await controller.close();
    expect(b.close).toHaveBeenCalled();
    expect(controller.getSnapshot()).toMatchObject({
      phase: 'idle',
      pages: [],
      name: '',
    });
  });
  it('keeps late completion from an old document out of the new state', async () => {
    const backend = fakeEngine();
    let resolveEngine: (engine: PdfViewerEngine) => void = () => {};
    const delayed = new Promise<PdfViewerEngine>((r) => {
      resolveEngine = r;
    });
    let calls = 0;
    const controller = new ViewerController(
      () => (++calls === 1 ? delayed : Promise.resolve(backend.engine)),
      { platform: 'web' },
    );
    const a = source();
    const first = controller.open(a);
    await flush();
    const b = source();
    await controller.open(b);
    resolveEngine(backend.engine);
    await first;
    expect(controller.getSnapshot().phase).toBe('ready');
    expect(a.close).toHaveBeenCalled();
    await controller.close();
  });
  it('supports required, incorrect, retry, unlock without storing password', async () => {
    const backend = fakeEngine(true);
    const controller = new ViewerController(async () => backend.engine, {
      platform: 'web',
    });
    const loading = controller.open(source());
    await flush();
    expect(controller.getSnapshot().phase).toBe('password');
    controller.submitPassword('wrong');
    expect(controller.getSnapshot().passwordReason).toBe('incorrect-password');
    controller.submitPassword('fixture-key-42');
    await loading;
    expect(controller.getSnapshot().phase).toBe('ready');
    expect(JSON.stringify(controller.getSnapshot())).not.toContain(
      'fixture-key-42',
    );
    await controller.close();
  });
  it('reports safe errors and closes invalid sources', async () => {
    const backend = fakeEngine();
    const factory = vi.fn(async () => backend.engine);
    const controller = new ViewerController(factory, { platform: 'web' });
    const invalid = source('not a PDF');
    await controller.open(invalid);
    expect(factory).not.toHaveBeenCalled();
    expect(invalid.close).toHaveBeenCalled();
    expect(controller.getSnapshot()).toMatchObject({
      phase: 'error',
      error: 'invalid-pdf',
    });
  });
  it('rejects absurd page counts and releases the worker task', async () => {
    const backend = fakeEngine();
    Object.defineProperty(backend.pdf, 'pageCount', { value: 1_000_000 });
    const controller = new ViewerController(async () => backend.engine, {
      platform: 'web',
    });
    await controller.open(source());
    expect(controller.getSnapshot().error).toBe('resource-limit');
    expect(backend.destroy).toHaveBeenCalled();
  });
  it('settles a stalled backend factory at the load deadline and releases its source', async () => {
    vi.useFakeTimers();
    try {
      const controller = new ViewerController(() => new Promise(() => {}), {
        platform: 'web',
      });
      const file = source();
      const pending = controller.open(file);
      await flush();
      await vi.advanceTimersByTimeAsync(viewerPolicy.loadTimeoutMs + 1);
      await pending;
      expect(controller.getSnapshot()).toMatchObject({
        phase: 'error',
        error: 'resource-limit',
      });
      expect(file.close).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('page management orchestration and viewer mapping', () => {
  it('maps logical pages to original render indices and composes rotated dimensions', async () => {
    const fake = fakeEngine();
    const viewer = new ViewerController(async () => fake.engine, {
      platform: 'web',
    });
    await viewer.open(source());
    viewer.editor.select(0);
    viewer.editor.apply({ kind: 'reorder', before: 3 });
    expect(viewer.getSnapshot().currentPage).toBe(3);
    viewer.editor.apply({ kind: 'rotate', degrees: 90 });
    expect(viewer.getSnapshot().pages[2]).toEqual({
      width: 800,
      height: 600,
      rotation: 90,
    });
    await viewer.render(2, {} as HTMLCanvasElement, 1, 1, 'page', 0).promise;
    expect(fake.pdf.renderPage).toHaveBeenCalledWith(
      expect.objectContaining({ pageIndex: 0, rotation: 90 }),
      expect.anything(),
    );
    viewer.editor.undo();
    expect(viewer.getSnapshot().pages[2]).toEqual(page);
    await viewer.close();
    expect(viewer.editor.getSnapshot().pages).toEqual([]);
  });
  it('checks capability, exports a snapshot and only full successful save clears dirty', async () => {
    const fake = fakeEngine(),
      viewer = new ViewerController(async () => fake.engine, {
        platform: 'web',
      });
    const mutation: PdfMutationEngine = {
      inspect: vi.fn(async () => ({ pageCount: 3 })),
      export: vi.fn(async (_source, pages, _context, progress) => {
        progress(1);
        return new Uint8Array([pages.length]);
      }),
    };
    const save = vi.fn(async () => {});
    const manager = new PageManagementController(viewer, async () => mutation, {
      save,
    });
    const stop = manager.start();
    await viewer.open(source());
    await flush();
    expect(manager.getSnapshot().phase).toBe('ready');
    viewer.editor.select(0);
    manager.apply({ kind: 'duplicate' });
    expect(viewer.editor.getSnapshot().dirty).toBe(true);
    expect(await manager.export(true, 'Save')).toBe(true);
    expect(viewer.editor.getSnapshot().dirty).toBe(true);
    expect(save).toHaveBeenCalledWith(
      new Uint8Array([1]),
      'local-pages-2.pdf',
      'Save',
      expect.anything(),
    );
    expect(await manager.export(false, 'Save')).toBe(true);
    expect(viewer.editor.getSnapshot().dirty).toBe(false);
    manager.undo();
    expect(viewer.editor.getSnapshot().dirty).toBe(true);
    manager.redo();
    expect(viewer.editor.getSnapshot().dirty).toBe(false);
    stop();
    await viewer.close();
  });
  it('keeps view and original intact on unsupported inspection and storage errors', async () => {
    const fake = fakeEngine(),
      viewer = new ViewerController(async () => fake.engine, {
        platform: 'desktop',
      });
    const mutation: PdfMutationEngine = {
      inspect: vi.fn(async () => {
        throw new MutationError('encrypted');
      }),
      export: vi.fn(async () => new Uint8Array([1])),
    };
    const save = vi.fn(async () => {
      throw new MutationError('storage-full');
    });
    const manager = new PageManagementController(viewer, async () => mutation, {
      save,
    });
    const stop = manager.start();
    await viewer.open(source());
    await flush();
    expect(manager.getSnapshot()).toMatchObject({
      phase: 'unavailable',
      error: 'encrypted',
    });
    viewer.editor.select(0);
    manager.apply({ kind: 'delete' });
    expect(viewer.editor.getSnapshot().pages).toHaveLength(3);
    expect(viewer.getSnapshot().phase).toBe('ready');
    expect(await manager.export(false, 'Save')).toBe(false);
    vi.mocked(mutation.inspect).mockResolvedValue({ pageCount: 3 });
    await viewer.open(source());
    await flush();
    viewer.editor.select(0);
    manager.apply({ kind: 'rotate', degrees: 90 });
    expect(await manager.export(false, 'Save')).toBe(false);
    expect(manager.getSnapshot().error).toBe('storage-full');
    expect(viewer.editor.getSnapshot().dirty).toBe(true);
    stop();
    await viewer.close();
  });
  it('cancels pending export and prevents a late output from being saved after replacement', async () => {
    const fake = fakeEngine(),
      viewer = new ViewerController(async () => fake.engine, {
        platform: 'web',
      });
    let release: () => void = () => {};
    let signal: AbortSignal | undefined;
    const mutation: PdfMutationEngine = {
      inspect: async () => ({ pageCount: 3 }),
      export: async (_source, _pages, context) => {
        signal = context.signal;
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return new Uint8Array([1]);
      },
    };
    const save = vi.fn(async () => {});
    const manager = new PageManagementController(viewer, async () => mutation, {
      save,
    });
    const stop = manager.start();
    await viewer.open(source());
    await flush();
    const exporting = manager.export(false, 'Save');
    await flush();
    manager.cancel();
    expect(await exporting).toBe(false);
    expect(signal?.aborted).toBe(true);
    release();
    await flush();
    expect(save).not.toHaveBeenCalled();
    expect(manager.getSnapshot().error).toBe('cancelled');
    stop();
    await viewer.close();
  });
});
