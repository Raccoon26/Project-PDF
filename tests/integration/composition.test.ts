import { describe, expect, it } from 'vitest';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFString,
  degrees,
} from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { inspectCompatibility } from '../../packages/mutation/src/compatibility';
import {
  composePdf,
  type ParsedSource,
} from '../../packages/mutation/src/composition-backend';
const key = PDFName.of;
async function source(id: string, count = 3): Promise<ParsedSource> {
  const pdf = await PDFDocument.create({ updateMetadata: false });
  pdf.setTitle(`${id} original`);
  pdf.setAuthor('Synthetic author');
  for (let i = 0; i < count; i++) {
    const page = pdf.addPage([300, 400]);
    page.drawText(`${id}${i + 1}`);
    if (i === 1) page.setRotation(degrees(90));
  }
  pdf.catalog.set(
    key('ViewerPreferences'),
    pdf.context.obj({ DisplayDocTitle: true }),
  );
  pdf.catalog.set(
    key('PageLabels'),
    pdf.context.obj({ Nums: [0, { S: 'r', P: PDFString.of(`${id}-`) }] }),
  );
  pdf.catalog.set(
    key('Names'),
    pdf.context.obj({
      Dests: {
        Names: [PDFString.of('chapter'), [pdf.getPage(count - 1).ref, 'Fit']],
      },
    }),
  );
  pdf.catalog.set(
    key('Outlines'),
    pdf.context.obj({
      First: pdf.context.register(
        pdf.context.obj({
          Title: PDFString.of('Last page'),
          Dest: PDFString.of('chapter'),
        }),
      ),
    }),
  );
  pdf.getPage(0).node.set(
    key('Annots'),
    pdf.context.obj([
      {
        Type: 'Annot',
        Subtype: 'Link',
        P: pdf.getPage(0).ref,
        Rect: [0, 0, 10, 10],
        Dest: PDFString.of('chapter'),
      },
      {
        Type: 'Annot',
        Subtype: 'Link',
        Rect: [10, 0, 20, 10],
        A: { S: 'URI', URI: PDFString.of('https://example.test') },
      },
    ]),
  );
  const parsed = await PDFDocument.load(await pdf.save(), {
    updateMetadata: false,
  });
  return {
    id,
    name: `${id}.pdf`,
    pdf: parsed,
    compatibility: inspectCompatibility(parsed),
  };
}
const page = (sourceId: string, sourceIndex: number, rotation = 0) => ({
  kind: 'source' as const,
  sourceId,
  sourceIndex,
  rotation,
  id: `${sourceId}-${sourceIndex}-${rotation}`,
});
async function textAndLinks(bytes: Uint8Array<ArrayBuffer>) {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const pdf = await task.promise;
    const text: string[] = [],
      annotations: unknown[][] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const p = await pdf.getPage(i);
      text.push(
        (await p.getTextContent()).items
          .map((item) => ('str' in item ? item.str : ''))
          .join(''),
      );
      annotations.push(await p.getAnnotations());
    }
    return {
      text,
      annotations,
      labels: await pdf.getPageLabels(),
      outline: await pdf.getOutline(),
      metadata: await pdf.getMetadata(),
    };
  } finally {
    await task.destroy();
  }
}

describe('real cross-document composition and preservation', () => {
  it('interleaves equal-sized sources and validates exact content order through independent PDF.js', async () => {
    const a = await source('A'),
      b = await source('B');
    const before = a.pdf.getPageCount();
    const { bytes, warnings } = await composePdf(
      [a, b],
      [
        page('B', 0),
        page('A', 1, 90),
        page('A', 2),
        page('B', 2),
        page('A', 0),
      ],
      'combined.pdf',
      () => {},
    );
    const reopened = await PDFDocument.load(bytes),
      independent = await textAndLinks(bytes);
    expect(independent.text).toEqual(['B1', 'A2', 'A3', 'B3', 'A1']);
    expect(reopened.getPages().map((p) => p.getRotation().angle)).toEqual([
      0, 180, 0, 0, 0,
    ]);
    expect(independent.labels).toEqual([
      'B-i',
      'A-ii',
      'A-iii',
      'B-iii',
      'A-i',
    ]);
    const annots = reopened.getPage(0).node.lookup(key('Annots'), PDFArray);
    const internal = reopened.context.lookup(annots.get(0), PDFDict);
    expect(internal.get(key('P'))).toBe(reopened.getPage(0).ref);
    expect(internal.lookup(key('Dest'), PDFArray).get(0)).toBe(
      reopened.getPage(3).ref,
    );
    expect(independent.outline?.map((o) => o.title)).toEqual([
      'A.pdf',
      'B.pdf',
    ]);
    expect(reopened.getTitle()).toBe('combined');
    expect(reopened.getAuthor()).toBeUndefined();
    expect(warnings).toEqual(['merge-metadata']);
    expect(a.pdf.getPageCount()).toBe(before);
    expect(a.pdf.getPage(0).node.lookup(key('Annots'), PDFArray).size()).toBe(
      2,
    );
  });
  it('remaps surviving targets, removes missing targets with warning and preserves URI links/metadata', async () => {
    const a = await source('A');
    const { bytes, warnings } = await composePdf(
      [a],
      [page('A', 0), page('A', 1)],
      'A-001.pdf',
      () => {},
    );
    const output = await PDFDocument.load(bytes),
      independent = await textAndLinks(bytes);
    expect(output.getTitle()).toBe('A original');
    expect(output.getAuthor()).toBe('Synthetic author');
    expect(independent.text).toEqual(['A1', 'A2']);
    expect(independent.annotations[0]).toHaveLength(1);
    expect(independent.annotations[0]![0]).toMatchObject({
      url: 'https://example.test/',
    });
    expect(independent.outline).toBeNull();
    expect(warnings).toEqual(['removed-destination']);
  });
  it('duplicates annotation ownership safely and sends internal links to first surviving target instance', async () => {
    const a = await source('A');
    const { bytes } = await composePdf(
      [a],
      [page('A', 0), page('A', 2), page('A', 0, 90), page('A', 2, 180)],
      'copy.pdf',
      () => {},
    );
    const output = await PDFDocument.load(bytes);
    for (const i of [0, 2]) {
      const array = output.getPage(i).node.lookup(key('Annots'), PDFArray),
        annotation = output.context.lookup(array.get(0), PDFDict);
      expect(annotation.get(key('P'))).toBe(output.getPage(i).ref);
      expect(annotation.lookup(key('Dest'), PDFArray).get(0)).toBe(
        output.getPage(1).ref,
      );
    }
    expect((await textAndLinks(bytes)).text).toEqual(['A1', 'A3', 'A1', 'A3']);
  });
  it('keeps local text/popup ownership and appearance relationships within duplicated pages', async () => {
    const a = await source('A');
    const text = a.pdf.context.obj({
      Type: 'Annot',
      Subtype: 'Text',
      Rect: [0, 0, 10, 10],
      Contents: PDFString.of('Synthetic note'),
    });
    const popup = a.pdf.context.obj({
      Type: 'Annot',
      Subtype: 'Popup',
      Rect: [10, 10, 50, 50],
    });
    const tr = a.pdf.context.register(text),
      pr = a.pdf.context.register(popup);
    text.set(key('Popup'), pr);
    popup.set(key('Parent'), tr);
    a.pdf.getPage(0).node.set(key('Annots'), a.pdf.context.obj([tr, pr]));
    const inspected = { ...a, compatibility: inspectCompatibility(a.pdf) };
    const { bytes } = await composePdf(
      [inspected],
      [page('A', 0), page('A', 0, 90)],
      'copy.pdf',
      () => {},
    );
    const output = await PDFDocument.load(bytes);
    for (const p of output.getPages()) {
      const annotations = p.node.lookup(key('Annots'), PDFArray),
        note = output.context.lookup(annotations.get(0), PDFDict),
        other = output.context.lookup(annotations.get(1), PDFDict);
      expect(note.get(key('Popup'))).toBe(annotations.get(1));
      expect(other.get(key('Parent'))).toBe(annotations.get(0));
      expect(note.get(key('P'))).toBe(p.ref);
    }
  });
  it('rejects invalid plans and conflicting color intents without producing a fake success', async () => {
    const a = await source('A'),
      b = await source('B');
    await expect(
      composePdf([a], [page('missing', 0)], 'x.pdf', () => {}),
    ).rejects.toMatchObject({ code: 'invalid-operation' });
    a.pdf.catalog.set(key('OutputIntents'), a.pdf.context.obj([]));
    await expect(
      composePdf([a, b], [page('A', 0), page('B', 0)], 'x.pdf', () => {}),
    ).rejects.toMatchObject({
      reason: 'catalog-conflict',
      feature: 'OutputIntents',
    });
  });
});
