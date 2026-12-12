import { describe, expect, it, vi } from 'vitest';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFRawStream,
  PDFString,
} from 'pdf-lib';
import {
  annotationPolicy,
  validateAnnotation,
  type AnnotationQuad,
  type LogicalPage,
  type PdfAnnotation,
} from '@pdf/pdf-core';
import { PageEditor } from '@pdf/viewer';
import { readAnnotations } from '../../packages/mutation/src/annotation-pdf';
import { exportPages } from '../../packages/mutation/src/backend';
import { key } from '../../packages/mutation/src/compatibility';
import { readPageGeometry } from '../../packages/mutation/src/page-geometry';

const quads: readonly AnnotationQuad[] = [
  [
    [40, 190],
    [110, 190],
    [40, 174],
    [110, 174],
  ],
  [
    [40, 164],
    [92, 164],
    [40, 149],
    [92, 149],
  ],
];
const properties = {
  color: '#d48025',
  opacity: 0.62,
  width: 2,
  date: 1797024000000,
};
const note: PdfAnnotation = {
  ...properties,
  id: 'memo',
  kind: 'Text',
  box: [120, 180, 140, 200],
  contents: '日本語\n한국어\nEnglish 🐈 <script>text only</script>',
};
const ink: PdfAnnotation = {
  ...properties,
  id: 'stroke',
  kind: 'Ink',
  strokes: [
    [
      [44, 106, 0.3],
      [66, 119, 0.8],
      [95, 102, 0.5],
    ],
    [[113, 106]],
  ],
};
const markup = (
  kind: 'Highlight' | 'Underline' | 'StrikeOut',
): PdfAnnotation => ({
  ...properties,
  id: kind,
  kind,
  quads,
});
function plan(...values: PdfAnnotation[]): LogicalPage[] {
  return [
    {
      kind: 'source',
      id: 'one',
      sourceIndex: 0,
      rotation: 0,
      annotations: values.map((value) => ({ id: value.id, value })),
    },
  ];
}
const save = (bytes: Uint8Array, pages: readonly LogicalPage[]) =>
  exportPages(bytes, pages, () => {});

describe('DEV-09 real PDF annotation output', () => {
  it('serializes all five subtypes and real appearances without changing original content', async () => {
    const source = await PDFDocument.create();
    const page = source.addPage([300, 340]);
    page.drawText('Original selectable content', { x: 40, y: 190 });
    const bytes = await source.save();
    const output = await save(
      bytes,
      plan(
        markup('Highlight'),
        markup('Underline'),
        markup('StrikeOut'),
        ink,
        note,
      ),
    );
    const pdf = await PDFDocument.load(output);
    const annotations = pdf.getPage(0).node.lookup(key('Annots'), PDFArray);
    const ref = pdf.getPage(0).ref;
    const expected = ['Highlight', 'Underline', 'StrikeOut', 'Ink', 'Text'];
    expect(annotations.size()).toBe(5);
    annotations.asArray().forEach((value, index) => {
      const dict = pdf.context.lookup(value, PDFDict);
      expect(dict.get(key('Subtype'))).toBe(key(expected[index]!));
      expect(dict.get(key('P'))).toBe(ref);
      expect(dict.get(key('M'))).toBeInstanceOf(PDFString);
      expect(dict.has(key('T'))).toBe(false);
      const ap = dict.lookup(key('AP'), PDFDict).lookup(key('N'));
      expect(ap).toBeInstanceOf(PDFRawStream);
      if (!(ap instanceof PDFRawStream))
        throw new Error('Missing annotation appearance');
      expect(ap.contents.length).toBeGreaterThan(20);
      expect(ap.dict.get(key('Subtype'))).toBe(key('Form'));
    });
    const imported = readAnnotations(pdf)[0]!;
    expect(imported[0]).toMatchObject({
      kind: 'Highlight',
      quads,
      opacity: 0.62,
    });
    expect(imported[3]).toMatchObject({
      kind: 'Ink',
      strokes: [
        [
          [44, 106],
          [66, 119],
          [95, 102],
        ],
        [
          [113, 106],
          [113, 106],
        ],
      ],
    });
    expect(imported[4]).toMatchObject({
      kind: 'Text',
      contents: note.contents,
    });
    const getContent = (doc: PDFDocument) =>
      doc
        .getPage(0)
        .node.lookup(key('Contents'), PDFArray)
        .lookup(0, PDFRawStream).contents;
    expect(getContent(pdf)).toEqual(getContent(await PDFDocument.load(bytes)));
  });

  it('edits and deletes imported notes while preserving unknown subtypes and indirect references', async () => {
    const before = await PDFDocument.create();
    const page = before.addPage();
    const external = before.context.register(
      before.context.obj({
        Type: 'Annot',
        Subtype: 'CustomReview',
        Rect: [22, 50, 35, 65],
        Custom: PDFString.of('retain'),
      }),
    );
    const memo = before.context.register(
      before.context.obj({
        Type: 'Annot',
        Subtype: 'Text',
        Rect: [40, 90, 61, 111],
        NM: PDFString.of('foreign-id'),
        Contents: PDFHexString.fromText('外部 메모'),
        T: PDFHexString.fromText('Original author'),
      }),
    );
    page.node.set(key('Annots'), before.context.obj([external, memo]));
    before.catalog.set(
      key('OCProperties'),
      before.context.obj({ OCGs: [], D: { Order: [] } }),
    );
    const raw = await before.save();
    const source = readAnnotations(await PDFDocument.load(raw))[0]![0]!;
    const changes: LogicalPage[] = [
      {
        kind: 'source',
        id: 'one',
        sourceIndex: 0,
        rotation: 0,
        annotations: [
          {
            id: source.id,
            slot: source.source!.slot,
            value: {
              ...(source as Extract<PdfAnnotation, { kind: 'Text' }>),
              contents: 'Updated 한국어',
            },
          },
        ],
      },
    ];
    const saved = await save(raw, changes);
    const reopened = await PDFDocument.load(saved);
    expect(reopened.catalog.get(key('OCProperties'))?.toString()).toBe(
      before.catalog.get(key('OCProperties'))?.toString(),
    );
    expect(reopened.context.lookup(external)?.toString()).toBe(
      before.context.lookup(external)?.toString(),
    );
    const updated = reopened.context.lookup(memo, PDFDict);
    expect(updated.lookup(key('NM'), PDFString).decodeText()).toBe(
      'foreign-id',
    );
    expect(updated.lookup(key('T'), PDFHexString).decodeText()).toBe(
      'Original author',
    );
    expect(updated.lookup(key('Contents'), PDFHexString).decodeText()).toBe(
      'Updated 한국어',
    );
    const removed = await save(saved, [
      {
        ...changes[0]!,
        annotations: [{ id: source.id, slot: 1, value: null }],
      },
    ]);
    const after = await PDFDocument.load(removed);
    expect(
      after.getPage(0).node.lookup(key('Annots'), PDFArray).asArray(),
    ).toEqual([external]);
    expect(after.context.lookup(memo)).toBeUndefined();
    await expect(
      save(raw, [{ ...changes[0]!, rotation: 90 }]),
    ).rejects.toThrow();
  });

  it('shares annotation history and remaps annotation geometry through crop, resize, duplicate and rotate', async () => {
    const source = await PDFDocument.create();
    source.addPage([300, 340]);
    const editor = new PageEditor();
    editor.reset(1);
    editor.setGeometries(source.getPages().map(readPageGeometry));
    const id = editor.getSnapshot().pages[0]!.id;
    expect(editor.changeAnnotation(id, ink.id, ink)).toBe(true);
    expect(editor.undo()).toBe(true);
    expect(editor.getSnapshot().dirty).toBe(false);
    expect(editor.redo()).toBe(true);
    editor.select(0);
    editor.apply({
      kind: 'crop',
      margins: { left: 20, top: 20, right: 20, bottom: 20 },
    });
    editor.apply({ kind: 'resize', width: 520, height: 600, mode: 'fit' });
    editor.apply({ kind: 'duplicate' });
    editor.apply({ kind: 'rotate', degrees: 90 });
    const pages = editor.getSnapshot().pages;
    const output = await PDFDocument.load(
      await save(await source.save(), pages),
    );
    expect(output.getPageCount()).toBe(2);
    expect(output.getPage(1).getRotation().angle).toBe(90);
    const result = readAnnotations(output);
    expect(result[0]?.[0]).toMatchObject({
      kind: 'Ink',
      strokes: [
        [
          [48, 172],
          [92, 198],
          [150, 164],
        ],
        [
          [186, 172],
          [186, 172],
        ],
      ],
    });
    expect(result[1]?.[0]).toMatchObject({
      kind: 'Ink',
      strokes: result[0]?.[0]?.kind === 'Ink' ? result[0][0].strokes : [],
    });
    expect(result[0]?.[0]?.source?.renderId).not.toBe(
      result[1]?.[0]?.source?.renderId,
    );
  });

  it('keeps form widgets, internal destinations, tagged structure and metadata during annotation-only save', async () => {
    const source = await PDFDocument.create({ updateMetadata: false });
    const first = source.addPage([300, 340]);
    const next = source.addPage([300, 340]);
    const normal = source.context.register(
      source.context.flateStream('q Q', {
        Type: 'XObject',
        Subtype: 'Form',
        BBox: [0, 0, 100, 20],
      }),
    );
    const field = source.context.register(
      source.context.obj({
        Type: 'Annot',
        Subtype: 'Widget',
        FT: 'Tx',
        T: PDFString.of('Field'),
        V: PDFString.of('Original value'),
        Rect: [35, 80, 135, 100],
        P: first.ref,
        AP: { N: normal },
      }),
    );
    const link = source.context.register(
      source.context.obj({
        Type: 'Annot',
        Subtype: 'Link',
        Rect: [40, 120, 160, 144],
        P: first.ref,
        Dest: [next.ref, 'Fit'],
      }),
    );
    first.node.set(key('Annots'), source.context.obj([field, link]));
    source.catalog.set(
      key('AcroForm'),
      source.context.obj({ Fields: [field] }),
    );
    source.catalog.set(key('MarkInfo'), source.context.obj({ Marked: true }));
    source.catalog.set(
      key('StructTreeRoot'),
      source.context.obj({ Type: 'StructTreeRoot', K: [] }),
    );
    source.catalog.set(
      key('ViewerPreferences'),
      source.context.obj({ DisplayDocTitle: true }),
    );
    source.setTitle('Keep PDF metadata');
    const pages = [
      ...plan(note),
      { kind: 'source', id: 'two', sourceIndex: 1, rotation: 0 },
    ] as const;
    const reopened = await PDFDocument.load(
      await save(await source.save({ updateFieldAppearances: false }), pages),
    );
    expect(
      reopened
        .getPage(0)
        .node.lookup(key('Annots'), PDFArray)
        .asArray()
        .slice(0, 2),
    ).toEqual([field, link]);
    expect(
      reopened.context
        .lookup(field, PDFDict)
        .lookup(key('V'), PDFString)
        .decodeText(),
    ).toBe('Original value');
    expect(
      reopened.context
        .lookup(link, PDFDict)
        .lookup(key('Dest'), PDFArray)
        .get(0),
    ).toBe(next.ref);
    expect(reopened.catalog.get(key('StructTreeRoot'))?.toString()).toBe(
      source.catalog.get(key('StructTreeRoot'))?.toString(),
    );
    expect(reopened.getTitle()).toBe('Keep PDF metadata');
    expect(readAnnotations(reopened)[0]).toHaveLength(1);
  });

  it('rejects nonfinite, degenerate, oversized and malformed annotation data', () => {
    expect(() => validateAnnotation({ ...ink, opacity: NaN })).toThrow();
    expect(() =>
      validateAnnotation({ ...note, color: 'url(invalid)' }),
    ).toThrow();
    expect(() => validateAnnotation({ ...note, box: [0, 0, 0, 10] })).toThrow();
    expect(() =>
      validateAnnotation({
        ...note,
        contents: 'a'.repeat(annotationPolicy.maxNote + 1),
      }),
    ).toThrow();
    expect(() =>
      validateAnnotation({ ...ink, strokes: [[[2, Infinity]]] }),
    ).toThrow();
  });

  it('keeps creation time across local edits and updates the modification time', async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage();
    const editor = new PageEditor();
    editor.reset(1);
    const page = editor.getSnapshot().pages[0]!.id;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1797024000000);
    try {
      editor.changeAnnotation(page, note.id, note);
      clock.mockReturnValue(1797027600000);
      editor.changeAnnotation(page, note.id, { ...note, color: '#1565c0' });
    } finally {
      clock.mockRestore();
    }
    const bytes = await save(await pdf.save(), editor.getSnapshot().pages);
    const reopened = await PDFDocument.load(bytes);
    const dict = reopened
      .getPage(0)
      .node.lookup(key('Annots'), PDFArray)
      .lookup(0, PDFDict);
    expect(
      dict.lookup(key('CreationDate'), PDFString).decodeDate().valueOf(),
    ).toBe(1797024000000);
    expect(dict.lookup(key('M'), PDFString).decodeDate().valueOf()).toBe(
      1797027600000,
    );
  });

  it('refuses a resize that would reveal a clipped newly added annotation', async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage([300, 300]);
    const editor = new PageEditor();
    editor.reset(1);
    editor.setGeometries(pdf.getPages().map(readPageGeometry));
    const id = editor.getSnapshot().pages[0]!.id;
    editor.changeAnnotation(id, note.id, { ...note, box: [10, 120, 30, 140] });
    editor.select(0);
    editor.apply({
      kind: 'crop',
      margins: { left: 20, right: 0, top: 0, bottom: 0 },
    });
    const checkpoint = editor.getSnapshot();
    expect(() =>
      editor.apply({ kind: 'resize', width: 480, height: 500, mode: 'fit' }),
    ).toThrow(expect.objectContaining({ reason: 'annotation-geometry' }));
    expect(editor.getSnapshot()).toBe(checkpoint);
  });

  it('retains the existing signature and unsafe-action refusals even for annotation-only saves', async () => {
    for (const [name, value] of [
      ['Perms', { DocMDP: { Type: 'Sig', ByteRange: [0, 40, 100, 200] } }],
      ['OpenAction', { S: 'JavaScript', JS: PDFString.of('fixture') }],
    ] as const) {
      const pdf = await PDFDocument.create();
      pdf.addPage();
      pdf.catalog.set(PDFName.of(name), pdf.context.obj(value));
      await expect(save(await pdf.save(), plan(note))).rejects.toThrow();
    }
  });
});
