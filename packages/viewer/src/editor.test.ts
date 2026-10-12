import { describe, expect, it } from 'vitest';
import { PageEditor, exportFilename, normalizeRotation } from './editor';
const create = (count = 5) => {
  const editor = new PageEditor();
  editor.reset(count);
  return editor;
};
const order = (editor: PageEditor) =>
  editor
    .getSnapshot()
    .pages.map((page) => (page.kind === 'source' ? page.sourceIndex : null));
describe('non-destructive logical page operations', () => {
  it('selects single, toggles and extends ranges from the anchor', () => {
    const e = create();
    e.select(1);
    e.select(3, { toggle: true });
    expect(
      e
        .selectedPages()
        .map((p) => (p.kind === 'source' ? p.sourceIndex : null)),
    ).toEqual([1, 3]);
    e.select(0, { range: true });
    expect(e.selectedPages()).toHaveLength(4);
    e.selectAll();
    expect(e.selectedPages()).toHaveLength(5);
    e.clearSelection();
    expect(e.selectedPages()).toHaveLength(0);
    expect(e.getSnapshot().dirty).toBe(false);
  });
  it('reorders multiple pages in document order and preserves selected identities', () => {
    const e = create();
    e.select(1);
    e.select(3, { toggle: true });
    e.apply({ kind: 'reorder', before: 5 });
    expect(order(e)).toEqual([0, 2, 4, 1, 3]);
    expect(
      e
        .selectedPages()
        .map((p) => (p.kind === 'source' ? p.sourceIndex : null)),
    ).toEqual([1, 3]);
    e.undo();
    expect(order(e)).toEqual([0, 1, 2, 3, 4]);
    expect(e.getSnapshot().dirty).toBe(false);
    e.redo();
    expect(order(e)).toEqual([0, 2, 4, 1, 3]);
  });
  it('rejects invalid positions, ignores empty selections and no-op drops', () => {
    const e = create();
    expect(e.apply({ kind: 'delete' })).toBe(false);
    e.select(0);
    expect(e.apply({ kind: 'reorder', before: 1 })).toBe(false);
    expect(() => e.apply({ kind: 'reorder', before: -1 })).toThrow(
      'invalid-operation',
    );
    expect(e.getSnapshot().canUndo).toBe(false);
  });
  it('deletes and restores selection, and never deletes the final page', () => {
    const e = create(2);
    e.select(0);
    e.apply({ kind: 'delete' });
    expect(order(e)).toEqual([1]);
    e.selectAll();
    expect(() => e.apply({ kind: 'delete' })).toThrow('last-page');
    e.undo();
    expect(order(e)).toEqual([0, 1]);
    expect(e.selectedPages()).toHaveLength(1);
  });
  it('normalizes rotations without altering original pages and restores cleanliness', () => {
    const e = create();
    e.selectAll();
    const original = e.getSnapshot().pages;
    for (let i = 0; i < 4; i++) e.apply({ kind: 'rotate', degrees: 90 });
    expect(e.getSnapshot().dirty).toBe(false);
    expect(original[0]!.rotation).toBe(0);
    e.apply({ kind: 'rotate', degrees: -90 });
    expect(e.getSnapshot().pages[0]!.rotation).toBe(270);
    expect(
      [-450, -90, 0, 90, 180, 270, 360, 450].map(normalizeRotation),
    ).toEqual([270, 270, 0, 90, 180, 270, 0, 90]);
  });
  it('duplicates immediately after each original and selects unique copies', () => {
    const e = create(3);
    e.select(0);
    e.select(2, { toggle: true });
    e.apply({ kind: 'duplicate' });
    expect(order(e)).toEqual([0, 0, 1, 2, 2]);
    expect(
      e
        .selectedPages()
        .map((p) => (p.kind === 'source' ? p.sourceIndex : null)),
    ).toEqual([0, 2]);
    expect(new Set(e.getSnapshot().pages.map((p) => p.id)).size).toBe(5);
    e.undo();
    expect(order(e)).toEqual([0, 1, 2]);
    e.redo();
    expect(order(e)).toEqual([0, 0, 1, 2, 2]);
  });
  it('bounds history, clears redo on new command and tracks the saved snapshot', () => {
    const e = create();
    e.select(0);
    for (let i = 0; i < 60; i++) e.apply({ kind: 'rotate', degrees: 90 });
    let count = 0;
    while (e.undo()) count++;
    expect(count).toBe(50);
    e.apply({ kind: 'duplicate' });
    expect(e.redo()).toBe(false);
    const saved = e.getSnapshot().pages;
    e.markSaved(saved);
    expect(e.getSnapshot().dirty).toBe(false);
    e.apply({ kind: 'rotate', degrees: 90 });
    e.markSaved(saved);
    expect(e.getSnapshot().dirty).toBe(true);
    e.undo();
    expect(e.getSnapshot().dirty).toBe(false);
    e.reset(1);
    expect(e.getSnapshot().canRedo).toBe(false);
  });
  it('bounds history references for large logical documents', () => {
    const e = create(20_000);
    e.select(0);
    for (let i = 0; i < 30; i++) e.apply({ kind: 'rotate', degrees: 90 });
    let count = 0;
    while (e.undo()) count++;
    expect(count).toBe(10);
    e.selectAll();
    expect(() => e.apply({ kind: 'duplicate' })).toThrow('memory-pressure');
  });
  it('sanitizes local export names, preserving Unicode and bounding length', () => {
    expect(exportFilename('報告서.pdf', [2, 4, 5])).toBe(
      '報告서-pages-3-5-6.pdf',
    );
    expect(exportFilename('../CON.pdf')).not.toContain('/');
    expect(exportFilename('CON.pdf')).toBe('document-edited.pdf');
    expect(exportFilename('a'.repeat(1000) + '.pdf')).toHaveLength(91);
    expect(
      exportFilename(
        'report.pdf',
        Array.from({ length: 9 }, (_, i) => i),
      ),
    ).toBe('report-extracted.pdf');
  });
});

it('deletes trailing pages even when the remaining sequence is an unchanged prefix', () => {
  const e = create(5);
  e.select(3);
  e.select(4, { toggle: true });
  expect(e.apply({ kind: 'delete' })).toBe(true);
  expect(order(e)).toEqual([0, 1, 2]);
  expect(e.undo()).toBe(true);
  expect(order(e)).toEqual([0, 1, 2, 3, 4]);
});

it('bounds multilingual filenames in UTF-8 bytes and removes controls/bidi/path characters', () => {
  expect(
    new TextEncoder().encode(
      exportFilename(
        '報告'.repeat(100) + '.pdf',
        [999, 1999, 2999, 3999, 4999, 5999, 6999, 7999],
      ),
    ).length,
  ).toBeLessThan(256);
  expect(exportFilename('a\u0001\u202e/b.pdf')).toBe('a___b-edited.pdf');
});

it('keeps the combined undo/redo reference budget when undo reverses growing duplicates', () => {
  const e = create(2500);
  e.selectAll();
  e.apply({ kind: 'duplicate' });
  e.selectAll();
  e.apply({ kind: 'duplicate' });
  for (let i = 0; i < 19; i++) e.apply({ kind: 'rotate', degrees: 90 });
  let undos = 0;
  while (e.undo()) undos++;
  expect(undos).toBe(20);
  expect(e.getSnapshot().pages).toHaveLength(5000);
  expect(e.redo()).toBe(true);
  expect(e.getSnapshot().pages).toHaveLength(10000);
});
