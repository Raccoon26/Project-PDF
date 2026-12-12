import { describe, expect, it } from 'vitest';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFString,
} from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  httpLink,
  pageLabel,
  type LogicalPage,
  type NavigationEdits,
  type PageDestination,
} from '@pdf/pdf-core';
import { exportPages } from '../../packages/mutation/src/backend';
import { inspectCompatibility } from '../../packages/mutation/src/compatibility';
import { readNavigation } from '../../packages/mutation/src/navigation-pdf';
import { PageEditor } from '@pdf/viewer';

const key = PDFName.of;
const fit = (pageId: string): PageDestination => ({
  kind: 'page',
  pageId,
  mode: 'Fit',
  values: [],
});
const page = (sourceIndex: number): LogicalPage => ({
  kind: 'source',
  sourceIndex,
  id: String(sourceIndex + 1),
  rotation: 0,
});
async function source() {
  const pdf = await PDFDocument.create();
  for (let i = 1; i <= 3; i++) pdf.addPage().drawText(`Original page ${i}`);
  const first = pdf.getPage(0);
  first.node.set(
    key('Annots'),
    pdf.context.obj([
      {
        Type: 'Annot',
        Subtype: 'Link',
        Rect: [10, 10, 20, 20],
        A: { S: 'URI', URI: PDFString.of('https://example.test/existing') },
      },
    ]),
  );
  return pdf.save();
}

describe('PDF navigation editing', () => {
  it('renames Unicode destinations through shared history and protects referenced names', async () => {
    const input = await source();
    const initial = await exportPages(
      input,
      [page(0), page(1), page(2)],
      () => {},
      undefined,
      undefined,
      {
        names: [
          { name: '章 1', target: fit('2') },
          { name: '章 10', target: fit('3') },
        ],
        bookmarks: [
          {
            id: 'root',
            parent: null,
            title: '장',
            expanded: true,
            target: { kind: 'named', name: '章 1' },
          },
        ],
      },
    );
    const document = await PDFDocument.load(initial);
    const sourceNavigation = readNavigation(
      document,
      inspectCompatibility(document),
    );
    expect(sourceNavigation.names.map((item) => item.name)).toEqual([
      '章 1',
      '章 10',
    ]);
    const editor = new PageEditor();
    editor.reset(3);
    editor.setNavigationSource(sourceNavigation);
    expect(editor.changeDestination('章 1', null)).toBe(false);
    expect(
      editor.changeDestination('章 1', { name: '목차', target: fit('2') }),
    ).toBe(true);
    expect(editor.bookmarks()[0]?.target).toEqual({
      kind: 'named',
      name: '목차',
    });
    expect(editor.undo()).toBe(true);
    expect(editor.bookmarks()[0]?.target).toEqual({
      kind: 'named',
      name: '章 1',
    });
    expect(editor.redo()).toBe(true);
    const snapshot = editor.getSnapshot();
    const bytes = await exportPages(
      initial,
      snapshot.pages,
      () => {},
      undefined,
      undefined,
      snapshot.navigation,
    );
    const reopened = await PDFDocument.load(bytes);
    const navigation = readNavigation(reopened, inspectCompatibility(reopened));
    expect(navigation.bookmarks[0]?.target).toEqual({
      kind: 'named',
      name: '목차',
    });
    expect(navigation.names.map((item) => item.name).sort()).toEqual([
      '章 10',
      '목차',
    ]);
    editor.reset(1);
    expect(editor.bookmarks()).toEqual([]);
    expect(editor.getSnapshot().dirty).toBe(false);
  });
  it('writes links, Unicode named destinations, collapsed nested bookmarks and standard page label ranges', async () => {
    const input = await source();
    const navigation: NavigationEdits = {
      links: {
        '1': [
          {
            id: 'link-0',
            slot: 0,
            rect: [30, 30, 110, 52],
            modified: true,
            width: 1.25,
            color: [0, 0.5, 1],
            highlight: 'O',
            quads: [30, 52, 110, 52, 30, 30, 110, 30],
            target: { kind: 'url', url: 'https://example.test/verified' },
          },
          {
            id: 'new',
            rect: [30, 60, 110, 80],
            modified: true,
            width: 0,
            color: [0, 0, 0],
            highlight: 'I',
            target: { kind: 'named', name: '章 한국어' },
          },
        ],
      },
      names: [
        {
          name: '章 한국어',
          target: {
            kind: 'page',
            pageId: '3',
            mode: 'XYZ',
            values: [30, 400, null],
          },
        },
      ],
      bookmarks: [
        {
          id: 'a',
          parent: null,
          title: '概要',
          expanded: false,
          target: fit('1'),
        },
        {
          id: 'b',
          parent: 'a',
          title: '장',
          expanded: true,
          target: { kind: 'named', name: '章 한국어' },
        },
        {
          id: 'c',
          parent: 'b',
          title: 'Nested',
          expanded: true,
          target: fit('2'),
        },
      ],
      labels: [
        { pageId: '1', style: '', prefix: '표지', start: 1 },
        { pageId: '3', style: 'r', prefix: '目次-', start: 4 },
      ],
    };
    const bytes = await exportPages(
      input,
      [page(0), page(2), page(1)],
      () => {},
      undefined,
      undefined,
      navigation,
    );
    const reopened = await PDFDocument.load(bytes);
    const root = reopened.catalog.lookup(key('Outlines'), PDFDict);
    const item = root.lookup(key('First'), PDFDict);
    expect(root.lookup(key('Count'), PDFNumber).asNumber()).toBe(1);
    expect(item.lookup(key('Count'), PDFNumber).asNumber()).toBe(-2);
    const labels = reopened.catalog
      .lookup(key('PageLabels'), PDFDict)
      .lookup(key('Nums'), PDFArray);
    expect(labels.lookup(3, PDFDict).get(key('S'))).toBe(key('r'));
    const projection = readNavigation(reopened, inspectCompatibility(reopened));
    expect(projection.links[0]![0]).toMatchObject({
      rect: [30, 30, 110, 52],
      highlight: 'O',
      width: 1.25,
    });
    expect(projection.bookmarks.map((item) => item.parent)).toEqual([
      null,
      'outline-0',
      'outline-1',
    ]);
    const task = getDocument({ data: bytes.slice(), verbosity: 0 });
    try {
      const independent = await task.promise;
      const first = await independent.getPage(1);
      expect(await first.getAnnotations()).toMatchObject([
        { subtype: 'Link', url: 'https://example.test/verified' },
        { subtype: 'Link', dest: '章 한국어' },
      ]);
      const dest = await independent.getDestination('章 한국어');
      expect(dest?.slice(1)).toMatchObject([{ name: 'XYZ' }, 30, 400, null]);
      expect(await independent.getPageIndex(dest![0])).toBe(1);
      expect(await independent.getPageLabels()).toEqual([
        '표지',
        '目次-iv',
        '目次-v',
      ]);
      expect((await independent.getOutline())?.[0]?.items[0]?.title).toBe('장');
      expect((await first.getTextContent()).items).toMatchObject([
        { str: 'Original page 1' },
      ]);
    } finally {
      await task.destroy();
    }
  });

  it('reports deleted logical destinations without substituting another page and keeps unrelated links', async () => {
    const reports: string[] = [];
    const bytes = await exportPages(
      await source(),
      [page(0), page(2)],
      () => {},
      (warnings) => reports.push(...warnings),
      undefined,
      {
        links: {
          '1': [
            {
              id: 'link-0',
              slot: 0,
              rect: [10, 10, 20, 20],
              width: 0,
              color: [0, 0, 0],
              highlight: 'I',
            },
            {
              id: 'gone',
              rect: [10, 30, 20, 40],
              modified: true,
              width: 0,
              color: [0, 0, 0],
              highlight: 'I',
              target: fit('2'),
            },
          ],
        },
      },
    );
    expect(reports).toEqual(['removed-destination']);
    const document = await PDFDocument.load(bytes);
    expect(
      readNavigation(document, inspectCompatibility(document)).links[0],
    ).toMatchObject([
      { target: { kind: 'url', url: 'https://example.test/existing' } },
    ]);
  });

  it('keeps URL acceptance offline and rejects disallowed protocols, credentials and direction overrides', () => {
    expect(httpLink('https://example.test/日本語?q=한국어')).toContain(
      '%E6%97%A5',
    );
    for (const url of [
      'javascript:alert(1)',
      'file:///a',
      'https://user:pass@example.test/',
      'https://example.test/\u202e',
      'https://example.test/\n',
    ])
      expect(httpLink(url)).toBeUndefined();
    expect(pageLabel({ style: 'a', prefix: 'A-', start: 27 })).toBe('A-aa');
    expect(pageLabel({ style: '', prefix: '表紙', start: 1 }, 7)).toBe('表紙');
  });

  it('preserves passive form and foreign catalog objects during an order-preserving navigation save', async () => {
    const pdf = await PDFDocument.load(await source(), {
      updateMetadata: false,
    });
    const first = pdf.getPage(0);
    const appearance = pdf.context.register(
      pdf.context.flateStream('q Q', {
        Type: 'XObject',
        Subtype: 'Form',
        BBox: [0, 0, 100, 20],
      }),
    );
    const field = pdf.context.register(
      pdf.context.obj({
        Type: 'Annot',
        Subtype: 'Widget',
        FT: 'Tx',
        T: PDFString.of('Local form'),
        V: PDFString.of('Keep the field'),
        Rect: [30, 80, 130, 100],
        P: first.ref,
        AP: { N: appearance },
      }),
    );
    first.node.lookup(key('Annots'), PDFArray).push(field);
    pdf.catalog.set(key('AcroForm'), pdf.context.obj({ Fields: [field] }));
    const custom = pdf.context.register(
      pdf.context.obj({ Marker: PDFString.of('Opaque name tree entry') }),
    );
    pdf.catalog.set(key('Names'), pdf.context.obj({ PrivateTable: custom }));
    const original = await pdf.save({ updateFieldAppearances: false });
    const parsed = await PDFDocument.load(original);
    const fields = parsed.catalog.get(key('AcroForm'));
    const contents = parsed.getPage(0).node.get(key('Contents'))!.toString();
    const bytes = await exportPages(
      original,
      [page(0), page(1), page(2)],
      () => {},
      undefined,
      undefined,
      {
        names: [{ name: '보존', target: fit('2') }],
        labels: [{ pageId: '1', prefix: '表', style: '', start: 1 }],
      },
    );
    const actual = await PDFDocument.load(bytes);
    expect(actual.catalog.get(key('AcroForm'))?.toString()).toBe(
      fields?.toString(),
    );
    expect(
      actual.context
        .lookup(field, PDFDict)
        .lookup(key('V'), PDFString)
        .decodeText(),
    ).toBe('Keep the field');
    expect(actual.getPage(0).node.get(key('Contents'))!.toString()).toBe(
      contents,
    );
    const names = actual.catalog.lookup(key('Names'), PDFDict);
    expect(names.get(key('PrivateTable'))?.toString()).toBe(custom.toString());
    expect(
      names
        .lookup(key('PrivateTable'), PDFDict)
        .lookup(key('Marker'), PDFString)
        .decodeText(),
    ).toBe('Opaque name tree entry');
  });

  it('preserves a page-local comment thread while rejecting a cross-page reply', async () => {
    const pdf = await PDFDocument.load(await source(), {
      updateMetadata: false,
    });
    const first = pdf.getPage(0);
    const parent = pdf.context.register(
      pdf.context.obj({
        Type: 'Annot',
        Subtype: 'Text',
        Rect: [30, 80, 50, 100],
        P: first.ref,
        Contents: PDFString.of('Parent comment'),
      }),
    );
    const popup = pdf.context.register(
      pdf.context.obj({
        Type: 'Annot',
        Subtype: 'Popup',
        Rect: [50, 80, 190, 180],
        P: first.ref,
        Parent: parent,
      }),
    );
    pdf.context.lookup(parent, PDFDict).set(key('Popup'), popup);
    const reply = pdf.context.register(
      pdf.context.obj({
        Type: 'Annot',
        Subtype: 'Text',
        Rect: [30, 120, 50, 140],
        P: first.ref,
        IRT: parent,
        Contents: PDFString.of('Reply'),
      }),
    );
    const array = first.node.lookup(key('Annots'), PDFArray);
    for (const ref of [parent, popup, reply]) array.push(ref);
    const plan: NavigationEdits = {
      labels: [{ pageId: '1', style: 'D', prefix: '本-', start: 1 }],
    };
    const save = async () =>
      exportPages(
        await pdf.save(),
        [page(0), page(1), page(2)],
        () => {},
        undefined,
        undefined,
        plan,
      );
    const result = await PDFDocument.load(await save());
    expect(result.context.lookup(reply, PDFDict).get(key('IRT'))).toBe(parent);
    expect(result.context.lookup(popup, PDFDict).get(key('Parent'))).toBe(
      parent,
    );
    // Only the reply moves. The restricted path must refuse a reference off the page.
    array.remove(array.size() - 1);
    pdf.getPage(1).node.addAnnot(reply);
    pdf.context.lookup(reply, PDFDict).set(key('P'), pdf.getPage(1).ref);
    await expect(save()).rejects.toMatchObject({
      reason: 'annotation-relationship',
    });
  });
});
