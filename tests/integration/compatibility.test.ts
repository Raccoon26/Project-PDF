import { describe, expect, it } from 'vitest';
import { PDFDocument, PDFName, PDFString, PDFNumber } from 'pdf-lib';
import { inspectCompatibility } from '../../packages/mutation/src/compatibility';

async function sample() {
  const pdf = await PDFDocument.create();
  pdf.addPage([300, 400]).drawText('A1');
  pdf.addPage([400, 500]).drawText('A2');
  return pdf;
}
describe('bounded compatibility classification', () => {
  it('accepts Office-like URI/internal links and common catalog data', async () => {
    const pdf = await sample();
    pdf.catalog.set(
      PDFName.of('ViewerPreferences'),
      pdf.context.obj({ DisplayDocTitle: true, Direction: 'L2R' }),
    );
    pdf.catalog.set(PDFName.of('PageLayout'), PDFName.of('SinglePage'));
    pdf.catalog.set(PDFName.of('PageMode'), PDFName.of('UseNone'));
    pdf.getPage(0).node.set(
      PDFName.of('Annots'),
      pdf.context.obj([
        {
          Type: 'Annot',
          Subtype: 'Link',
          Rect: [0, 0, 30, 20],
          P: pdf.getPage(0).ref,
          A: { S: 'URI', URI: PDFString.of('https://example.test') },
        },
        {
          Type: 'Annot',
          Subtype: 'Link',
          Rect: [0, 20, 30, 40],
          Dest: [pdf.getPage(1).ref, 'Fit'],
        },
        {
          Type: 'Annot',
          Subtype: 'Highlight',
          Rect: [0, 40, 30, 60],
          QuadPoints: [0, 60, 30, 60, 0, 40, 30, 40],
        },
      ]),
    );
    expect(inspectCompatibility(pdf).summary).toMatchObject({
      annotations: 3,
      internalLinks: 1,
    });
  });
  it('resolves named destinations, basic outline and original Roman/custom labels', async () => {
    const pdf = await sample();
    pdf.catalog.set(
      PDFName.of('Names'),
      pdf.context.obj({
        Dests: {
          Names: [
            PDFString.of('chapter'),
            [pdf.getPage(1).ref, 'XYZ', null, 500, null],
          ],
        },
      }),
    );
    const outline = pdf.context.obj({
      Title: PDFString.of('Chapter 2'),
      Dest: PDFString.of('chapter'),
    });
    pdf.catalog.set(
      PDFName.of('Outlines'),
      pdf.context.obj({ First: pdf.context.register(outline) }),
    );
    pdf.catalog.set(
      PDFName.of('PageLabels'),
      pdf.context.obj({
        Nums: [0, { S: 'r', P: PDFString.of('Intro-'), St: 2 }],
      }),
    );
    const result = inspectCompatibility(pdf);
    expect(result.outlines[0]!.destination!.index).toBe(1);
    expect(result.labels).toEqual(['Intro-ii', 'Intro-iii']);
  });
  it.each([
    ['JavaScript', 'action-unsafe'],
    ['Launch', 'action-unsafe'],
  ])('rejects %s without exposing action payloads', async (kind, reason) => {
    const pdf = await sample();
    pdf.catalog.set(
      PDFName.of('OpenAction'),
      pdf.context.obj({ S: kind, JS: PDFString.of('private test contents') }),
    );
    expect(() => inspectCompatibility(pdf)).toThrow(
      expect.objectContaining({ reason }),
    );
  });
  it.each([
    ['RichMedia', 'annotation-unsupported'],
    ['Widget', 'annotation-unsupported'],
  ])('names unsupported annotation %s precisely', async (subtype, reason) => {
    const pdf = await sample();
    pdf
      .getPage(0)
      .node.set(
        PDFName.of('Annots'),
        pdf.context.obj([
          { Type: 'Annot', Subtype: subtype, Rect: [0, 0, 10, 10] },
        ]),
      );
    expect(() => inspectCompatibility(pdf)).toThrow(
      expect.objectContaining({ reason, feature: subtype }),
    );
  });
  it.each([
    'javascript:alert(1)',
    'file:///private/document.pdf',
    'https://example.test/ bad',
  ])('rejects unsafe URI %s', async (uri) => {
    const pdf = await sample();
    pdf.getPage(0).node.set(
      PDFName.of('Annots'),
      pdf.context.obj([
        {
          Type: 'Annot',
          Subtype: 'Link',
          Rect: [0, 0, 10, 10],
          A: { S: 'URI', URI: PDFString.of(uri) },
        },
      ]),
    );
    expect(() => inspectCompatibility(pdf)).toThrow(
      expect.objectContaining({ reason: 'uri-unsafe' }),
    );
  });
  it('classifies simple/complex/XFA forms and detects signed/certified/unsigned signature structures', async () => {
    for (const [form, reason] of [
      [{ Fields: [{ FT: 'Tx', AP: {} }] }, 'forms-complex'],
      [{ Fields: [{ FT: 'Tx', Kids: [] }] }, 'forms-complex'],
      [{ XFA: [] }, 'forms-xfa'],
      [{ Fields: [{ FT: 'Sig' }] }, 'signature-field'],
      [
        {
          Fields: [
            { FT: 'Tx', V: { Type: 'Sig', ByteRange: [0, 10, 20, 30] } },
          ],
        },
        'signature-signed',
      ],
    ] as const) {
      const pdf = await sample();
      pdf.catalog.set(PDFName.of('AcroForm'), pdf.context.obj(form));
      expect(() => inspectCompatibility(pdf)).toThrow(
        expect.objectContaining({ reason }),
      );
    }
    const simple = await sample();
    simple.catalog.set(
      PDFName.of('AcroForm'),
      simple.context.obj({
        Fields: [
          {
            FT: 'Tx',
            AP: {
              N: simple.context.register(
                simple.context.flateStream('q Q', {
                  Type: 'XObject',
                  Subtype: 'Form',
                  BBox: [0, 0, 10, 10],
                }),
              ),
            },
          },
        ],
      }),
    );
    expect(() => inspectCompatibility(simple)).toThrow(
      expect.objectContaining({ reason: 'forms-simple' }),
    );
    const pdf = await sample();
    pdf.catalog.set(PDFName.of('Perms'), pdf.context.obj({ DocMDP: {} }));
    expect(() => inspectCompatibility(pdf)).toThrow(
      expect.objectContaining({ reason: 'signature-certified' }),
    );
  });
  it('rejects attachment trees, tagged graphs, invalid/circular destinations and outline loops', async () => {
    const pdf = await sample();
    pdf.catalog.set(
      PDFName.of('Names'),
      pdf.context.obj({ EmbeddedFiles: { Names: [] } }),
    );
    expect(() => inspectCompatibility(pdf)).toThrow(
      expect.objectContaining({ reason: 'attachment' }),
    );
    pdf.catalog.delete(PDFName.of('Names'));
    pdf.catalog.set(PDFName.of('MarkInfo'), pdf.context.obj({ Marked: true }));
    expect(() => inspectCompatibility(pdf)).toThrow(
      expect.objectContaining({ reason: 'tagged' }),
    );
    pdf.catalog.delete(PDFName.of('MarkInfo'));
    pdf.catalog.set(
      PDFName.of('Dests'),
      pdf.context.obj({ loop: PDFString.of('loop') }),
    );
    expect(() => inspectCompatibility(pdf)).toThrow(
      expect.objectContaining({ reason: 'destination-invalid' }),
    );
    pdf.catalog.delete(PDFName.of('Dests'));
    const node = pdf.context.obj({
        Title: PDFString.of('loop'),
        Dest: [pdf.getPage(0).ref, 'Fit'],
      }),
      ref = pdf.context.register(node);
    node.set(PDFName.of('Next'), ref);
    pdf.catalog.set(PDFName.of('Outlines'), pdf.context.obj({ First: ref }));
    expect(() => inspectCompatibility(pdf)).toThrow(
      expect.objectContaining({ reason: 'outline-invalid' }),
    );
  });
  it('rejects non-page/invalid destination references and unsupported print ranges', async () => {
    const pdf = await sample();
    pdf.catalog.set(
      PDFName.of('Dests'),
      pdf.context.obj({ bad: [PDFNumber.of(1), 'Fit'] }),
    );
    expect(() => inspectCompatibility(pdf)).toThrow(
      expect.objectContaining({ reason: 'destination-invalid' }),
    );
    pdf.catalog.delete(PDFName.of('Dests'));
    pdf.catalog.set(
      PDFName.of('ViewerPreferences'),
      pdf.context.obj({ PrintPageRange: [0, 1] }),
    );
    expect(() => inspectCompatibility(pdf)).toThrow(
      expect.objectContaining({
        reason: 'catalog-unknown',
        feature: 'ViewerPreferences',
      }),
    );
  });
});
