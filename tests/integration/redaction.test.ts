import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { PDFDict, PDFDocument, PDFName, PDFRef, PDFString } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { PdfiumRedaction } from '../../packages/mutation/src/redaction-runtime';
import {
  canBatchRedaction,
  redactionBatchSize,
  writeRedactionBatch,
} from '../../packages/mutation/src/redaction-batch';
import { searchRedactionPage } from '../../packages/mutation/src/redaction-search';
import { parseCompressionPdf } from '../../packages/mutation/src/compression-parser';
import {
  checkSingleRevision,
  inspectProtection,
} from '../../packages/mutation/src/security-structure';
import {
  inventory,
  sanitize,
  serializeSanitized,
  verifyObjectResidue,
} from '../../packages/mutation/src/redaction-sanitize';

const require = createRequire(
  new URL('../../packages/mutation/package.json', import.meta.url),
);

describe('permanent PDF redaction', () => {
  it('isolates only eligible standard-font pages in the requested order', async () => {
    const input = await PDFDocument.create();
    const indexes = Array.from(
      { length: redactionBatchSize + 1 },
      (_, index) => index,
    );
    for (const index of indexes)
      input.addPage([450, 500 + index]).drawText(`Sample ${index}`);
    const source = await parseCompressionPdf(await input.save());
    expect(canBatchRedaction(source, indexes)).toBe(true);
    expect(
      canBatchRedaction(source, indexes.slice(0, redactionBatchSize)),
    ).toBe(false);
    const reordered = [indexes.length - 1, 0, 5];
    const batch = await PDFDocument.load(
      await writeRedactionBatch(source, reordered),
    );
    expect(batch.getPages().map((page) => page.getHeight())).toEqual(
      reordered.map((index) => 500 + index),
    );
    source.pages[0]!.set(PDFName.of('Thumb'), source.context.obj({}));
    expect(canBatchRedaction(source, indexes)).toBe(false);
  });

  it('removes selected text from actual content and retains the other glyphs', async () => {
    const fixture = await PDFDocument.create();
    const first = fixture.addPage([440, 400]);
    first.drawText('KEEP SYNTHETIC_PRIVATE_1842 RETAIN', {
      x: 24,
      y: 325,
      size: 14,
    });
    fixture
      .addPage([440, 400])
      .drawText('Untouched second page', { x: 24, y: 325, size: 14 });
    const runtime = await PdfiumRedaction.open(
      await readFile(
        require.resolve('@embedpdf/engine-runtime-wasm32/embedpdf.wasm'),
      ),
    );
    try {
      const doc = runtime.openDocument(await fixture.save());
      let output: Uint8Array;
      try {
        runtime.page(doc.handle, 0, (page) => {
          const glyphs = runtime.glyphs(page);
          const found = searchRedactionPage(
            glyphs,
            0,
            {
              pattern: 'literal',
              query: 'SYNTHETIC_PRIVATE_1842',
              caseSensitive: true,
              first: 0,
              last: 0,
            },
            10,
          );
          expect(found.matches).toHaveLength(1);
          expect(runtime.redact(page, found.matches[0]!.marks, '#000000')).toBe(
            0,
          );
        });
        output = runtime.save(doc.handle);
      } finally {
        doc.close();
      }
      const reopened = runtime.openDocument(output);
      try {
        const texts = [0, 1].map((i) =>
          runtime.page(reopened.handle, i, (page) =>
            runtime
              .glyphs(page)
              .map((glyph) => glyph.text)
              .join(''),
          ),
        );
        expect(texts[0]).not.toContain('SYNTHETIC_PRIVATE_1842');
        expect(texts[0]).toContain('KEEP');
        expect(texts[0]).toContain('RETAIN');
        expect(texts[1]).toBe('Untouched second page');
      } finally {
        reopened.close();
      }
    } finally {
      await runtime.close();
    }
  }, 20_000);

  it('sanitizes selected metadata while retaining unrelated values and removes orphaned metadata bytes', async () => {
    const original = await PDFDocument.create();
    const page = original.addPage();
    page.drawText('Retained text');
    original.setTitle('LocalConfidentialTitle');
    const field = original.getForm().createTextField('existing');
    field.setText('Normal form data');
    field.addToPage(page, { x: 35, y: 50 });
    const source = await original.save();
    const pdf = await parseCompressionPdf(source);
    expect(inventory(pdf, source)).toEqual(
      expect.arrayContaining(['metadata', 'formValues']),
    );
    expect(() => verifyObjectResidue(pdf, ['localconfidentialtitle'])).toThrow(
      'residue',
    );
    sanitize(pdf, new Set(['metadata']));
    const result = await serializeSanitized(pdf);
    const checked = await parseCompressionPdf(result);
    expect(inventory(checked, result)).not.toContain('metadata');
    expect(() =>
      verifyObjectResidue(checked, ['localconfidentialtitle']),
    ).not.toThrow();
    expect(
      Buffer.from(result).includes(Buffer.from('LocalConfidentialTitle')),
    ).toBe(false);
    expect(
      (await PDFDocument.load(result, { updateMetadata: false }))
        .getForm()
        .getTextField('existing')
        .getText(),
    ).toBe('Normal form data');
  });

  it('clears form values, default values and appearances only for an explicit form cleanup', async () => {
    const original = await PDFDocument.create();
    const page = original.addPage();
    const field = original.getForm().createTextField('existing');
    field.setText('SYNTHETIC_FORM_PRIVATE');
    field.addToPage(page, { x: 32, y: 53 });
    field.acroField.dict.set(
      PDFName.of('DV'),
      field.acroField.dict.get(PDFName.of('V'))!,
    );
    const source = await original.save();
    const pdf = await parseCompressionPdf(source);
    sanitize(pdf, new Set(['formValues']));
    const result = await serializeSanitized(pdf);
    const reopened = await PDFDocument.load(result, { updateMetadata: false });
    expect(
      reopened.getForm().getTextField('existing').getText(),
    ).toBeUndefined();
    expect(inventory(await parseCompressionPdf(result), result)).not.toContain(
      'formValues',
    );
  });

  it('discards an earlier xref revision and its superseded Info value', async () => {
    const original = await PDFDocument.create();
    original.addPage().drawText('Synthetic page content');
    const info = original.context.trailerInfo.Info;
    const root = original.context.trailerInfo.Root!;
    if (!(info instanceof PDFRef)) throw new Error('Missing Info reference');
    original.context
      .lookup(info, PDFDict)
      .set(PDFName.of('Title'), PDFString.of('SYNTHETIC_HISTORICAL_7201'));
    const first = Buffer.from(await original.save({ useObjectStreams: false }));
    const lastXref = /startxref\s+(\d+)\s+%%EOF/u.exec(
      first.toString('latin1'),
    )![1]!;
    const replacement = Buffer.from(
      `\n${info.objectNumber} 0 obj\n<< /Title (Current title) >>\nendobj\n`,
    );
    const latestXref = first.length + replacement.length;
    const appendix = Buffer.from(
      `xref\n${info.objectNumber} 1\n${String(first.length + 1).padStart(10, '0')} 00000 n \ntrailer\n<< /Size ${original.context.largestObjectNumber + 1} /Root ${root} /Info ${info} /Prev ${lastXref} >>\nstartxref\n${latestXref}\n%%EOF\n`,
    );
    const source = Buffer.concat([first, replacement, appendix]);
    expect(checkSingleRevision(source)).toBe(false);
    const parsed = await parseCompressionPdf(source);
    expect(inventory(parsed, source)).toContain('revisions');
    const copy = await serializeSanitized(parsed);
    expect(checkSingleRevision(copy)).toBe(true);
    expect(Buffer.from(copy).includes('SYNTHETIC_HISTORICAL_7201')).toBe(false);
    expect(
      (await PDFDocument.load(copy, { updateMetadata: false })).getTitle(),
    ).toBe('Current title');
  });

  it('drops both reachable actions and the detached objects in their previous graph', async () => {
    const original = await PDFDocument.create();
    original.addPage().drawText('Retained');
    original.catalog.set(
      PDFName.of('OpenAction'),
      original.context.register(
        original.context.obj({
          S: 'JavaScript',
          JS: PDFString.of('/* SYNTHETIC_RECORD_3884 */'),
        }),
      ),
    );
    await original.attach(new Uint8Array([11, 22, 33]), 'fixture.bin');
    const source = await original.save();
    const pdf = await parseCompressionPdf(source, false);
    expect(inspectProtection(pdf, source).protection).toBe('action-unsafe');
    expect(inventory(pdf, source)).toEqual(
      expect.arrayContaining(['actions', 'attachments']),
    );
    sanitize(pdf, new Set(['actions', 'attachments']));
    const output = await serializeSanitized(pdf);
    expect(inspectProtection(pdf, output).protection).toBeUndefined();
    const reparsed = await parseCompressionPdf(output);
    expect(inventory(reparsed, output)).not.toContain('actions');
    expect(inventory(reparsed, output)).not.toContain('attachments');
    expect(() =>
      verifyObjectResidue(reparsed, ['synthetic_record_3884']),
    ).not.toThrow();
  });
});
