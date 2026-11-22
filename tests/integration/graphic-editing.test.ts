import { it, expect } from 'vitest';
import { readFile, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  PDFDocument,
  PDFName,
  PDFDict,
  PDFRawStream,
  PDFArray,
  decodePDFRawStream,
} from 'pdf-lib';
import { PageEditor } from '@pdf/viewer';
import {
  defaultTextStyle,
  inspectImage,
  orderedPageObjects,
  textPlacement,
  shapePaths,
  validateGraphicPlan,
  type AddedText,
  type ShapeObject,
  type ImageObject,
} from '@pdf/pdf-core';
import { exportPages } from '../../packages/mutation/src/backend';
import { readPageGeometry } from '../../packages/mutation/src/page-geometry';
const key = PDFName.of;
async function setup() {
  const pdf = await PDFDocument.create();
  pdf
    .addPage([600, 800])
    .drawText('Original vector content', { x: 20, y: 740, size: 12 });
  const bytes = await pdf.save();
  const editor = new PageEditor();
  editor.reset(1);
  editor.setGeometries(pdf.getPages().map(readPageGeometry));
  return { pdf, bytes, editor, id: editor.getSnapshot().pages[0]!.id };
}
function shape(
  editor: PageEditor,
  id = 'shape',
  kind: ShapeObject['shape'] = 'rectangle',
): ShapeObject {
  return {
    id,
    kind: 'shape',
    shape: kind,
    width: 100,
    height: 60,
    matrix: textPlacement(
      editor.geometry(editor.getSnapshot().pages[0]!),
      40,
      80,
    ),
    start: [0, 0],
    end: [100, 60],
    stroke: '#0022aa',
    fill: '#ee2200',
    strokeWidth: 3,
    opacity: 0.5,
  };
}
async function image(editor: PageEditor): Promise<ImageObject> {
  const bytes = new Uint8Array(
    await readFile('tests/fixtures/source/images/alpha.png'),
  );
  const info = inspectImage(bytes);
  return {
    id: 'image',
    kind: 'image',
    asset: {
      id: 'asset',
      blob: new Blob([bytes]),
      format: 'png',
      width: info.width,
      height: info.height,
      orientation: 1,
    },
    matrix: textPlacement(
      editor.geometry(editor.getSnapshot().pages[0]!),
      20,
      20,
    ),
    width: 120,
    height: 100,
    opacity: 1,
    aspectLocked: true,
  };
}
it('shares immutable image bytes across unified history and independent duplicated page edits', async () => {
  const { editor, id } = await setup();
  const graphic = await image(editor);
  editor.setGraphics(id, [graphic, shape(editor)]);
  expect(editor.getSnapshot().dirty).toBe(true);
  editor.select(0);
  editor.apply({ kind: 'duplicate' });
  const duplicate = editor.getSnapshot().pages[1]!;
  expect(duplicate.graphics?.[0]?.kind).toBe('image');
  expect((duplicate.graphics![0] as ImageObject).asset.blob).toBe(
    graphic.asset.blob,
  );
  editor.setGraphics(duplicate.id, [
    { ...duplicate.graphics![0]!, width: 200 },
  ]);
  expect(editor.getSnapshot().pages[0]!.graphics).toHaveLength(2);
  editor.undo();
  expect(editor.getSnapshot().pages[1]!.graphics).toHaveLength(2);
  editor.undo();
  expect(editor.getSnapshot().pages).toHaveLength(1);
  editor.undo();
  expect(editor.getSnapshot().pages[0]!.graphics).toBeUndefined();
  expect(editor.getSnapshot().dirty).toBe(false);
  editor.redo();
  expect(
    (editor.getSnapshot().pages[0]!.graphics![0] as ImageObject).asset.blob,
  ).toBe(graphic.asset.blob);
});
it('preserves mixed text/graphic ordering and undo of each ordering command', async () => {
  const { editor, id } = await setup();
  const text: AddedText = {
    id: 'text',
    text: 'Label',
    style: defaultTextStyle,
    width: 120,
    height: 30,
    matrix: shape(editor).matrix,
  };
  editor.setText(id, [text]);
  editor.setGraphics(id, [shape(editor)]);
  const ids = () =>
    orderedPageObjects(editor.getSnapshot().pages[0]!).map((v) => v.id);
  expect(ids()).toEqual(['text', 'shape']);
  editor.reorderObject(id, 'shape', 'back');
  expect(ids()).toEqual(['shape', 'text']);
  editor.undo();
  expect(ids()).toEqual(['text', 'shape']);
  editor.reorderObject(id, 'text', 'front');
  expect(ids()).toEqual(['shape', 'text']);
  editor.setText(id, []);
  expect(ids()).toEqual(['shape']);
});
it('rejects duplicate IDs, invalid arrow geometry and asset budget violations before commit', async () => {
  const { editor, id } = await setup();
  const graphic = shape(editor);
  expect(() => editor.setGraphics(id, [graphic, graphic])).toThrow();
  expect(() =>
    shapePaths({ ...graphic, shape: 'arrow', end: [0, 0] }),
  ).toThrow();
  expect(() =>
    editor.setGraphics(id, [{ ...graphic, opacity: NaN }]),
  ).toThrow();
  const realImage = await image(editor);
  expect(() =>
    validateGraphicPlan([
      {
        graphics: [
          {
            ...realImage,
            asset: { ...realImage.asset, width: 100000, height: 100000 },
          },
        ],
      },
    ]),
  ).toThrow();
  expect(editor.getSnapshot().dirty).toBe(false);
});
it('exports all five real vector paths with alpha and original text preserved, independently reparsed', async () => {
  const { editor, id, bytes } = await setup();
  editor.setGraphics(
    id,
    ['rectangle', 'ellipse', 'line', 'arrow', 'double-arrow'].map((v, i) =>
      shape(editor, `s${i}`, v as ShapeObject['shape']),
    ),
  );
  const output = await exportPages(bytes, editor.getSnapshot().pages, () => {});
  const reopened = await PDFDocument.load(output);
  const page = reopened.getPage(0);
  const content = page.node
    .lookup(key('Contents'), PDFArray)
    .asArray()
    .map((ref) => reopened.context.lookup(ref))
    .filter((v): v is PDFRawStream => v instanceof PDFRawStream)
    .map((v) => new TextDecoder().decode(decodePDFRawStream(v).decode()))
    .join('\n');
  expect(content).toContain(
    Buffer.from('Original vector content').toString('hex').toUpperCase(),
  );
  expect(content).toMatch(/\bc\b/);
  expect(content).toMatch(/\bf\b/);
  expect(content).toContain('3 w');
  const states = page.node.Resources()!.lookup(key('ExtGState'), PDFDict);
  expect(states.entries().length).toBe(5);
  const dir = await mkdtemp(join(tmpdir(), 'pdfneko-graphics-'));
  try {
    const file = join(dir, 'output.pdf');
    await writeFile(file, output);
    execFileSync('qpdf', ['--check', file]);
    expect(
      execFileSync('pdftotext', [file, '-'], { encoding: 'utf8' }),
    ).toContain('Original vector content');
    const rendered = execFileSync('pdftoppm', [
      '-f',
      '1',
      '-singlefile',
      '-scale-to',
      '600',
      file,
    ]);
    expect(rendered.length).toBeGreaterThan(100000);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
it('embeds alpha PNG once across duplicate pages and retains a soft mask', async () => {
  const { editor, id, bytes } = await setup();
  editor.setGraphics(id, [await image(editor)]);
  editor.select(0);
  editor.apply({ kind: 'duplicate' });
  const output = await exportPages(bytes, editor.getSnapshot().pages, () => {});
  const reopened = await PDFDocument.load(output);
  const refs = reopened
    .getPages()
    .map(
      (p) =>
        p.node.Resources()!.lookup(key('XObject'), PDFDict).entries()[0]![1],
    );
  expect(refs[0]!.toString()).toBe(refs[1]!.toString());
  const x = reopened.context.lookup(refs[0]!);
  if (!(x instanceof PDFRawStream)) throw new Error('not an image stream');
  expect(x.dict.has(key('SMask'))).toBe(true);
});

function ppmPixel(data: Buffer, x: number, y: number): readonly number[] {
  const match = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(
    data.toString('latin1', 0, 256),
  );
  if (!match) throw new Error('Unexpected PPM header');
  const width = Number(match[1]),
    height = Number(match[2]);
  if (x < 0 || y < 0 || x >= width || y >= height)
    throw new Error('Pixel outside image');
  const start = match[0].length + (y * width + x) * 3;
  return [...data.subarray(start, start + 3)];
}

it('independently renders alpha and mixed object stacking in the saved PDF', async () => {
  const { editor, id, bytes } = await setup();
  const png = await image(editor);
  const background = {
    ...shape(editor, 'green'),
    matrix: png.matrix,
    width: png.width,
    height: png.height,
    fill: '#00ff00',
    stroke: '#00ff00',
    opacity: 1,
  };
  editor.setGraphics(id, [background, png]);
  const dir = await mkdtemp(join(tmpdir(), 'pdfneko-layer-'));
  try {
    const render = async () => {
      const output = await exportPages(
        bytes,
        editor.getSnapshot().pages,
        () => {},
      );
      const file = join(dir, 'layers.pdf');
      await writeFile(file, output);
      execFileSync('qpdf', ['--check', file]);
      return execFileSync(
        'pdftoppm',
        ['-f', '1', '-singlefile', '-r', '72', file],
        { maxBuffer: 16 * 1024 * 1024 },
      );
    };
    let result = await render();
    const blended = ppmPixel(result, 60, 60),
      transparent = ppmPixel(result, 110, 35);
    expect(blended[0]).toBeGreaterThan(115);
    expect(blended[0]).toBeLessThan(140);
    expect(blended[1]).toBeGreaterThan(115);
    expect(blended[1]).toBeLessThan(140);
    expect(blended[2]).toBeLessThan(10);
    expect(transparent).toEqual([0, 255, 0]);
    editor.reorderObject(id, 'green', 'front');
    result = await render();
    expect(ppmPixel(result, 60, 60)).toEqual([0, 255, 0]);
    editor.undo();
    result = await render();
    expect(ppmPixel(result, 60, 60)[0]).toBeGreaterThan(115);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it.each([0, 90, 180, 270])(
  'keeps vector placement with rotation %i, nonzero CropBox and UserUnit',
  async (rotation) => {
    const { pdf, editor } = await setup();
    const p = pdf.getPage(0);
    p.node.set(key('MediaBox'), pdf.context.obj([-30, 20, 570, 820]));
    p.node.set(key('CropBox'), pdf.context.obj([10, 40, 510, 780]));
    p.node.set(key('Rotate'), pdf.context.obj(rotation));
    p.node.set(key('UserUnit'), pdf.context.obj(2));
    editor.setGeometries([readPageGeometry(p)]);
    const id = editor.getSnapshot().pages[0]!.id;
    editor.setGraphics(id, [
      { ...shape(editor), fill: '#00ff00', stroke: '#00ff00', opacity: 1 },
    ]);
    const dir = await mkdtemp(join(tmpdir(), 'pdfneko-rotation-'));
    try {
      const file = join(dir, 'rotation.pdf');
      await writeFile(
        file,
        await exportPages(
          await pdf.save(),
          editor.getSnapshot().pages,
          () => {},
        ),
      );
      execFileSync('qpdf', ['--check', file]);
      // Poppler's fixed-DPI raster ignores UserUnit; 144 DPI makes its sample grid match physical points.
      const pixels = execFileSync(
        'pdftoppm',
        ['-f', '1', '-singlefile', '-cropbox', '-r', '144', file],
        { maxBuffer: 16 * 1024 * 1024 },
      );
      expect(ppmPixel(pixels, 80, 100)).toEqual([0, 255, 0]);
      expect(ppmPixel(pixels, 20, 20)).toEqual([255, 255, 255]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  },
);

it('keeps independent graphics through duplicate, rotate, crop, resize and history', async () => {
  const { editor, id, bytes } = await setup();
  editor.setGraphics(id, [await image(editor), shape(editor)]);
  editor.select(0);
  editor.apply({ kind: 'duplicate' });
  const duplicateId = editor.getSnapshot().pages[1]!.id;
  editor.select(1);
  editor.apply({ kind: 'rotate', degrees: 90 });
  editor.apply({
    kind: 'crop',
    margins: { top: 10, bottom: 10, left: 10, right: 10 },
  });
  editor.apply({ kind: 'resize', width: 400, height: 600, mode: 'fit' });
  const duplicate = editor.getSnapshot().pages[1]!;
  expect(duplicate.graphics).toHaveLength(2);
  expect(duplicate.graphics![0]!.clip).toBeDefined();
  editor.setGraphics(duplicateId, [
    { ...duplicate.graphics![0]!, width: 90 },
    duplicate.graphics![1]!,
  ]);
  expect(editor.getSnapshot().pages[0]!.graphics![0]!.width).toBe(120);
  editor.undo();
  expect(editor.getSnapshot().pages[1]!.graphics![0]!.width).toBe(120);
  editor.redo();
  const output = await exportPages(bytes, editor.getSnapshot().pages, () => {});
  const reopened = await PDFDocument.load(output);
  expect(reopened.getPageCount()).toBe(2);
  for (const page of reopened.getPages())
    expect(
      page.node.Resources()!.lookup(key('XObject'), PDFDict).entries(),
    ).toHaveLength(1);
});
