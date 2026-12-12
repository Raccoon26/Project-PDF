import { readFile } from 'node:fs/promises';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFString,
} from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { defaultFormStyle, type PdfFormField } from '@pdf/pdf-core';
import { PageEditor } from '@pdf/viewer';
import { exportPages } from '../../packages/mutation/src/backend';
import { inspectForms } from '../../packages/mutation/src/form-read';
import { readPageGeometry } from '../../packages/mutation/src/page-geometry';

const font = (file: string) => readFile(`assets/fonts/${file}`);
function field(
  kind: PdfFormField['kind'],
  extra: Partial<PdfFormField> = {},
): PdfFormField {
  return {
    id: `new-${['text', 'multiline', 'checkbox', 'radio', 'combo', 'list'].indexOf(kind) + 1}`,
    name: `Application.${kind}`,
    label: `Field ${kind}`,
    kind,
    value: null,
    defaultValue: null,
    widgets: [{ id: `w-${kind}`, pageIndex: 0, box: [40, 500, 240, 548] }],
    options: [],
    required: false,
    readOnly: false,
    editable: true,
    configurable: true,
    multiple: false,
    custom: false,
    maxLength: null,
    style: defaultFormStyle,
    ...extra,
  };
}

function editorFor(document: PDFDocument) {
  const editor = new PageEditor();
  editor.reset(document.getPageCount());
  editor.setGeometries(document.getPages().map(readPageGeometry));
  editor.setFormSource(inspectForms(document));
  return editor;
}
function save(source: Uint8Array, editor: PageEditor) {
  const { pages, forms } = editor.getSnapshot();
  return exportPages(
    source,
    pages,
    () => {},
    () => {},
    font,
    undefined,
    false,
    undefined,
    forms,
  );
}

describe('DEV-13 AcroForm round trips', () => {
  it('stores CJK appearances and supported button and choice values in a standard form', async () => {
    const document = await PDFDocument.create();
    document.addPage().drawText('Original page text');
    document.addPage();
    const source = await document.save();
    const editor = editorFor(document);
    const options = [
      { value: 'tokyo', label: '東京' },
      { value: 'seoul', label: '서울' },
    ];
    const models = [
      field('text', {
        value: '日本語 한국어 English',
        required: true,
        maxLength: 40,
      }),
      field('multiline', { value: '第一行\n두 번째 줄' }),
      field('checkbox', {
        value: 'Accepted',
        defaultValue: 'Accepted',
        widgets: [
          {
            id: 'check',
            pageIndex: 0,
            box: [20, 60, 38, 78],
            exportValue: 'Accepted',
          },
        ],
      }),
      field('radio', {
        value: 'b',
        widgets: [
          { id: 'a', pageIndex: 0, box: [50, 60, 68, 78], exportValue: 'a' },
          { id: 'b', pageIndex: 1, box: [50, 60, 68, 78], exportValue: 'b' },
        ],
      }),
      field('combo', { options, value: 'tokyo' }),
      field('list', { options, multiple: true, value: ['tokyo', 'seoul'] }),
    ];
    editor.changeForms(models.map((model) => ({ id: model.id, field: model })));
    editor.undo();
    expect(editor.formFields()).toHaveLength(0);
    editor.redo();
    editor.select(1);
    editor.apply({ kind: 'rotate', degrees: 90 });
    const result = await save(source, editor);
    const reloaded = await PDFDocument.load(result);
    expect(reloaded.getPage(1).getRotation().angle).toBe(90);
    const graph = inspectForms(reloaded);
    expect(graph.fields.map((model) => [model.name, model.value])).toEqual(
      models.map((model) => [model.name, model.value]),
    );
    const task = getDocument({
      data: result.slice(),
      verbosity: 0,
    });
    try {
      const pdf = await task.promise;
      const first = await pdf.getPage(1);
      const annotations = await first.getAnnotations();
      expect(
        annotations.find((a) => a.fieldName === 'Application.text'),
      ).toMatchObject({
        fieldValue: '日本語 한국어 English',
        hasAppearance: true,
      });
      expect(
        annotations.find((a) => a.fieldName === 'Application.checkbox'),
      ).toMatchObject({
        fieldValue: 'Accepted',
        exportValue: 'Accepted',
      });
      expect((await (await pdf.getPage(2)).getAnnotations())[0]).toMatchObject({
        fieldName: 'Application.radio',
        fieldValue: 'b',
      });
      expect((await first.getTextContent()).items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ str: 'Original page text' }),
        ]),
      );
    } finally {
      await task.destroy();
    }
  });

  it('updates an existing hierarchical field and selectively flattens the visible value', async () => {
    const document = await PDFDocument.create();
    const page = document.addPage();
    const text = document.getForm().createTextField('one.name');
    text.setText('Before');
    text.addToPage(page, { x: 30, y: 60, width: 280, height: 28 });
    page.node.addAnnot(
      document.context.register(
        document.context.obj({
          Type: 'Annot',
          Subtype: 'Link',
          Rect: [40, 20, 50, 30],
          A: { S: 'URI', URI: PDFString.of('https://example.test') },
        }),
      ),
    );
    const source = await document.save();
    const editor = editorFor(await PDFDocument.load(source));
    const existing = editor.formFields()[0]!;
    expect(existing).toMatchObject({
      name: 'one.name',
      editable: true,
      value: 'Before',
    });
    editor.changeForms([
      {
        id: existing.id,
        field: { ...existing, value: '새 값' },
        flatten: true,
      },
    ]);
    const bytes = await save(source, editor);
    const reloaded = await PDFDocument.load(bytes);
    expect(inspectForms(reloaded).fields).toHaveLength(0);
    expect(reloaded.getPage(0).node.Annots()!.size()).toBe(1);
    expect(reloaded.getPage(0).node.Annots()!.lookup(0)?.toString()).toContain(
      '/Subtype /Link',
    );
    expect(reloaded.catalog.has(PDFName.of('AcroForm'))).toBe(true);
    const task = getDocument({ data: bytes.slice(), verbosity: 0 });
    try {
      const page = await (await task.promise).getPage(1);
      expect(
        (await page.getTextContent()).items
          .map((item) => ('str' in item ? item.str : ''))
          .join(''),
      ).toContain('새 값');
    } finally {
      await task.destroy();
    }
  });

  it('reads an inherited field type and independent read-only and design eligibility', async () => {
    const document = await PDFDocument.create();
    const page = document.addPage();
    const field = document.getForm().createTextField('profile.name');
    field.setText('Original');
    field.addToPage(page, { x: 20, y: 50, width: 150, height: 25 });
    const parent = field.acroField.dict.lookup(PDFName.of('Parent'), PDFDict);
    parent.set(PDFName.of('FT'), PDFName.of('Tx'));
    parent.set(PDFName.of('Ff'), PDFNumber.of(3));
    field.acroField.dict.delete(PDFName.of('FT'));
    field.acroField.dict.delete(PDFName.of('Ff'));
    const source = await document.save({ updateFieldAppearances: false });
    const editor = editorFor(await PDFDocument.load(source));
    const model = editor.formFields()[0]!;
    expect(model).toMatchObject({
      name: 'profile.name',
      kind: 'text',
      required: true,
      readOnly: true,
      editable: false,
      configurable: true,
    });
    editor.changeForms([
      {
        id: model.id,
        field: { ...model, readOnly: false, editable: true, value: 'Updated' },
      },
    ]);
    const result = await save(source, editor);
    expect(
      inspectForms(await PDFDocument.load(result)).fields[0],
    ).toMatchObject({
      name: 'profile.name',
      readOnly: false,
      required: true,
      value: 'Updated',
    });
  });

  it('preserves oversized and unsupported fields while allowing an independent supported edit', async () => {
    const document = await PDFDocument.create();
    const page = document.addPage();
    const standard = document.getForm().createTextField('name');
    standard.setText('Before');
    standard.addToPage(page, { x: 40, y: 50, width: 180, height: 20 });
    const oversized = document.getForm().createTextField('oversized');
    oversized.addToPage(page, { x: 40, y: 85, width: 180, height: 20 });
    oversized.acroField.dict.set(
      PDFName.of('V'),
      PDFString.of('x'.repeat(8192)),
    );
    const source = await document.save({ updateFieldAppearances: false });
    const editor = editorFor(await PDFDocument.load(source));
    const [editable, restricted] = editor.formFields();
    expect(restricted).toMatchObject({
      name: 'oversized',
      editable: false,
      configurable: false,
    });
    editor.changeForms([
      { id: editable!.id, field: { ...editable!, value: 'After' } },
    ]);
    const result = await PDFDocument.load(await save(source, editor));
    expect(result.getForm().getTextField('oversized').getText()).toHaveLength(
      8192,
    );
    expect(result.getForm().getTextField('name').getText()).toBe('After');
  });

  it('blocks form export for active actions and rejects a cyclic hierarchy under the inspection limit', async () => {
    const document = await PDFDocument.create();
    const page = document.addPage();
    const existing = document.getForm().createTextField('name');
    existing.addToPage(page, { x: 20, y: 20, width: 150, height: 20 });
    const model = inspectForms(document).fields[0]!;
    existing.acroField.dict.set(
      PDFName.of('AA'),
      document.context.obj({ V: { S: 'SubmitForm' } }),
    );
    const source = await document.save({ updateFieldAppearances: false });
    const pages = editorFor(document).getSnapshot().pages;
    await expect(
      exportPages(
        source,
        pages,
        () => {},
        () => {},
        font,
        undefined,
        false,
        undefined,
        [{ id: model.id, field: { ...model, value: 'Local only' } }],
      ),
    ).rejects.toMatchObject({ reason: 'action-unsafe' });
    const children = existing.acroField.dict.lookup(
      PDFName.of('Kids'),
      PDFArray,
    );
    children.push(existing.ref);
    expect(inspectForms(document)).toEqual({ status: 'invalid', fields: [] });
  });
  it('regenerates missing appearances and retains a declared custom checkbox on state', async () => {
    const document = await PDFDocument.create();
    const page = document.addPage();
    const check = document.getForm().createCheckBox('consent');
    check.addToPage(page, { x: 25, y: 25, width: 25, height: 25 });
    check.acroField.dict.set(PDFName.of('V'), PDFName.of('Accepted'));
    check.acroField.getWidgets()[0]!.dict.delete(PDFName.of('AP'));
    check.acroField.getWidgets()[0]!.setAppearanceState(PDFName.of('Accepted'));
    const text = document.getForm().createTextField('signature_label');
    text.addToPage(page, { x: 65, y: 25, width: 220, height: 24 });
    text.acroField.getWidgets()[0]!.dict.delete(PDFName.of('AP'));
    const bytes = await document.save({ updateFieldAppearances: false });
    const editor = editorFor(await PDFDocument.load(bytes));
    const [consent, label] = editor.formFields();
    expect(consent).toMatchObject({ value: 'Accepted', editable: true });
    editor.changeForms([
      { id: consent!.id, field: { ...consent!, value: null } },
      { id: label!.id, field: { ...label!, value: 'Rebuilt 外観' } },
    ]);
    const saved = await PDFDocument.load(await save(bytes, editor));
    const reopened = inspectForms(saved);
    expect(reopened.fields[0]).toMatchObject({
      value: null,
      widgets: [{ onState: 'Accepted' }],
    });
    expect(reopened.fields[1]).toMatchObject({
      value: 'Rebuilt 外観',
      editable: true,
    });
  });
});
