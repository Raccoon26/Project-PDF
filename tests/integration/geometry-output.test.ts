import { expect, it } from 'vitest';
import {
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFString,
  PDFNull,
  degrees,
} from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { execFileSync } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PageEditor } from '@pdf/viewer';
import {
  identityMatrix,
  resizePage,
  visibleSize,
  type PageMatrix,
} from '@pdf/pdf-core';
import { readPageGeometry } from '../../packages/mutation/src/page-geometry';
import { exportPages } from '../../packages/mutation/src/backend';
import {
  transformAnnotation,
  transformDestination,
} from '../../packages/mutation/src/geometry-output';
const key = PDFName.of;
async function fixture() {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Geometry preservation');
  for (let i = 0; i < 12; i++) {
    const p = pdf.addPage([300 + i * 10, 400 + i * 10]);
    p.drawText(`Source page ${i + 1}`, { x: 45, y: 80, size: 12 });
    p.setRotation(degrees((i % 4) * 90));
  }
  const bytes = await pdf.save(),
    parsed = await PDFDocument.load(bytes);
  const editor = new PageEditor();
  editor.reset(12);
  editor.setGeometries(parsed.getPages().map(readPageGeometry));
  return { bytes, parsed, editor };
}
async function independent(bytes: Uint8Array) {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  return { task, pdf: await task.promise };
}
it('crops pages 2–5, preserves all source content and MediaBoxes, and validates qpdf and PDF.js', async () => {
  const { bytes, parsed, editor } = await fixture();
  editor.select(1);
  editor.select(4, { range: true });
  editor.apply({
    kind: 'crop',
    margins: { top: 10, bottom: 15, left: 20, right: 25 },
  });
  const output = await exportPages(bytes, editor.getSnapshot().pages, () => {}),
    reopened = await PDFDocument.load(output);
  const { task, pdf } = await independent(output);
  try {
    for (let i = 0; i < 12; i++) {
      const original = readPageGeometry(parsed.getPage(i)),
        actual = readPageGeometry(reopened.getPage(i));
      expect(actual.mediaBox).toEqual(original.mediaBox);
      const [w, h] = visibleSize(original);
      expect(visibleSize(actual)).toEqual(
        i >= 1 && i <= 4 ? [w - 45, h - 25] : [w, h],
      );
      const text = await (await pdf.getPage(i + 1)).getTextContent();
      expect(
        text.items
          .filter((v) => 'str' in v)
          .map((v) => ('str' in v ? v.str : ''))
          .join(''),
      ).toBe(`Source page ${i + 1}`);
    }
  } finally {
    await task.destroy();
  }
  const dir = await mkdtemp(join(tmpdir(), 'pdfneko-geometry-'));
  try {
    const path = join(dir, 'out.pdf');
    await writeFile(path, output);
    execFileSync('qpdf', ['--check', path]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  expect(parsed.getTitle()).toBe(reopened.getTitle());
});
it.each([0, 90, 180, 270])(
  'fits inherited nonzero-origin/UserUnit geometry at rotation %i without rasterization',
  async (rotation) => {
    const original = await PDFDocument.create(),
      page = original.addPage();
    page.node.set(key('MediaBox'), original.context.obj([-20, 40, 180, 140]));
    page.node.set(key('CropBox'), original.context.obj([-10, 50, 170, 130]));
    page.node.set(key('UserUnit'), PDFNumber.of(2));
    page.setRotation(degrees(rotation));
    page.drawText('Vector text remains text', { x: 0, y: 75, size: 8 });
    const bytes = await original.save(),
      parsed = await PDFDocument.load(bytes),
      g = readPageGeometry(parsed.getPage(0));
    const edit = resizePage(
      { geometry: g, transform: identityMatrix },
      400,
      500,
      'fit',
    );
    const result = await exportPages(
      bytes,
      [{ kind: 'source', id: 'one', sourceIndex: 0, rotation: 0, edit }],
      () => {},
    );
    const a = await independent(bytes),
      b = await independent(result);
    try {
      const p = await a.pdf.getPage(1),
        q = await b.pdf.getPage(1);
      const before = (await p.getTextContent()).items.find(
        (v) => 'str' in v && v.str.includes('Vector'),
      );
      const after = (await q.getTextContent()).items.find(
        (v) => 'str' in v && v.str.includes('Vector'),
      );
      expect(before && 'transform' in before).toBe(true);
      expect(after && 'transform' in after).toBe(true);
      if (
        !before ||
        !after ||
        !('transform' in before) ||
        !('transform' in after)
      )
        throw Error('missing text');
      const viewport = p.getViewport({ scale: 1 }),
        outputViewport = q.getViewport({ scale: 1 });
      const [x, y] = viewport.convertToViewportPoint(
        before.transform[4],
        before.transform[5],
      );
      const actual = outputViewport.convertToViewportPoint(
        after.transform[4],
        after.transform[5],
      );
      const scale = Math.min(400 / viewport.width, 500 / viewport.height);
      expect(actual[0]).toBeCloseTo(
        x! * scale + (400 - viewport.width * scale) / 2,
        5,
      );
      expect(actual[1]).toBeCloseTo(
        y! * scale + (500 - viewport.height * scale) / 2,
        5,
      );
      expect([outputViewport.width, outputViewport.height]).toEqual([400, 500]);
    } finally {
      await a.task.destroy();
      await b.task.destroy();
    }
  },
);
it('inserts real blank pages at exact positions and serializes an all-generated selection', async () => {
  const { bytes, editor } = await fixture();
  editor.select(2);
  editor.apply({
    kind: 'insertBlank',
    before: 3,
    width: 612,
    height: 792,
    count: 2,
  });
  const result = await exportPages(bytes, editor.getSnapshot().pages, () => {}),
    { task, pdf } = await independent(result);
  try {
    expect(pdf.numPages).toBe(14);
    for (const n of [4, 5]) {
      const p = await pdf.getPage(n);
      expect((await p.getTextContent()).items).toHaveLength(0);
      expect(p.view).toEqual([0, 0, 612, 792]);
    }
    expect(
      (await (await pdf.getPage(6)).getTextContent()).items.some(
        (v) => 'str' in v && v.str === 'Source page 4',
      ),
    ).toBe(true);
  } finally {
    await task.destroy();
  }
  const only = await PDFDocument.load(
    await exportPages(bytes, editor.selectedPages(), () => {}),
  );
  expect(only.getPageCount()).toBe(2);
  expect(only.getPage(0).node.Contents()).toBeUndefined();
});
it('preserves transformed links, independent destinations, outlines, labels and appearance resources', async () => {
  const pdf = await PDFDocument.create(),
    page = pdf.addPage([200, 300]);
  page.drawText('Linked text', { x: 20, y: 40, size: 10 });
  const appearance = pdf.context.register(
    pdf.context.stream('0 0 1 rg 0 0 40 20 re f', {
      Type: 'XObject',
      Subtype: 'Form',
      BBox: [0, 0, 40, 20],
      Resources: {},
    }),
  );
  const annotations = [
    pdf.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [20, 30, 60, 50],
      A: { S: 'URI', URI: PDFString.of('https://example.org/') },
      P: page.ref,
    }),
    pdf.context.obj({
      Type: 'Annot',
      Subtype: 'Highlight',
      Rect: [20, 30, 60, 50],
      QuadPoints: [20, 50, 60, 50, 20, 30, 60, 30],
      AP: { N: appearance },
      P: page.ref,
    }),
    pdf.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [20, 60, 60, 80],
      Dest: [page.ref, 'XYZ', 20, 40, 2],
      P: page.ref,
    }),
  ];
  page.node.set(
    key('Annots'),
    pdf.context.obj(annotations.map((a) => pdf.context.register(a))),
  );
  const root = pdf.context.obj({ Type: 'Outlines' }),
    rootRef = pdf.context.register(root),
    item = pdf.context.obj({
      Title: PDFString.of('Bookmark'),
      Parent: rootRef,
      Dest: [page.ref, 'FitH', 40],
    });
  const itemRef = pdf.context.register(item);
  root.set(key('First'), itemRef);
  root.set(key('Last'), itemRef);
  root.set(key('Count'), PDFNumber.of(1));
  pdf.catalog.set(key('Outlines'), rootRef);
  pdf.catalog.set(
    key('PageLabels'),
    pdf.context.obj({ Nums: [0, { S: 'r' }] }),
  );
  const bytes = await pdf.save(),
    edit = resizePage(
      { geometry: readPageGeometry(page), transform: identityMatrix },
      400,
      600,
      'fit',
    );
  const result = await exportPages(
    bytes,
    [
      { kind: 'source', id: 'a', sourceIndex: 0, rotation: 0, edit },
      { kind: 'source', id: 'b', sourceIndex: 0, rotation: 0 },
    ],
    () => {},
  );
  const { task, pdf: reader } = await independent(result);
  try {
    const a = await (await reader.getPage(1)).getAnnotations(),
      b = await (await reader.getPage(2)).getAnnotations();
    expect(a[0].rect).toEqual([40, 60, 120, 100]);
    expect(b[0].rect).toEqual([20, 30, 60, 50]);
    expect(a[0].url).toBe('https://example.org/');
    expect(a[2].dest.slice(1)).toEqual([{ name: 'XYZ' }, 40, 80, 1]);
    expect((await reader.getOutline())![0]!.dest).toEqual(
      expect.arrayContaining([{ name: 'FitH' }, 80]),
    );
    expect(await reader.getPageLabels()).toEqual(['i', 'i']);
  } finally {
    await task.destroy();
  }
});
it('transforms nullable and rotated destinations without inventing absent coordinates', () => {
  const m: PageMatrix = [0, -2, 2, 0, 10, 300];
  const tail = transformDestination(
    [key('XYZ'), PDFNull, PDFNumber.of(30), PDFNumber.of(2)],
    m,
    2,
  );
  expect(tail.map((v) => v.toString())).toEqual(['/XYZ', '70', 'null', '1']);
  expect(
    transformDestination([key('FitH'), PDFNumber.of(20)], m, 2).map((v) =>
      v.toString(),
    ),
  ).toEqual(['/FitV', '50']);
  expect(
    transformDestination([key('FitV'), PDFNull], m, 2).map((v) => v.toString()),
  ).toEqual(['/FitH', 'null']);
  expect(
    transformDestination(
      [key('FitR'), ...[10, 20, 40, 60].map(PDFNumber.of)],
      m,
      2,
    ).map((v) => v.toString()),
  ).toEqual(['/FitR', '50', '220', '130', '280']);
});
it('rejects unknown/fixed annotation geometry and malformed quads instead of damaging output', async () => {
  const pdf = await PDFDocument.create(),
    matrix: PageMatrix = [2, 0, 0, 2, 0, 0];
  for (const fields of [
    { F: 8 },
    { F: 16 },
    { QuadPoints: [1, 2, 3] },
    { UnknownGeometry: [1, 2] },
    { Subtype: 'FreeText' },
  ]) {
    const annotation = pdf.context.obj({
      Subtype: 'Link',
      Rect: [0, 0, 100, 100],
      ...fields,
    });
    expect(() => transformAnnotation(pdf, annotation, matrix)).toThrow(
      'unsupported-feature',
    );
  }
});
it('applies crop → resize → insert → undo/redo as atomic bounded history with exact saved geometry', async () => {
  const { editor } = await fixture();
  editor.select(1);
  const original = editor.getSnapshot().pages;
  editor.apply({
    kind: 'crop',
    margins: { top: 5, bottom: 5, left: 10, right: 10 },
  });
  editor.apply({ kind: 'resize', width: 612, height: 792, mode: 'canvas' });
  editor.apply({
    kind: 'insertBlank',
    before: 2,
    width: 100,
    height: 200,
    count: 1,
  });
  const final = editor.getSnapshot().pages;
  for (let i = 0; i < 3; i++) expect(editor.undo()).toBe(true);
  expect(editor.getSnapshot().pages).toEqual(original);
  expect(editor.getSnapshot().dirty).toBe(false);
  for (let i = 0; i < 3; i++) expect(editor.redo()).toBe(true);
  expect(editor.getSnapshot().pages).toEqual(final);
  editor.markSaved(final);
  expect(editor.getSnapshot().dirty).toBe(false);
  editor.undo();
  expect(editor.getSnapshot().dirty).toBe(true);
  const before = editor.getSnapshot();
  expect(() =>
    editor.apply({
      kind: 'crop',
      all: true,
      margins: { top: 9999, bottom: 0, left: 0, right: 0 },
    }),
  ).toThrow();
  expect(editor.getSnapshot()).toBe(before);
});
it('retains prior crop clipping through repeated fit/canvas transforms', async () => {
  const { bytes, editor } = await fixture();
  editor.select(0);
  editor.apply({
    kind: 'crop',
    margins: { top: 10, bottom: 20, left: 30, right: 40 },
  });
  editor.apply({ kind: 'resize', width: 600, height: 800, mode: 'fit' });
  const first = editor.geometry(editor.getSnapshot().pages[0]!);
  editor.apply({ kind: 'resize', width: 500, height: 500, mode: 'canvas' });
  const next = editor.geometry(editor.getSnapshot().pages[0]!);
  next.clip!.forEach((v, i) => expect(v).toBeCloseTo(first.clip![i]!, 10));
  const output = await PDFDocument.load(
    await exportPages(bytes, editor.getSnapshot().pages, () => {}),
  );
  expect(output.getPage(0).getMediaBox()).toEqual({
    x: 0,
    y: 0,
    width: 500,
    height: 500,
  });
});

it('transforms ink, vertices, callouts, inset and rounded-border axes under right-angle resize', async () => {
  const pdf = await PDFDocument.create();
  const dict = pdf.context.obj({
    Subtype: 'Link',
    Rect: [10, 20, 100, 120],
    Vertices: [10, 20, 30, 40],
    InkList: [[10, 20, 30, 40]],
    CL: [10, 20, 30, 40],
    RD: [1, 2, 3, 4],
    Border: [2, 3, 1, [1, 2]],
  });
  transformAnnotation(pdf, dict, [0, -2, 2, 0, 0, 300]);
  expect(dict.get(key('Vertices'))?.toString()).toBe('[ 40 280 80 240 ]');
  expect(dict.get(key('InkList'))?.toString()).toBe('[ [ 40 280 80 240 ] ]');
  expect(dict.get(key('CL'))?.toString()).toBe('[ 40 280 80 240 ]');
  expect(dict.get(key('RD'))?.toString()).toBe('[ 4 6 8 2 ]');
  expect(dict.get(key('Border'))?.toString()).toBe('[ 6 4 2 [ 2 4 ] ]');
  const cropped = pdf.context.obj({ Subtype: 'Link', Rect: [0, 0, 100, 100] });
  expect(() =>
    transformAnnotation(pdf, cropped, [2, 0, 0, 2, 0, 0], [10, 10, 90, 90]),
  ).toThrow('unsupported-feature');
  const effect = pdf.context.obj({
    Subtype: 'FreeText',
    Rect: [0, 0, 100, 100],
    BE: { S: 'C', I: 2 },
  });
  expect(() => transformAnnotation(pdf, effect, [2, 0, 0, 2, 0, 0])).toThrow(
    'unsupported-feature',
  );
});
