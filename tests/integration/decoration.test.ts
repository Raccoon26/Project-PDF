import { readFile } from 'node:fs/promises';
import {
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  degrees,
  type PDFObject,
} from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import {
  decorationMatrices,
  defaultTextStyle,
  scopePages,
  type Decoration,
  type DecorationBase,
  type DecorationPlan,
  type LogicalPage,
} from '@pdf/pdf-core';
import { PageEditor } from '@pdf/viewer';
import { exportPages } from '../../packages/mutation/src/backend';
import { composePdf } from '../../packages/mutation/src/composition-backend';
import { inspectCompatibility } from '../../packages/mutation/src/compatibility';
import {
  countForeignWatermarks,
  contents,
  ownerKey,
  readDecorationGraph,
} from '../../packages/mutation/src/decoration-pdf';
import { readPageGeometry } from '../../packages/mutation/src/page-geometry';

const key = PDFName.of;
const provide = (file: string) => readFile(`assets/fonts/${file}`);
const streamContents = (pdf: PDFDocument, ref: PDFObject) => {
  const stream = pdf.context.lookup(ref);
  if (!(stream instanceof PDFRawStream))
    throw new Error('Expected raw PDF stream');
  return stream.contents;
};
const base: DecorationBase = {
  id: 'dev11-text',
  pageIds: ['1', '3'],
  opacity: 0.5,
  angle: -30,
  layer: 'foreground',
  position: {
    horizontal: 'center',
    vertical: 'middle',
    margin: 12,
    units: 'points',
    x: 0,
    y: 0,
  },
};
const text: Decoration = {
  ...base,
  kind: 'text',
  text: '検証 한국어 PDF',
  width: 70,
  style: defaultTextStyle,
};
const page = (sourceIndex: number): LogicalPage => ({
  kind: 'source',
  sourceIndex,
  id: String(sourceIndex + 1),
  rotation: 0,
});
const pages = [page(0), page(1), page(2)];
const fields = pages.map(({ id }, index) => ({
  id,
  label: ['表紙', '둘째', 'iii'][index]!,
}));
async function source() {
  const pdf = await PDFDocument.create();
  const first = pdf.addPage([360, 500]);
  const next = pdf.addPage([380, 560]);
  const rotated = pdf.addPage([510, 350]);
  first.drawText('Original first content');
  next.drawText('Original second content');
  rotated.drawText('Original third content');
  rotated.setCropBox(10, 15, 470, 320);
  rotated.setRotation(degrees(90));
  rotated.node.set(key('UserUnit'), PDFNumber.of(1.25));
  first.node.addAnnot(
    pdf.context.register(
      pdf.context.obj({
        Type: 'Annot',
        Subtype: 'Link',
        Rect: [25, 20, 55, 38],
        P: first.ref,
        Dest: [rotated.ref, 'Fit'],
      }),
    ),
  );
  return pdf;
}
async function exportWith(
  bytes: Uint8Array,
  groups: readonly Decoration[],
  order = pages,
) {
  const plan: DecorationPlan = { groups, pages: fields };
  return exportPages(
    bytes,
    order,
    () => {},
    undefined,
    provide,
    undefined,
    true,
    plan,
  );
}

describe('document decorations', () => {
  it('writes editable standard content, preserves links and untouched streams, and shares fonts and images', async () => {
    const original = await source();
    const src = await original.save();
    const originalPdf = await PDFDocument.load(src);
    const fixture = await readFile('tests/fixtures/source/images/alpha.png');
    const image: Decoration = {
      ...base,
      id: 'dev11-image',
      kind: 'image',
      layer: 'background',
      width: 30,
      pageIds: ['1', '3'],
      repeat: { x: 200, y: 200 },
      asset: {
        id: 'image',
        blob: new Blob([fixture]),
        format: 'png',
        width: 120,
        height: 80,
        orientation: 1,
      },
    };
    const glyph: Decoration = {
      ...base,
      id: 'dev11-number',
      kind: 'number',
      template: '{label} / {total}',
      counter: 'label',
      start: 1,
      numberStyle: 'D',
      style: defaultTextStyle,
      position: { ...base.position, vertical: 'bottom' },
    };
    const running: Decoration = {
      ...base,
      id: 'dev11-running',
      kind: 'running',
      fields: ['{title}', '', '', '', '', '{page} / {count}'],
      title: '章 한국어',
      author: '',
      date: '',
      line: true,
      style: defaultTextStyle,
      angle: 0,
    };
    const bytes = await exportWith(src, [text, image, glyph, running]);
    const reopened = await PDFDocument.load(bytes);
    expect(
      readDecorationGraph(reopened)
        .groups.map((item) => item.id)
        .sort(),
    ).toEqual([image.id, glyph.id, running.id, text.id].sort());
    const ids = (subtype: string) =>
      reopened.context
        .enumerateIndirectObjects()
        .filter(
          ([, object]) =>
            (object instanceof PDFRawStream
              ? object.dict
              : object instanceof PDFDict
                ? object
                : undefined
            )?.get(key('Subtype')) === key(subtype),
        );
    // One full-color image and one PNG alpha mask, even with repetitions on two pages.
    expect(ids('Image')).toHaveLength(2);
    expect(ids('Type0')).toHaveLength(1);
    const unaffected = (pdf: PDFDocument) =>
      contents(pdf, pdf.getPage(1)).map((ref) =>
        Buffer.from(streamContents(pdf, ref)).toString('hex'),
      );
    expect(unaffected(reopened)).toEqual(unaffected(originalPdf));
    const task = getDocument({ data: bytes.slice(), verbosity: 0 });
    try {
      const pdf = await task.promise;
      const first = await pdf.getPage(1);
      const extract = (await first.getTextContent()).items
        .flatMap((entry) => ('str' in entry ? [entry.str] : []))
        .join('');
      expect(extract).toContain('検証');
      expect(extract).toContain('한국어');
      expect(extract).toContain('表紙');
      expect(await first.getAnnotations()).toMatchObject([{ subtype: 'Link' }]);
      const operators = await first.getOperatorList();
      expect(
        operators.fnArray.some(
          (op, i) =>
            op === OPS.beginMarkedContentProps &&
            operators.argsArray[i]?.[0] === 'PDFNekoD_dev11-text',
        ),
      ).toBe(true);
    } finally {
      await task.destroy();
    }
    const removed = await PDFDocument.load(await exportWith(bytes, []));
    expect(readDecorationGraph(removed).groups).toEqual([]);
    for (const [index, input] of originalPdf.getPages().entries()) {
      const streamBytes = (pdf: PDFDocument, p: typeof input) =>
        contents(pdf, p).map((ref) => streamContents(pdf, ref));
      expect(streamBytes(removed, removed.getPage(index))).toEqual(
        streamBytes(originalPdf, input),
      );
    }
    const imageDescriptor = contents(reopened, reopened.getPage(0))
      .map((ref) => reopened.context.lookup(ref))
      .flatMap((stream) =>
        stream instanceof PDFRawStream ? [stream.dict.get(ownerKey)] : [],
      )
      .find((ref): ref is PDFRef => {
        if (!(ref instanceof PDFRef)) return false;
        const stored = reopened.context.lookup(ref);
        return (
          stored instanceof PDFRawStream &&
          stored.dict.has(key('PDFNekoDecorationImage'))
        );
      });
    expect(imageDescriptor).toBeDefined();
    const descriptor = reopened.context.lookup(imageDescriptor) as PDFRawStream;
    const data = JSON.parse(new TextDecoder().decode(descriptor.contents));
    data.asset.width++;
    reopened.context.assign(
      imageDescriptor!,
      reopened.context.stream(JSON.stringify(data), {
        PDFNekoDecorationImage: descriptor.dict.get(
          key('PDFNekoDecorationImage'),
        ),
      }),
    );
    const recovered = readDecorationGraph(reopened).groups;
    expect(recovered.some((group) => group.id === image.id)).toBe(false);
    expect(recovered.some((group) => group.id === text.id)).toBe(true);
  });

  it('keeps form values and foreign Artifact content when decorating and reordering eligible documents', async () => {
    const pdf = await source();
    const page = pdf.getPage(0);
    const field = pdf.getForm().createTextField('Details.FormName');
    field.setText('Retained');
    field.addToPage(page, { x: 40, y: 80, width: 90, height: 22 });
    const externalMark = pdf.context.register(
      pdf.context.obj({
        Type: 'Annot',
        Subtype: 'Watermark',
        P: page.ref,
        Rect: [40, 80, 130, 102],
      }),
    );
    page.node.addAnnot(externalMark);
    const foreign = pdf.context.register(
      pdf.context.stream('/Artifact BMC\nq\nQ\nEMC\n'),
    );
    page.node.addContentStream(foreign);
    const input = await pdf.save();
    expect(() => inspectCompatibility(pdf)).toThrow(
      expect.objectContaining({ reason: 'forms-complex' }),
    );
    const written = await exportWith(input, [text]);
    const saved = await PDFDocument.load(written);
    expect(saved.getForm().getTextField('Details.FormName').getText()).toBe(
      'Retained',
    );
    expect(countForeignWatermarks(saved)).toBe(1);
    expect(contents(saved, saved.getPage(0))).toContain(foreign);
    expect(readDecorationGraph(saved).groups).toHaveLength(1);
    const removed = await PDFDocument.load(await exportWith(written, []));
    expect(countForeignWatermarks(removed)).toBe(1);
    expect(contents(removed, removed.getPage(0))).toContain(foreign);
    const editable = await source();
    const reordered = await PDFDocument.load(
      await exportWith(
        await editable.save(),
        [text],
        [pages[2]!, pages[1]!, pages[0]!],
      ),
    );
    expect(readDecorationGraph(reordered).groups[0]?.pageIds).toEqual([
      '1',
      '3',
    ]);
  });

  it('retains standard page marks during multi-source merge and split', async () => {
    const input = await (await source()).save();
    const left = await PDFDocument.load(await exportWith(input, [text]));
    const right = await PDFDocument.load(
      await exportWith(input, [{ ...text, id: 'second', text: '右側 한국어' }]),
    );
    const compose = (sources: readonly PDFDocument[], indexes: number[]) =>
      composePdf(
        sources.map((pdf, i) => ({
          id: String(i),
          name: '',
          pdf,
          compatibility: inspectCompatibility(pdf),
        })),
        indexes.map((sourceId, i) => ({
          kind: 'source',
          id: String(i + 1),
          sourceId: String(sourceId),
          sourceIndex: sourceId === 0 && sources.length === 1 ? 1 : 0,
          rotation: 0,
        })),
        '',
        () => {},
      );
    const merged = await PDFDocument.load(
      (await compose([left, right], [0, 1])).bytes,
    );
    expect(
      readDecorationGraph(merged).groups.map(({ id, pageIds }) => [
        id,
        pageIds,
      ]),
    ).toEqual([
      [text.id, ['1']],
      ['second', ['2']],
    ]);
    const split = await PDFDocument.load((await compose([merged], [0])).bytes);
    expect(
      readDecorationGraph(split).groups.map(({ id, pageIds }) => [id, pageIds]),
    ).toEqual([['second', ['1']]]);
  });

  it('deduplicates physical page ranges, keeps one undo transaction, and maps the display anchor through rotation', async () => {
    const editor = new PageEditor();
    editor.reset(1000);
    const { pages } = editor.getSnapshot();
    const targets = scopePages(
      pages,
      {
        range: 'custom',
        expression: '1-500, 400-1000',
        parity: 'odd',
        excludeFirst: true,
        excludeLast: false,
      },
      '1',
      new Set(),
    );
    expect([targets[0], targets.at(-1), targets.length]).toEqual([
      '3',
      '999',
      499,
    ]);
    editor.changeDecorations([{ ...text, pageIds: targets }]);
    expect(editor.undo()).toBe(true);
    expect(editor.getSnapshot().decorations).toEqual([]);
    expect(editor.redo()).toBe(true);
    editor.select(2);
    expect(editor.apply({ kind: 'duplicate' })).toBe(true);
    expect(editor.getSnapshot().decorations[0]?.pageIds).toContain('1001');
    const pdf = await source();
    const matrix = decorationMatrices(
      text,
      readPageGeometry(pdf.getPage(2)),
      { width: 150, height: 35, position: text.position },
      true,
    );
    expect(matrix).toHaveLength(1);
    expect(matrix[0]?.every(Number.isFinite)).toBe(true);
  });
});
