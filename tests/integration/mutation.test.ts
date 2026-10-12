import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import fontkit from '@pdf-lib/fontkit';
import { describe, expect, it } from 'vitest';
import { PDFDocument, PDFName, PDFString, degrees, rgb } from 'pdf-lib';
import { exportPages, loadEditable } from '../../packages/mutation/src/backend';
const logical = (sourceIndex: number, rotation = 0) => ({
  kind: 'source' as const,
  id: String(sourceIndex),
  sourceIndex,
  rotation,
});
async function sample() {
  const pdf = await PDFDocument.create();
  pdf.setTitle('報告 · Metadata');
  pdf.setAuthor('Synthetic fixture');
  for (let i = 0; i < 3; i++) {
    const page = pdf.addPage([300 + i * 10, 400 + i * 10]);
    page.drawText(`Page ${i + 1}`);
    page.drawRectangle({
      x: 10,
      y: 10,
      width: 20,
      height: 20,
      color: rgb(0, 0, 1),
    });
    if (i === 1) page.setRotation(degrees(90));
  }
  return pdf;
}
describe('real PDF structure-preserving local adapter', () => {
  it('reorders, duplicates and rotates independently while preserving geometry, resources and metadata', async () => {
    const pdf = await sample(),
      input = await pdf.save(),
      original = input.slice();
    const progress: number[] = [];
    const result = await exportPages(
      input,
      [logical(1, 90), logical(0), logical(1, 270)],
      (v) => progress.push(v),
    );
    const output = await PDFDocument.load(result);
    expect(output.getPageCount()).toBe(3);
    expect(output.getPages().map((p) => p.getRotation().angle)).toEqual([
      180, 0, 0,
    ]);
    expect(output.getPages().map((p) => p.getWidth())).toEqual([310, 300, 310]);
    expect(output.getTitle()).toBe('報告 · Metadata');
    expect(output.getAuthor()).toBe('Synthetic fixture');
    expect(
      output.getPages().every((p) => p.node.Contents() && p.node.Resources()),
    ).toBe(true);
    expect(input).toEqual(original);
    expect(progress.at(-1)).toBe(1);
  });
  it('extracts only requested pages without altering source and permits blank pages', async () => {
    const pdf = await sample();
    const result = await exportPages(await pdf.save(), [logical(2)], () => {});
    expect((await PDFDocument.load(result)).getPage(0).getWidth()).toBe(320);
    const blank = await PDFDocument.create();
    blank.addPage();
    expect(
      (
        await PDFDocument.load(
          await exportPages(await blank.save(), [logical(0)], () => {}),
        )
      ).getPageCount(),
    ).toBe(1);
    expect(pdf.getPageCount()).toBe(3);
  });
  it.each(['AcroForm', 'StructTreeRoot', 'OCProperties', 'OpenAction'])(
    'safely rejects unsupported catalog %s',
    async (key) => {
      const pdf = await sample();
      pdf.catalog.set(PDFName.of(key), pdf.context.obj({}));
      await expect(loadEditable(await pdf.save())).rejects.toMatchObject({
        code: 'unsupported-feature',
      });
    },
  );
  it('preserves ordinary URI annotations in the page-management serializer', async () => {
    const pdf = await sample();
    pdf.getPage(0).node.set(
      PDFName.of('Annots'),
      pdf.context.obj([
        {
          Type: 'Annot',
          Subtype: 'Link',
          Rect: [0, 0, 10, 10],
          A: { S: 'URI', URI: PDFString.of('https://example.test') },
        },
      ]),
    );
    const bytes = await exportPages(await pdf.save(), [logical(0)], () => {});
    const reopened = await PDFDocument.load(bytes);
    expect(reopened.getPage(0).node.has(PDFName.of('Annots'))).toBe(true);
  });
  it('rejects encryption and malformed input with safe typed diagnostics', async () => {
    const encrypted = await readFile('tests/fixtures/source/password.pdf');
    await expect(loadEditable(encrypted)).rejects.toMatchObject({
      code: 'encrypted',
    });
    await expect(loadEditable(new Uint8Array([1, 2, 3]))).rejects.toMatchObject(
      { code: 'invalid-pdf' },
    );
  });
  it('rejects empty/invalid exports before writing output', async () => {
    const bytes = await (await sample()).save();
    for (const pages of [[], [logical(9)], [logical(-1)], [logical(0, 45)]])
      await expect(exportPages(bytes, pages, () => {})).rejects.toMatchObject({
        code: 'invalid-operation',
      });
  });
});

it('independent PDF.js decoder reopens embedded text/fonts after reordered duplicated export', async () => {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(
    await readFile('tests/fixtures/source/PDFTestSubset.otf'),
  );
  for (const line of ['日本語のPDFテスト。', '한국어 PDF 테스트.'])
    pdf.addPage().drawText(line, { font, size: 20 });
  const bytes = await exportPages(
    await pdf.save(),
    [logical(1, 90), logical(0), logical(1)],
    () => {},
  );
  const task = getDocument({ data: bytes, verbosity: 0 });
  try {
    const reopened = await task.promise;
    const text = [];
    for (let i = 1; i <= reopened.numPages; i++)
      text.push(
        (await (await reopened.getPage(i)).getTextContent()).items
          .map((item) => ('str' in item ? item.str : ''))
          .join(''),
      );
    expect(text).toEqual([
      '한국어 PDF 테스트.',
      '日本語のPDFテスト。',
      '한국어 PDF 테스트.',
    ]);
    expect((await reopened.getPage(1)).rotate).toBe(90);
  } finally {
    await task.destroy();
  }
});

it('normalizes negative and multi-turn source rotation metadata when exporting', async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage().setRotation(degrees(-90));
  pdf.addPage().setRotation(degrees(450));
  const result = await exportPages(
    await pdf.save(),
    [logical(0), logical(0, 90), logical(1, 270)],
    () => {},
  );
  expect(
    (await PDFDocument.load(result))
      .getPages()
      .map((page) => page.getRotation().angle),
  ).toEqual([270, 0, 0]);
});
