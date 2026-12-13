import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFString,
  StandardFonts,
  degrees,
} from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { PageEditor } from '@pdf/viewer';
import { composePdf } from '../../packages/mutation/src/composition-backend';
import { exportPages } from '../../packages/mutation/src/backend';
import { inspectForms } from '../../packages/mutation/src/form-read';
import { inspectStructuralCompatibility } from '../../packages/mutation/src/form-structure';
import { readPageGeometry } from '../../packages/mutation/src/page-geometry';
import { readFile } from 'node:fs/promises';
import {
  cropMargins,
  resizePage,
  transformBox,
  type CompatibilityWarning,
  type LogicalPage,
} from '@pdf/pdf-core';

const key = PDFName.of;
const noop = () => {};
const sourcePage = (sourceIndex: number, id = String(sourceIndex + 1)) =>
  ({ kind: 'source', sourceIndex, id, rotation: 0 }) as const;

async function fixture() {
  const pdf = await PDFDocument.create();
  const first = pdf.addPage([400, 500]);
  const second = pdf.addPage([400, 500]);
  first.drawText('First content', { x: 25, y: 350 });
  second.drawText('Second content', { x: 25, y: 350 });
  const form = pdf.getForm();
  const name = form.createTextField('Applicant.name');
  name.setText('Before');
  name.addToPage(first, { x: 50, y: 300, width: 100, height: 24 });
  name.addToPage(second, { x: 70, y: 250, width: 110, height: 22 });
  const check = form.createCheckBox('Applicant.accept');
  check.addToPage(first, { x: 50, y: 185 });
  check.check();
  const radio = form.createRadioGroup('Applicant.choice');
  radio.addOptionToPage('Alpha', first, { x: 50, y: 120 });
  radio.addOptionToPage('Beta', second, { x: 50, y: 120 });
  radio.select('Beta');
  radio.acroField.dict.set(key('DV'), radio.acroField.dict.get(key('V'))!);
  const combo = form.createDropdown('location');
  combo.addOptions(['Tokyo', 'Seoul']);
  combo.select('Seoul');
  combo.addToPage(second, { x: 50, y: 175 });
  const list = form.createOptionList('regions');
  list.setOptions(['Tokyo', 'Seoul', 'Other']);
  list.enableMultiselect();
  list.select(['Tokyo', 'Seoul']);
  list.addToPage(first, { x: 165, y: 50 });
  const root = pdf.catalog.lookup(key('AcroForm'), PDFDict);
  const parent = name.acroField.dict.lookup(key('Parent'), PDFDict);
  parent.set(key('Ff'), PDFNumber.of(2));
  name.acroField.dict.delete(key('Ff'));
  const font = name.acroField.dict.get(key('DA'));
  if (font) root.set(key('DA'), font);
  first.node.addAnnot(
    pdf.context.register(
      pdf.context.obj({
        Type: 'Annot',
        Subtype: 'Link',
        Rect: [25, 25, 50, 45],
        Dest: [second.ref, 'Fit'],
      }),
    ),
  );
  pdf.catalog.set(
    key('PageLabels'),
    pdf.context.obj({ Nums: [0, { P: PDFString.of('Original '), S: 'D' }] }),
  );
  return pdf.save();
}

async function output(source: Uint8Array, pages: readonly LogicalPage[]) {
  let warnings: readonly CompatibilityWarning[] = [];
  const bytes = await exportPages(source, pages, noop, (result) => {
    warnings = result;
  });
  const pdf = await PDFDocument.load(bytes);
  const form = inspectStructuralCompatibility(pdf).form;
  return { pdf, form, fields: inspectForms(pdf).fields, bytes, warnings };
}

describe('DEV-14 session form ownership', () => {
  it('edits a shared replica independently, reorders and saves onto the intended pages', async () => {
    const source = await fixture();
    const original = await PDFDocument.load(source);
    const editor = new PageEditor();
    editor.reset(2);
    editor.setGeometries(original.getPages().map(readPageGeometry));
    editor.setFormSource(inspectForms(original));
    editor.selectAll();
    editor.apply({ kind: 'duplicate' });
    const replica = editor
      .formFields()
      .find((field) => /^PDFNekoCopy\d+\.Applicant\.name$/u.test(field.name))!;
    expect(replica.widgets).toHaveLength(2);
    expect(replica.widgets.every(({ pageId }) => pageId)).toBe(true);
    editor.changeForms([
      { id: replica.id, field: { ...replica, value: '新規 한국어' } },
    ]);
    editor.undo();
    expect(editor.formFields().find(({ id }) => id === replica.id)?.value).toBe(
      'Before',
    );
    editor.redo();
    editor.apply({ kind: 'reorder', before: 0 });
    const state = editor.getSnapshot();
    const output = await exportPages(
      source,
      state.pages,
      noop,
      noop,
      (name) => readFile(`assets/fonts/${name}`),
      undefined,
      true,
      undefined,
      state.forms,
    );
    const result = await PDFDocument.load(output);
    const fields = inspectForms(result).fields;
    const originals = fields.find((field) => field.name === 'Applicant.name')!;
    const copied = fields.find((field) => field.name === replica.name)!;
    expect(originals.value).toBe('Before');
    expect(originals.widgets.map(({ pageIndex }) => pageIndex)).toEqual([2, 3]);
    expect(copied.value).toBe('新規 한국어');
    expect(copied.widgets.map(({ pageIndex }) => pageIndex)).toEqual([0, 1]);
    for (const field of inspectStructuralCompatibility(result).form!.fields)
      for (const widget of field.widgets)
        expect(widget.dict.get(key('P'))).toBe(
          result.getPage(widget.widget.pageIndex).ref,
        );
  });

  it('authors a blank page and moves an existing widget before the first save', async () => {
    const source = await fixture();
    const original = await PDFDocument.load(source);
    const editor = new PageEditor();
    editor.reset(2);
    editor.setGeometries(original.getPages().map(readPageGeometry));
    editor.setFormSource(inspectForms(original));
    editor.apply({
      kind: 'insertBlank',
      before: 0,
      count: 1,
      width: 400,
      height: 500,
    });
    const pageId = editor.getSnapshot().pages[0]!.id;
    const field = editor
      .formFields()
      .find(({ name }) => name === 'Applicant.name')!;
    const [onFirst, onSecond] = field.widgets;
    const moved = { ...onFirst!, pageId, box: [25, 90, 180, 120] as const };
    const added = {
      ...field,
      id: 'new-1',
      name: 'Blank.notes',
      value: 'New page',
      widgets: [{ ...moved, id: 'notes', box: [25, 35, 180, 60] as const }],
    };
    editor.changeForms([
      { id: field.id, field: { ...field, widgets: [moved, onSecond!] } },
      { id: added.id, field: added },
    ]);
    const state = editor.getSnapshot();
    const changed = await exportPages(
      source,
      state.pages,
      noop,
      noop,
      (name) => readFile(`assets/fonts/${name}`),
      undefined,
      true,
      undefined,
      state.forms,
    );
    const pdf = await PDFDocument.load(changed);
    expect(
      inspectForms(pdf)
        .fields.find(({ name }) => name === 'Applicant.name')
        ?.widgets.map(({ pageIndex }) => pageIndex),
    ).toEqual([0, 2]);
    expect(
      inspectForms(pdf).fields.find(({ name }) => name === 'Blank.notes'),
    ).toMatchObject({ value: 'New page', widgets: [{ pageIndex: 0 }] });
    const extract = await exportPages(
      source,
      [state.pages[0]!],
      noop,
      noop,
      (name) => readFile(`assets/fonts/${name}`),
      undefined,
      true,
      undefined,
      state.forms,
    );
    const extracted = inspectForms(await PDFDocument.load(extract));
    expect(extracted.fields.map(({ name }) => name)).toEqual([
      'Applicant.name',
      'Blank.notes',
    ]);
    expect(
      extracted.fields.flatMap(({ widgets }) =>
        widgets.map(({ pageIndex }) => pageIndex),
      ),
    ).toEqual([0, 0]);
  });
});

describe('DEV-13 AcroForm page structure', () => {
  it('reorders shared form widgets and preserves reader appearances, links and page labels', async () => {
    const result = await output(await fixture(), [
      sourcePage(1),
      sourcePage(0),
    ]);
    const name = result.fields.find((field) => field.name === 'Applicant.name');
    expect(name).toMatchObject({ value: 'Before', required: true });
    expect(name!.widgets.map((widget) => widget.pageIndex)).toEqual([1, 0]);
    expect(
      result.fields.find((field) => field.name === 'regions')?.value,
    ).toEqual(['Tokyo', 'Seoul']);
    expect(
      result.fields.find((field) => field.name === 'location')?.value,
    ).toBe('Seoul');
    for (const node of result.form!.fields) {
      for (const widget of node.widgets) {
        expect(widget.dict.get(key('P'))).toBe(
          result.pdf.getPage(widget.widget.pageIndex).ref,
        );
        expect(widget.dict.get(key('Parent'))).toBe(node.ref);
        expect(widget.dict.lookup(key('AP'), PDFDict).has(key('N'))).toBe(true);
      }
    }
    const reader = getDocument({ data: result.bytes.slice(), verbosity: 0 });
    try {
      const doc = await reader.promise;
      expect(await doc.getPageLabels()).toEqual(['Original 2', 'Original 1']);
      const first = await doc.getPage(1);
      expect((await first.getTextContent()).items).toContainEqual(
        expect.objectContaining({ str: 'Second content' }),
      );
      expect(await first.getAnnotations()).toContainEqual(
        expect.objectContaining({
          fieldName: 'Applicant.name',
          fieldValue: 'Before',
          hasAppearance: true,
        }),
      );
      expect(await (await doc.getPage(2)).getAnnotations()).toContainEqual(
        expect.objectContaining({
          subtype: 'Link',
          dest: expect.any(Array),
        }),
      );
    } finally {
      await reader.destroy();
    }
  });

  it('keeps original identity if reordered behind its copy and restores the copy on redo', async () => {
    const source = await fixture();
    const original = await PDFDocument.load(source);
    const editor = new PageEditor();
    editor.reset(2);
    editor.setGeometries(original.getPages().map(readPageGeometry));
    editor.setFormSource(inspectForms(original));
    editor.select(0);
    editor.apply({ kind: 'duplicate' });
    editor.apply({ kind: 'reorder', before: 0 });
    const { fields, warnings } = await output(
      source,
      editor.getSnapshot().pages,
    );
    const name = fields.find((field) => field.name === 'Applicant.name')!;
    expect(name.widgets.map((widget) => widget.pageIndex)).toEqual([1, 2]);
    const copy = fields.find((field) =>
      /^PDFNekoCopy\d+\.Applicant\.name$/u.test(field.name),
    )!;
    expect(copy).toMatchObject({
      value: 'Before',
      widgets: [expect.objectContaining({ pageIndex: 0 })],
    });
    expect(warnings).toContain('form-field-renamed');
    expect(editor.undo()).toBe(true);
    expect(editor.undo()).toBe(true);
    expect(editor.getSnapshot().pages).toHaveLength(2);
    expect(editor.redo()).toBe(true);
    expect(editor.getSnapshot().pages).toHaveLength(3);
    editor.undo();
    editor.selectAll();
    editor.apply({ kind: 'duplicate' });
    const both = await output(source, editor.getSnapshot().pages);
    const originals = both.fields.find(
      (entry) => entry.name === 'Applicant.name',
    )!;
    const copies = both.fields.find((entry) =>
      /^PDFNekoCopy\d+\.Applicant\.name$/u.test(entry.name),
    )!;
    expect(originals.widgets.map(({ pageIndex }) => pageIndex)).toEqual([0, 2]);
    expect(copies.widgets.map(({ pageIndex }) => pageIndex)).toEqual([1, 3]);
  });

  it('projects shared fields and radio choices independently into split or extracted outputs', async () => {
    const source = await fixture();
    const first = await output(source, [sourcePage(0)]);
    const second = await output(source, [sourcePage(1)]);
    expect(
      first.fields.find((field) => field.name === 'Applicant.choice'),
    ).toMatchObject({
      value: null,
      defaultValue: null,
      widgets: [expect.objectContaining({ exportValue: 'Alpha' })],
    });
    expect(first.warnings).toContain('form-selection-omitted');
    expect(
      second.fields.find((field) => field.name === 'Applicant.choice'),
    ).toMatchObject({
      value: 'Beta',
      defaultValue: 'Beta',
      widgets: [expect.objectContaining({ exportValue: 'Beta' })],
    });
    expect(
      second.fields.some((field) => field.name === 'Applicant.accept'),
    ).toBe(false);
    expect(
      second.fields.find((field) => field.name === 'Applicant.name')?.widgets,
    ).toHaveLength(1);
    expect(
      inspectForms(await PDFDocument.load(source)).fields[0]?.widgets,
    ).toHaveLength(2);
  });

  it('keeps independently named fields and validates combined references when repeating a source', async () => {
    const bytes = await fixture();
    const inputs = await Promise.all(
      ['one', 'two'].map(async (id) => {
        const pdf = await PDFDocument.load(bytes);
        const font = await pdf.embedFont(
          id === 'one' ? StandardFonts.Helvetica : StandardFonts.TimesRoman,
        );
        await pdf.flush();
        pdf.catalog
          .lookup(key('AcroForm'), PDFDict)
          .set(key('DR'), pdf.context.obj({ Font: { Shared: font.ref } }));
        pdf
          .getForm()
          .getTextField('Applicant.name')
          .acroField.dict.set(key('DA'), PDFString.of('/Shared 10 Tf 0 g'));
        return {
          id,
          name: id,
          pdf,
          compatibility: inspectStructuralCompatibility(pdf),
        };
      }),
    );
    const merged = await composePdf(
      inputs,
      inputs.flatMap(({ id }) =>
        [0, 1].map((index) => ({
          ...sourcePage(index, `${id}-${index}`),
          sourceId: id,
        })),
      ),
      'Merged.pdf',
      noop,
    );
    const pdf = await PDFDocument.load(merged.bytes);
    const fields = inspectForms(pdf).fields;
    expect(
      fields
        .find((field) => field.name === 'Applicant.name')!
        .widgets.map((widget) => widget.pageIndex),
    ).toEqual([0, 1]);
    expect(
      fields
        .find((field) => field.name === 'PDFNekoSource2.Applicant.name')!
        .widgets.map((widget) => widget.pageIndex),
    ).toEqual([2, 3]);
    expect(merged.warnings).toContain('form-field-renamed');
    const copiedForm = pdf.getForm();
    expect(
      copiedForm
        .getTextField('Applicant.name')
        .acroField.getDefaultAppearance(),
    ).toContain('/Shared 10 Tf');
    expect(
      copiedForm
        .getTextField('PDFNekoSource2.Applicant.name')
        .acroField.getDefaultAppearance(),
    ).toContain('/PDFNekoFont1 10 Tf');
    const fonts = pdf.catalog
      .lookup(key('AcroForm'), PDFDict)
      .lookup(key('DR'), PDFDict)
      .lookup(key('Font'), PDFDict);
    expect(fonts.lookup(key('Shared'), PDFDict).get(key('BaseFont'))).toBe(
      key('Helvetica'),
    );
    expect(
      fonts.lookup(key('PDFNekoFont1'), PDFDict).get(key('BaseFont')),
    ).toBe(key('Times-Roman'));
  });

  it('keeps a pending CJK edit and existing annotation links when page order changes', async () => {
    const source = await fixture();
    const fields = inspectForms(await PDFDocument.load(source)).fields;
    const name = fields.find((field) => field.name === 'Applicant.name')!;
    const check = fields.find((field) => field.name === 'Applicant.accept')!;
    const bytes = await exportPages(
      source,
      [sourcePage(1), sourcePage(0)],
      noop,
      noop,
      (file) => readFile(`assets/fonts/${file}`),
      {
        links: {
          '1': [
            {
              id: 'link',
              slot: 4,
              rect: [25, 25, 50, 45],
              width: 0,
              color: [0, 0, 0],
              highlight: 'I',
              target: { kind: 'page', pageId: '2', mode: 'Fit', values: [] },
            },
          ],
        },
      },
      true,
      undefined,
      [
        { id: name.id, field: { ...name, value: '국제 日本語' } },
        { id: check.id, field: null },
      ],
    );
    const pdf = await PDFDocument.load(bytes);
    expect(
      inspectForms(pdf).fields.find((field) => field.name === 'Applicant.name')!
        .value,
    ).toBe('국제 日本語');
    expect(
      pdf
        .getPage(1)
        .node.lookup(key('Annots'), PDFArray)
        .asArray()
        .some(
          (item) =>
            pdf.context.lookup(item, PDFDict).get(key('Subtype')) ===
            key('Link'),
        ),
    ).toBe(true);
  });

  it('maps rotated button appearance states under resize and preserves a crop intersection and blank insertion', async () => {
    const base = await PDFDocument.load(await fixture());
    const second = base.getPage(1);
    second.setMediaBox(-10, -15, 410, 515);
    second.setCropBox(12, 15, 360, 460);
    second.setRotation(degrees(270));
    second.node.set(key('UserUnit'), PDFNumber.of(2));
    const loaded = await PDFDocument.load(
      await base.save({ updateFieldAppearances: false }),
    );
    const original = inspectStructuralCompatibility(loaded).form!;
    const geometry = readPageGeometry(loaded.getPage(1));
    const resize = resizePage(
      { geometry, transform: [1, 0, 0, 1, 0, 0] },
      480,
      430,
      'fit',
    );
    const crop = cropMargins(
      {
        geometry: readPageGeometry(loaded.getPage(0)),
        transform: [1, 0, 0, 1, 0, 0],
      },
      {
        top: 0,
        bottom: 0,
        left: 60,
        right: 0,
      },
    );
    const editor = new PageEditor();
    editor.reset(2);
    editor.setGeometries(loaded.getPages().map(readPageGeometry));
    editor.apply({
      kind: 'insertBlank',
      before: 1,
      width: 300,
      height: 400,
      count: 1,
    });
    const blank = editor.getSnapshot().pages[1]!;
    const result = await output(
      await loaded.save({ updateFieldAppearances: false }),
      [
        { ...sourcePage(1), rotation: 90, edit: resize },
        blank,
        { ...sourcePage(0), edit: crop },
      ],
    );
    const check = (name: string) =>
      result.form!.fields.find((field) => field.field.name === name)!;
    expect(result.pdf.getPage(0).getRotation().angle).toBe(
      (resize.geometry.rotation + 90) % 360,
    );
    expect(result.pdf.getPage(1).node.Annots()).toBeUndefined();
    expect(result.pdf.getPage(2).getCropBox().x).toBe(60);
    const originalRadio = original.fields.find(
      ({ field }) => field.kind === 'radio',
    )!.widgets[1]!;
    const resized = check('Applicant.choice').widgets[1]!;
    expect(resized.widget.box).toEqual(
      transformBox(resize.transform, originalRadio.widget.box).map((point) =>
        expect.closeTo(point, 5),
      ),
    );
    expect(resized.dict.get(key('AS'))).toBe(key(resized.widget.onState!));
    expect(
      resized.dict
        .lookup(key('AP'), PDFDict)
        .lookup(key('N'), PDFDict)
        .keys()
        .map((name) => name.decodeText()),
    ).toEqual(expect.arrayContaining(['Off', resized.widget.onState]));
    expect(geometry.userUnit).toBe(2);
  });

  it('rejects foreign widget ownership, XFA and field calculation references before export', async () => {
    const source = await fixture();
    const badOwner = await PDFDocument.load(source);
    const field = inspectStructuralCompatibility(badOwner).form!.fields[0]!;
    field.widgets[0]!.dict.set(key('P'), badOwner.getPage(1).ref);
    const pages = [sourcePage(1), sourcePage(0)];
    await expect(
      exportPages(
        await badOwner.save({ updateFieldAppearances: false }),
        pages,
        noop,
      ),
    ).rejects.toMatchObject({ reason: 'forms-complex' });
    const policy = await PDFDocument.load(source);
    const root = policy.catalog.lookup(key('AcroForm'), PDFDict);
    root.set(key('CO'), policy.context.obj([policy.getPage(0).ref]));
    await expect(
      exportPages(
        await policy.save({ updateFieldAppearances: false }),
        pages,
        noop,
      ),
    ).rejects.toMatchObject({ reason: 'forms-complex' });
    root.delete(key('CO'));
    root.set(key('XFA'), policy.context.obj([]));
    await expect(
      exportPages(
        await policy.save({ updateFieldAppearances: false }),
        pages,
        noop,
      ),
    ).rejects.toMatchObject({ reason: 'forms-xfa' });
  });
});

it('projects passive calculation order onto surviving fields in each output', async () => {
  const doc = await PDFDocument.load(await fixture());
  const fields = doc.getForm().getFields();
  const first = fields.find((field) => field.getName() === 'Applicant.accept')!;
  const shared = fields.find((field) => field.getName() === 'Applicant.name')!;
  const root = doc.catalog.lookup(key('AcroForm'), PDFDict);
  root.set(key('CO'), doc.context.obj([first.ref, shared.ref]));
  const source = await doc.save({ updateFieldAppearances: false });
  const extracted = await output(source, [sourcePage(1)]);
  const field = extracted.pdf.getForm().getTextField('Applicant.name');
  expect(extracted.form?.calculationOrder).toEqual([field.ref]);

  const edited = await exportPages(
    source,
    [sourcePage(0), sourcePage(1)],
    noop,
    noop,
    undefined,
    undefined,
    true,
    undefined,
    [{ id: first.ref.toString(), field: null }],
  );
  const reloaded = await PDFDocument.load(edited);
  expect(
    inspectStructuralCompatibility(reloaded).form?.calculationOrder,
  ).toEqual([reloaded.getForm().getTextField('Applicant.name').ref]);
});
