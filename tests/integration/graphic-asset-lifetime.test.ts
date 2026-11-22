import { afterEach, expect, it, vi } from 'vitest';
import { PageEditor } from '@pdf/viewer';
import { type ImageAsset, type ImageObject } from '@pdf/pdf-core';
import { LocalTextEditor } from '../../packages/mutation/src/text-session';
import { importGraphicImage } from '../../packages/mutation/src/image-session';
vi.mock('../../packages/mutation/src/image-session', () => ({
  importGraphicImage: vi.fn(),
}));
const asset = (id: string, size = 1): ImageAsset => ({
  id,
  blob: new Blob([new Uint8Array(size)]),
  format: 'png',
  width: 1,
  height: 1,
  orientation: 1,
});
const object = (a: ImageAsset): ImageObject => ({
  id: a.id,
  kind: 'image',
  asset: a,
  matrix: [1, 0, 0, 1, 0, 0],
  width: 10,
  height: 10,
  opacity: 1,
  aspectLocked: true,
});
const context = {
  signal: new AbortController().signal,
  budget: {
    maxMemoryBytes: 4 * 1024 * 1024,
    maxConcurrency: 1,
    maxQueuedJobs: 16,
  },
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
it('keeps assets reachable through undo/redo and releases those evicted from history', () => {
  const editor = new PageEditor();
  editor.reset(1);
  const id = editor.getSnapshot().pages[0]!.id;
  const first = asset('first');
  editor.setGraphics(id, [object(first)]);
  editor.setGraphics(id, []);
  expect(editor.imageAssets().map((a) => a.id)).toContain('first');
  editor.undo();
  expect(editor.getSnapshot().pages[0]!.graphics?.[0]?.kind).toBe('image');
  editor.redo();
  expect(editor.imageAssets().map((a) => a.id)).toContain('first');
  for (let i = 0; i < 60; i++)
    editor.setGraphics(id, [object(asset(`new-${i}`))]);
  expect(editor.imageAssets().map((a) => a.id)).not.toContain('first');
});
it('drops unreachable image bytes on subsequent imports while preserving pending and history deduplication', async () => {
  vi.stubGlobal('document', { fonts: { delete: vi.fn() } });
  const session = new LocalTextEditor();
  const pending = asset('pending', 400_000);
  vi.mocked(importGraphicImage).mockResolvedValueOnce(pending);
  expect(await session.importImage({} as File, context)).toBe(pending);
  session.retainImageAssets([pending]);
  vi.mocked(importGraphicImage).mockResolvedValueOnce(
    asset('pending', 400_000),
  );
  expect(await session.importImage({} as File, context)).toBe(pending);
  for (let i = 0; i < 8; i++) {
    session.retainImageAssets([]);
    vi.mocked(importGraphicImage).mockResolvedValueOnce(
      asset(`new-${i}`, 400_000),
    );
    await expect(
      session.importImage({} as File, context),
    ).resolves.toMatchObject({ id: `new-${i}` });
  }
  session.dispose();
});
