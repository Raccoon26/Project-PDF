import { expect, it } from 'vitest';
import { PDFDocument, PDFName } from 'pdf-lib';
import { readPageGeometry } from '../../packages/mutation/src/page-geometry';
const key = PDFName.of;
it('resolves inherited MediaBox/CropBox/Rotate but never inherits UserUnit or optional boxes', async () => {
  const pdf = await PDFDocument.create(),
    p = pdf.addPage(),
    parent = p.node.Parent()!;
  p.node.delete(key('MediaBox'));
  parent.set(key('MediaBox'), pdf.context.obj([10, 20, 210, 120]));
  parent.set(key('CropBox'), pdf.context.obj([20, 30, 190, 110]));
  parent.set(key('Rotate'), pdf.context.obj(90));
  parent.set(key('UserUnit'), pdf.context.obj(9));
  parent.set(key('TrimBox'), pdf.context.obj([50, 50, 60, 60]));
  let g = readPageGeometry(p);
  expect(g.mediaBox).toEqual([10, 20, 210, 120]);
  expect(g.cropBox).toEqual([20, 30, 190, 110]);
  expect(g.rotation).toBe(90);
  expect(g.userUnit).toBe(1);
  expect(g.trimBox).toEqual(g.cropBox);
  p.node.set(key('UserUnit'), pdf.context.obj(2));
  p.node.set(key('TrimBox'), pdf.context.obj([25, 35, 180, 100]));
  g = readPageGeometry(p);
  expect(g.userUnit).toBe(2);
  expect(g.trimBox).toEqual([25, 35, 180, 100]);
});
it('defaults missing optional boxes and rejects malformed inherited coordinates/cycles', async () => {
  const pdf = await PDFDocument.create(),
    p = pdf.addPage([200, 100]);
  const g = readPageGeometry(p);
  expect(g.cropBox).toEqual(g.mediaBox);
  expect(g.artBox).toEqual(g.mediaBox);
  p.node.set(key('CropBox'), pdf.context.obj([0, 0, 10]));
  expect(() => readPageGeometry(p)).toThrow('invalid-box');
  p.node.delete(key('CropBox'));
  p.node.set(key('Parent'), p.ref);
  expect(() => readPageGeometry(p)).toThrow('invalid-box');
});
it('reopens physical box values exactly instead of relying on width/height convenience APIs', async () => {
  const pdf = await PDFDocument.create(),
    p = pdf.addPage();
  for (const [name, box] of Object.entries({
    MediaBox: [-20, 50, 580, 850],
    CropBox: [0, 60, 550, 820],
    BleedBox: [0, 60, 540, 810],
    TrimBox: [10, 70, 530, 800],
    ArtBox: [20, 80, 520, 790],
  }))
    p.node.set(key(name), pdf.context.obj(box));
  p.node.set(key('Rotate'), pdf.context.obj(-90));
  p.node.set(key('UserUnit'), pdf.context.obj(1.5));
  const expected = readPageGeometry(p);
  const reopened = await PDFDocument.load(await pdf.save());
  expect(readPageGeometry(reopened.getPage(0))).toEqual(expected);
});

it('agrees with independent PDF.js viewports for all rotations and nonzero origin/UserUnit', async () => {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const { pdfToVisible, visibleSize, transformPoint } =
    await import('@pdf/pdf-core');
  const pdf = await PDFDocument.create();
  for (const angle of [0, 90, 180, 270]) {
    const p = pdf.addPage();
    p.node.set(key('MediaBox'), pdf.context.obj([10, 20, 210, 120]));
    p.node.set(key('CropBox'), pdf.context.obj([20, 30, 190, 110]));
    p.node.set(key('Rotate'), pdf.context.obj(angle));
    p.node.set(key('UserUnit'), pdf.context.obj(2));
  }
  const task = getDocument({ data: await pdf.save(), verbosity: 0 });
  try {
    const independent = await task.promise;
    for (let i = 0; i < 4; i++) {
      const actual = await independent.getPage(i + 1),
        viewport = actual.getViewport({ scale: 1 });
      const geometry = readPageGeometry(pdf.getPage(i));
      expect(visibleSize(geometry)).toEqual([viewport.width, viewport.height]);
      for (const point of [
        [20, 30],
        [190, 110],
        [45, 70],
      ] as const) {
        expect(transformPoint(pdfToVisible(geometry), point)).toEqual(
          viewport.convertToViewportPoint(point[0], point[1]),
        );
      }
    }
  } finally {
    await task.destroy();
  }
});
