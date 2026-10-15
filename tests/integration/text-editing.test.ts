import { readFile, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import {
  PDFDocument,
  PDFName,
  PDFArray,
  PDFDict,
  PDFString,
  decodePDFRawStream,
  PDFRawStream,
} from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  defaultTextStyle,
  textPlacement,
  textVisibleMatrix,
  transformPoint,
  validateTextPlan,
  type AddedText,
} from '@pdf/pdf-core';
import { PageEditor } from '@pdf/viewer';
import { TextFonts, layoutText } from '../../packages/mutation/src/text-layout';
import { exportPages } from '../../packages/mutation/src/backend';
import { readPageGeometry } from '../../packages/mutation/src/page-geometry';
const provide = (file: string) => readFile(`assets/fonts/${file}`);
const fonts = new TextFonts(provide);
const key = PDFName.of;
async function source() {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([600, 800]);
  page.drawText('Original vector text', { x: 20, y: 750, size: 12 });
  page.node.set(
    key('Annots'),
    pdf.context.obj([
      {
        Type: 'Annot',
        Subtype: 'Link',
        Rect: [10, 10, 30, 30],
        A: { S: 'URI', URI: PDFString.of('https://example.test') },
      },
    ]),
  );
  return { pdf, bytes: await pdf.save() };
}
async function text(
  editor: PageEditor,
  value = '日本語 한국어 English e\u0301 ＡＢ ｶﾀｶﾅ',
): Promise<AddedText> {
  const box = { text: value, style: defaultTextStyle, width: 400, height: 200 };
  const layout = layoutText((await fonts.get(box.style)).font, box);
  return {
    ...box,
    height: Math.max(box.height, layout.height),
    id: 't1',
    matrix: textPlacement(
      editor.geometry(editor.getSnapshot().pages[0]!),
      30,
      90,
    ),
  };
}
async function setup() {
  const input = await source();
  const editor = new PageEditor();
  editor.reset(1);
  editor.setGeometries(input.pdf.getPages().map(readPageGeometry));
  return { ...input, editor };
}
async function extract(bytes: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(bytes), verbosity: 0 });
  try {
    const pdf = await task.promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++)
      pages.push(await (await pdf.getPage(i)).getTextContent());
    return pages;
  } finally {
    await task.destroy();
  }
}
describe('DEV-07 local vector text foundation', () => {
  it('stores one immutable text transaction in the shared page history and dirty state', async () => {
    const { editor } = await setup();
    const object = await text(editor);
    const id = editor.getSnapshot().pages[0]!.id;
    editor.setText(id, [object]);
    expect(editor.getSnapshot().dirty).toBe(true);
    editor.select(0);
    editor.apply({ kind: 'duplicate' });
    expect(editor.getSnapshot().pages[1]!.addedText).toEqual([object]);
    const copyId = editor.getSnapshot().pages[1]!.id;
    editor.setText(copyId, [{ ...object, text: 'Different' }]);
    expect(editor.getSnapshot().pages[0]!.addedText![0]!.text).toBe(
      object.text,
    );
    editor.undo();
    expect(editor.getSnapshot().pages[1]!.addedText).toEqual([object]);
    editor.undo();
    expect(editor.getSnapshot().pages).toHaveLength(1);
    editor.undo();
    expect(editor.getSnapshot().dirty).toBe(false);
    editor.redo();
    expect(editor.getSnapshot().pages[0]!.addedText).toEqual([object]);
    expect(() => editor.setText('deleted', [object])).toThrow();
  });
  it('reopens real multilingual selectable text, preserves originals, link resources and independent duplicate instances', async () => {
    const { bytes, editor } = await setup();
    const before = bytes.slice();
    const object = await text(editor);
    editor.setText(editor.getSnapshot().pages[0]!.id, [object]);
    editor.select(0);
    editor.apply({ kind: 'duplicate' });
    editor.setText(editor.getSnapshot().pages[1]!.id, [
      {
        ...object,
        text: 'Second instance',
        style: { ...object.style, bold: true },
      },
    ]);
    const output = await exportPages(
      bytes,
      editor.getSnapshot().pages,
      () => {},
      () => {},
      provide,
    );
    expect(bytes).toEqual(before);
    const result = await extract(output);
    const strings = result.map((p) =>
      p.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(''),
    );
    expect(strings[0]).toContain('Original vector text');
    expect(strings[0]).toContain(object.text);
    expect(strings[1]).toContain('Second instance');
    expect(strings[1]).not.toContain('日本語');
    const reopened = await PDFDocument.load(output);
    expect(
      reopened.getPage(0).node.lookup(key('Annots'), PDFArray).size(),
    ).toBe(1);
    const resource0 = reopened
      .getPage(0)
      .node.Resources()!
      .lookup(key('Font'), PDFDict);
    const resource1 = reopened
      .getPage(1)
      .node.Resources()!
      .lookup(key('Font'), PDFDict);
    expect(resource0.toString()).not.toEqual(resource1.toString());
    expect(output.length).toBeLessThan(200_000);
  });
  it.each([0, 90, 180, 270])(
    'keeps clicked coordinates under rotation %i, nonzero crop origin and UserUnit',
    async (rotation) => {
      const { pdf, bytes, editor } = await setup();
      const p = pdf.getPage(0);
      p.node.set(key('MediaBox'), pdf.context.obj([-30, 20, 570, 820]));
      p.node.set(key('CropBox'), pdf.context.obj([10, 40, 510, 780]));
      p.node.set(key('Rotate'), pdf.context.obj(rotation));
      p.node.set(key('UserUnit'), pdf.context.obj(2));
      p.node
        .lookup(key('Annots'), PDFArray)
        .lookup(0, PDFDict)
        .set(key('Rect'), pdf.context.obj([20, 60, 40, 80]));
      editor.setGeometries([readPageGeometry(p)]);
      const object = await text(editor, 'Position');
      expect(
        transformPoint(
          textVisibleMatrix(
            object,
            editor.geometry(editor.getSnapshot().pages[0]!),
          ),
          [0, 0],
        ),
      ).toEqual([30, 90]);
      editor.setText(editor.getSnapshot().pages[0]!.id, [object]);
      editor.select(0);
      editor.apply({ kind: 'resize', width: 400, height: 600, mode: 'fit' });
      const output = await exportPages(
        await pdf.save(),
        editor.getSnapshot().pages,
        () => {},
        () => {},
        provide,
      );
      const actual = await extract(output);
      expect(
        actual[0]!.items.some((i) => 'str' in i && i.str === 'Position'),
      ).toBe(true);
      const task = getDocument({ data: output.slice(), verbosity: 0 });
      try {
        const page = await (await task.promise).getPage(1);
        const item = (await page.getTextContent()).items.find(
          (v) => 'str' in v && v.str === 'Position',
        );
        if (!item || !('transform' in item))
          throw new Error('Missing placed text');
        const actualPoint = transformPoint(
          page.getViewport({ scale: 1 })
            .transform as unknown as AddedText['matrix'],
          [item.transform[4]!, item.transform[5]!],
        );
        const boxLayout = layoutText(
          (await fonts.get(object.style)).font,
          object,
        );
        const expected = transformPoint(
          textVisibleMatrix(
            object,
            editor.geometry(editor.getSnapshot().pages[0]!),
          ),
          [boxLayout.lines[0]!.x, boxLayout.lines[0]!.baseline],
        );
        expect(actualPoint[0]).toBeCloseTo(expected[0], 3);
        expect(actualPoint[1]).toBeCloseTo(expected[1], 3);
      } finally {
        await task.destroy();
      }
      expect(bytes.length).toBeGreaterThan(0);
    },
  );
  it('wraps whole combining clusters, preserves explicit newlines and applies alignment', async () => {
    const font = (await fonts.get(defaultTextStyle)).font;
    const box = {
      text: '日本語한국어 e\u0301\nSecond',
      style: { ...defaultTextStyle, align: 'right' as const },
      width: 80,
      height: 200,
    };
    const result = layoutText(font, box);
    expect(result.lines.length).toBeGreaterThan(2);
    expect(result.lines.map((l) => l.text).join('')).toBe(
      box.text.replace('\n', ''),
    );
    expect(
      result.lines.every((l) => Math.abs(l.x + l.width - box.width) < 0.001),
    ).toBe(true);
    expect(result.path).toContain('M');
  });
  it('refuses missing glyphs and overflowing boxes rather than dropping text', async () => {
    const { bytes, editor } = await setup();
    const object = await text(editor);
    editor.setText(editor.getSnapshot().pages[0]!.id, [
      { ...object, height: 1 },
    ]);
    await expect(
      exportPages(
        bytes,
        editor.getSnapshot().pages,
        () => {},
        () => {},
        provide,
      ),
    ).rejects.toMatchObject({ code: 'invalid-operation' });
    const style = { ...defaultTextStyle, font: 'liberation-serif' as const };
    const font = (await fonts.get(style)).font;
    expect(() =>
      layoutText(font, { text: '日本語', style, width: 200, height: 100 }),
    ).toThrow('unsupported-feature');
  });
  it('embeds font programs and a ToUnicode CMap, with vector text operators', async () => {
    const { bytes, editor } = await setup();
    editor.setText(editor.getSnapshot().pages[0]!.id, [
      await text(editor, 'Vector'),
    ]);
    const pdf = await PDFDocument.load(
      await exportPages(
        bytes,
        editor.getSnapshot().pages,
        () => {},
        () => {},
        provide,
      ),
    );
    const page = pdf.getPage(0),
      dict = page.node.Resources()!.lookup(key('Font'), PDFDict);
    const type0 = dict
      .entries()
      .map(([, v]) => pdf.context.lookup(v, PDFDict))
      .find((d) => d.get(key('Subtype')) === key('Type0'))!;
    expect(type0.has(key('ToUnicode'))).toBe(true);
    const descendant = type0
      .lookup(key('DescendantFonts'), PDFArray)
      .lookup(0, PDFDict);
    expect(
      descendant.lookup(key('FontDescriptor'), PDFDict).has(key('FontFile2')),
    ).toBe(true);
    const streams = page.node
      .lookup(key('Contents'), PDFArray)
      .asArray()
      .map((v) => {
        const stream = pdf.context.lookup(v);
        if (!(stream instanceof PDFRawStream))
          throw new Error('Expected raw content');
        return stream;
      });
    expect(
      streams
        .map((s) => new TextDecoder().decode(decodePDFRawStream(s).decode()))
        .join(''),
    ).toContain('Tj');
  });
});

it('independent qpdf/Poppler validate CJK/Latin subsets, all face styles and actual colored glyph positions', async () => {
  const { bytes, editor } = await setup();
  const base = await text(editor);
  const objects: AddedText[] = [];
  for (const font of ['noto-sans', 'liberation-serif'] as const)
    for (const [bold, italic] of [
      [false, false],
      [true, false],
      [false, true],
      [true, true],
    ]) {
      const i = objects.length;
      objects.push({
        ...base,
        id: `face-${i}`,
        text:
          font === 'noto-sans'
            ? '日本語 한국어 e\u0301 ＡＢ ｶﾀｶﾅ'
            : 'Latin e\u0301 123',
        style: {
          ...base.style,
          font,
          bold: bold!,
          italic: italic!,
          color: '#cc2233',
        },
        matrix: textPlacement(
          editor.geometry(editor.getSnapshot().pages[0]!),
          40,
          100 + i * 60,
        ),
      });
    }
  editor.setText(editor.getSnapshot().pages[0]!.id, objects);
  const output = await exportPages(
    bytes,
    editor.getSnapshot().pages,
    () => {},
    () => {},
    provide,
  );
  const dir = await mkdtemp(join(tmpdir(), 'pdfneko-text-'));
  try {
    const path = join(dir, 'result.pdf');
    await writeFile(path, output);
    execFileSync('qpdf', ['--check', path]);
    const extracted = execFileSync('pdftotext', ['-enc', 'UTF-8', path, '-'], {
      encoding: 'utf8',
    });
    expect(extracted.match(/日本語/g)).toHaveLength(4);
    expect(extracted.match(/한국어/g)).toHaveLength(4);
    expect(extracted.match(/Latin/g)).toHaveLength(4);
    const listing = execFileSync('pdffonts', [path], { encoding: 'utf8' });
    expect(listing.match(/PDFN[A-F]A\+/g)).toHaveLength(6);
    for (const row of listing.split('\n').filter((l) => l.includes('PDFN')))
      expect(row).toMatch(/yes\s+yes\s+yes/);
    execFileSync('pdftoppm', [
      '-r',
      '72',
      '-singlefile',
      path,
      join(dir, 'render'),
    ]);
    const ppm = await readFile(join(dir, 'render.ppm'));
    const header = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(
      ppm.subarray(0, 100).toString('ascii'),
    )!;
    expect(header).not.toBeNull();
    const width = Number(header[1]),
      height = Number(header[2]),
      offset = header[0].length;
    expect([width, height]).toEqual([600, 800]);
    for (let i = 0; i < 8; i++) {
      let colored = 0;
      for (let y = 100 + i * 60; y < 140 + i * 60; y++)
        for (let x = 35; x < 440; x++) {
          const n = offset + (y * width + x) * 3;
          if (ppm[n]! - ppm[n + 1]! > 40 && ppm[n]! - ppm[n + 2]! > 30)
            colored++;
        }
      expect(colored).toBeGreaterThan(100);
    }
    expect(output.length).toBeLessThan(250000);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
it('page duplication cannot bypass the text budget or change history on refusal', async () => {
  const { editor } = await setup();
  const object = { ...(await text(editor, 'a')), text: 'a'.repeat(10000) };
  editor.setText(editor.getSnapshot().pages[0]!.id, [object]);
  for (let i = 0; i < 4; i++) {
    editor.selectAll();
    editor.apply({ kind: 'duplicate' });
  }
  editor.selectAll();
  const before = editor.getSnapshot();
  expect(() => editor.apply({ kind: 'duplicate' })).toThrow('memory-pressure');
  expect(editor.getSnapshot()).toBe(before);
  expect(() => validateTextPlan([{ addedText: [object, object] }])).toThrow(
    'invalid-operation',
  );
});

it('blank insertion, reorder/extract, Crop/Resize and edits made after resize preserve logical text instances', async () => {
  const { bytes, editor } = await setup();
  editor.apply({
    kind: 'insertBlank',
    before: 0,
    width: 300,
    height: 400,
    count: 1,
  });
  const blank = editor.getSnapshot().pages[0]!;
  const first = await text(editor, 'Generated blank text');
  editor.setText(blank.id, [first]);
  editor.select(0);
  editor.apply({ kind: 'resize', width: 600, height: 800, mode: 'fit' });
  const after = await text(editor, 'Added after resize');
  editor.setText(blank.id, [
    ...editor.getSnapshot().pages[0]!.addedText!,
    { ...after, id: 'after' },
  ]);
  editor.apply({ kind: 'reorder', before: 2 });
  expect(editor.getSnapshot().pages[1]!.id).toBe(blank.id);
  const plan = editor.getSnapshot().pages.filter((p) => p.id === blank.id);
  const output = await exportPages(
    bytes,
    plan,
    () => {},
    () => {},
    provide,
  );
  const extracted = await extract(output);
  expect(extracted).toHaveLength(1);
  const strings = extracted[0]!.items
    .flatMap((v) => ('str' in v ? [v.str] : []))
    .join('');
  expect(strings).toContain('Generated blank text');
  expect(strings).toContain('Added after resize');
  expect(strings).not.toContain('Original vector text');
  editor.apply({ kind: 'delete' });
  expect(editor.getSnapshot().pages.some((p) => p.id === blank.id)).toBe(false);
  editor.undo();
  expect(editor.getSnapshot().pages[1]!.addedText).toEqual(plan[0]!.addedText);
});
