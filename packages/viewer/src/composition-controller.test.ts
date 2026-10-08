import { describe, expect, it, vi } from 'vitest';
import {
  CompatibilityError,
  MutationError,
  type PdfBatchSaveTarget,
  type PdfCompositionEngine,
  type PdfDocumentSource,
  type PdfOutputBatch,
  type OutputPlan,
} from '@pdf/pdf-core';
import { CompositionController } from './composition-controller';
function source(name = 'report.pdf', sizeBytes = 10): PdfDocumentSource {
  return {
    name,
    sizeBytes,
    readRange: vi.fn(async () => new Uint8Array(sizeBytes)),
    close: vi.fn(async () => {}),
  };
}
function setup() {
  const batch: PdfOutputBatch = {
    write: vi.fn(async () => {}),
    commit: vi.fn(async () => {}),
    abort: vi.fn(async () => {}),
  };
  const target: PdfBatchSaveTarget = { begin: vi.fn(async () => batch) };
  const engine: PdfCompositionEngine = {
    inspect: vi.fn(async () => ({ pageCount: 2 })),
    compose: vi.fn(async (_sources, outputs, _context, consume) => {
      for (const output of outputs)
        await consume(output, new Uint8Array([1, 2, 3]));
      return [];
    }),
  };
  const controller = new CompositionController(engine, target);
  const outputs = (): OutputPlan[] => [
    { name: 'merged.pdf', pages: controller.getSnapshot().plan.pages },
  ];
  return { controller, engine, target, batch, outputs };
}
describe('composition ownership and output transactions', () => {
  it('keeps duplicate filenames independent and supports source/page reorder and removal', async () => {
    const { controller } = setup(),
      a = source(),
      b = source();
    await controller.add([a, b]);
    const initial = controller.getSnapshot().plan;
    expect(initial.sources[0]!.id).not.toBe(initial.sources[1]!.id);
    controller.reorderPages([initial.pages[2]!.id], 1);
    expect(controller.getSnapshot().plan.pages.map((p) => p.sourceId)).toEqual([
      initial.sources[0]!.id,
      initial.sources[1]!.id,
      initial.sources[0]!.id,
      initial.sources[1]!.id,
    ]);
    controller.removePages([initial.pages[0]!.id]);
    controller.reorderSource(initial.sources[1]!.id, 0);
    expect(controller.getSnapshot().plan.pages[0]!.sourceId).toBe(
      initial.sources[1]!.id,
    );
    await controller.removeSource(initial.sources[0]!.id);
    expect(a.close).toHaveBeenCalledOnce();
    expect(b.close).not.toHaveBeenCalled();
    await controller.dispose();
    expect(b.close).toHaveBeenCalledOnce();
  });
  it('classifies a mixed intake safely, releases rejected files, and keeps supported sources usable', async () => {
    const { controller, engine } = setup(),
      a = source(),
      bad = source('signed.pdf');
    vi.mocked(engine.inspect)
      .mockResolvedValueOnce({ pageCount: 2 })
      .mockRejectedValueOnce(new CompatibilityError('signature-signed'));
    await controller.add([a, bad]);
    expect(controller.getSnapshot().issues).toEqual([
      {
        name: 'signed.pdf',
        code: 'unsupported-feature',
        reason: 'signature-signed',
      },
    ]);
    expect(controller.getSnapshot().plan.sources).toHaveLength(1);
    expect(bad.close).toHaveBeenCalledOnce();
    expect(a.close).not.toHaveBeenCalled();
    await controller.dispose();
  });
  it('rejects aggregate limits before inspection and releases transferred sources', async () => {
    const { controller, engine } = setup(),
      a = source('a', 40 * 1024 * 1024),
      b = source('b', 40 * 1024 * 1024);
    await controller.add([a, b]);
    expect(engine.inspect).not.toHaveBeenCalled();
    expect(a.close).toHaveBeenCalledOnce();
    expect(b.close).toHaveBeenCalledOnce();
    expect(controller.getSnapshot().error).toBe('memory-pressure');
  });
  it('does not report saved until all outputs validate, write and commit', async () => {
    const { controller, target, batch, outputs } = setup();
    await controller.add([source()]);
    let commit!: () => void;
    vi.mocked(batch.commit).mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          commit = resolve;
        }),
    );
    const saving = controller.export(outputs(), 'Save', 'merged.zip');
    await vi.waitFor(() => expect(batch.commit).toHaveBeenCalledOnce());
    expect(controller.getSnapshot()).toMatchObject({
      phase: 'exporting',
      saved: false,
      dirty: true,
    });
    expect(target.begin).toHaveBeenCalledWith(
      ['merged.pdf'],
      'Save',
      'merged.zip',
      expect.anything(),
    );
    commit();
    expect(await saving).toBe(true);
    expect(controller.getSnapshot()).toMatchObject({
      phase: 'ready',
      saved: true,
      dirty: false,
    });
    expect(batch.abort).not.toHaveBeenCalled();
    await controller.dispose();
  });
  it.each(['write', 'commit'] as const)(
    'rolls back %s failure and retains unsaved state',
    async (method) => {
      const { controller, batch, outputs } = setup();
      await controller.add([source()]);
      vi.mocked(batch[method]).mockRejectedValue(
        new MutationError('storage-full'),
      );
      expect(await controller.export(outputs(), 'Save', 'parts.zip')).toBe(
        false,
      );
      expect(batch.abort).toHaveBeenCalledOnce();
      expect(controller.getSnapshot()).toMatchObject({
        error: 'storage-full',
        saved: false,
        dirty: true,
        phase: 'ready',
      });
      await controller.dispose();
    },
  );
  it('cancels intake and closes current and unread source handles without retaining partial failures', async () => {
    const { controller, engine } = setup(),
      a = source(),
      b = source();
    vi.mocked(engine.inspect).mockImplementation(
      async (_source, context) =>
        new Promise((_, reject) => {
          context.signal.addEventListener(
            'abort',
            () => reject(new MutationError('cancelled')),
            { once: true },
          );
        }),
    );
    const adding = controller.add([a, b]);
    controller.cancel();
    await adding;
    expect(engine.inspect).toHaveBeenCalledOnce();
    expect(a.close).toHaveBeenCalledOnce();
    expect(b.close).toHaveBeenCalledOnce();
    expect(controller.getSnapshot()).toMatchObject({
      phase: 'idle',
      error: 'cancelled',
    });
  });
  it('aborts a destination selected after cancellation and never starts generation', async () => {
    const { controller, engine, target, batch, outputs } = setup();
    await controller.add([source()]);
    let selected!: (batch: PdfOutputBatch) => void;
    vi.mocked(target.begin).mockImplementation(
      () =>
        new Promise((resolve) => {
          selected = resolve;
        }),
    );
    const saving = controller.export(outputs(), 'Save', 'parts.zip');
    controller.cancel();
    selected(batch);
    expect(await saving).toBe(false);
    expect(engine.compose).not.toHaveBeenCalled();
    expect(batch.abort).toHaveBeenCalledOnce();
    expect(batch.commit).not.toHaveBeenCalled();
    await controller.dispose();
  });
  it('does not permit stale or altered output mappings to access the save target', async () => {
    const { controller, target, outputs } = setup();
    await controller.add([source()]);
    const stale = outputs();
    controller.removePages([stale[0]!.pages[0]!.id]);
    expect(await controller.export(stale, 'Save', 'parts.zip')).toBe(false);
    expect(target.begin).not.toHaveBeenCalled();
    await controller.dispose();
  });
  it('borrowed previews cannot close the owned source and disposal is idempotent', async () => {
    const { controller } = setup(),
      a = source();
    await controller.add([a]);
    await controller
      .previewSource(controller.getSnapshot().plan.sources[0]!.id)!
      .close();
    expect(a.close).not.toHaveBeenCalled();
    await controller.dispose();
    await controller.dispose();
    expect(a.close).toHaveBeenCalledOnce();
  });
});
