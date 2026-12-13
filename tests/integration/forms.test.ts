import { readFile } from 'node:fs/promises';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFStream,
  PDFString,
  type PDFRef,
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

describe('AcroForm appearance and structure preservation', () => {
  const key = PDFName.of;

  it('binds every standard field type to the new logical page before saving', async () => {
    const input = await PDFDocument.create();
    input.addPage();
    const source = await input.save();
    const editor = editorFor(input);
    editor.apply({
      kind: 'insertBlank',
      before: 1,
      count: 1,
      width: 400,
      height: 550,
    });
    const pageId = editor.getSnapshot().pages[1]!.id;
    const options = [
      { value: 'a', label: 'First' },
      { value: 'b', label: 'Second' },
    ];
    const models = [
      field('text', { value: '東京' }),
      field('multiline', { value: '첫 줄\n第二行' }),
      field('checkbox', {
        value: 'Yes',
        widgets: [
          {
            id: 'check',
            pageIndex: 0,
            box: [40, 300, 65, 325],
            exportValue: 'Yes',
          },
        ],
      }),
      field('radio', {
        value: 'b',
        widgets: [
          {
            id: 'radio-a',
            pageIndex: 0,
            box: [40, 250, 65, 275],
            exportValue: 'a',
          },
          {
            id: 'radio-b',
            pageIndex: 0,
            box: [80, 250, 105, 275],
            exportValue: 'b',
          },
        ],
      }),
      field('combo', { options, value: 'b' }),
      field('list', { options, value: ['a', 'b'], multiple: true }),
    ].map((model) => ({
      ...model,
      widgets: model.widgets.map((widget) => ({ ...widget, pageId })),
    }));
    editor.changeForms(models.map((model) => ({ id: model.id, field: model })));
    const bytes = await save(source, editor);
    const output = await PDFDocument.load(bytes);
    const fields = inspectForms(output).fields;
    expect(fields.map(({ name, value }) => [name, value])).toEqual(
      models.map(({ name, value }) => [name, value]),
    );
    expect(
      fields.flatMap(({ widgets }) =>
        widgets.map(({ pageIndex }) => pageIndex),
      ),
    ).toEqual(Array(7).fill(1));
    expect(output.getPage(0).node.Annots()?.size() ?? 0).toBe(0);
    expect(output.getPage(1).node.Annots()!.size()).toBe(7);
  });

  it('keeps custom checkbox states and alternate streams synchronized when the export name changes', async () => {
    const input = await PDFDocument.create();
    const page = input.addPage();
    const checkbox = input.getForm().createCheckBox('agreement.approved');
    checkbox.addToPage(page, { x: 40, y: 60, width: 20, height: 20 });
    const widget = checkbox.acroField.getWidgets()[0]!;
    const normal = widget.dict
      .lookup(key('AP'), PDFDict)
      .lookup(key('N'), PDFDict);
    const originalOn = widget.getOnValue()!;
    const sourceState = key('Approved');
    for (const [index, mode] of ['N', 'R', 'D'].entries()) {
      const states = normal.clone();
      states.delete(originalOn);
      states.set(
        sourceState,
        input.context.register(
          input.context.stream(`% Custom ${mode}\n${index + 1} 2 10 10 re f`, {
            Type: 'XObject',
            Subtype: 'Form',
            BBox: [0, 0, 20, 20],
          }),
        ),
      );
      widget.dict.lookup(key('AP'), PDFDict).set(key(mode), states);
    }
    widget.setAppearanceState(sourceState);
    checkbox.acroField.dict.set(key('V'), sourceState);
    checkbox.acroField.dict.set(key('DV'), sourceState);
    const source = await input.save({ updateFieldAppearances: false });
    const editor = editorFor(await PDFDocument.load(source));
    const model = editor.formFields()[0]!;
    expect(model.value).toBe('Approved');
    editor.changeForms([
      {
        id: model.id,
        field: {
          ...model,
          value: 'Accepted',
          defaultValue: 'Accepted',
          widgets: model.widgets.map((widget) => ({
            ...widget,
            exportValue: 'Accepted',
          })),
        },
      },
    ]);
    const output = await PDFDocument.load(await save(source, editor));
    const field = output.getForm().getCheckBox(model.name);
    expect(field.acroField.dict.get(key('V'))).toBe(key('Accepted'));
    expect(field.acroField.dict.get(key('DV'))).toBe(key('Accepted'));
    const rendered = field.acroField.getWidgets()[0]!;
    expect(rendered.getAppearanceState()).toBe(key('Accepted'));
    const appearance = rendered.dict.lookup(key('AP'), PDFDict);
    for (const mode of ['N', 'R', 'D']) {
      const states = appearance.lookup(key(mode), PDFDict);
      expect(states.has(sourceState)).toBe(false);
      expect(states.has(key('Off'))).toBe(true);
      expect(
        (states.lookup(key('Accepted')) as PDFStream).getContentsString(),
      ).toContain(`% Custom ${mode}`);
    }
  });

  it('keeps a custom normal, rollover and down appearance when copying or moving an unchanged widget', async () => {
    const input = await PDFDocument.create();
    const page = input.addPage();
    const field = input.getForm().createTextField('company.employee.name');
    field.setText('Original');
    field.addToPage(page, { x: 40, y: 80, width: 160, height: 30 });
    const widget = field.acroField.getWidgets()[0]!;
    const streams = ['N', 'R', 'D'].map((mode) =>
      input.context.register(
        input.context.stream(
          `% ${mode} custom appearance\n0 1 0 rg\n2 3 12 14 re f`,
          {
            Type: 'XObject',
            Subtype: 'Form',
            BBox: [0, 0, 160, 30],
            Matrix: [1, 0, 0, 1, 0, 0],
          },
        ),
      ),
    );
    widget.dict.set(
      key('AP'),
      input.context.obj({ N: streams[0], R: streams[1], D: streams[2] }),
    );
    const source = await input.save({ updateFieldAppearances: false });
    const editor = editorFor(await PDFDocument.load(source));
    const original = editor.formFields()[0]!;
    editor.select(0);
    editor.apply({ kind: 'duplicate' });
    const copy = editor.formFields()[1]!;
    const target = copy.widgets[0]!;
    const [x, y, right, top] = target.box;
    const box = [x + 10, y + 15, right + 10, top + 15] as const;
    editor.changeForms([
      {
        id: copy.id,
        field: {
          ...copy,
          label: 'Independent',
          widgets: [{ ...target!, box }],
        },
      },
    ]);
    editor.changeForms([
      {
        id: original.id,
        field: { ...original, value: 'Changed independently' },
      },
    ]);
    const output = await PDFDocument.load(await save(source, editor));
    const actual = output.getForm().getTextField(copy.name);
    const appearance = actual.acroField
      .getWidgets()[0]!
      .dict.lookup(key('AP'), PDFDict);
    expect(actual.getText()).toBe('Original');
    for (const mode of ['N', 'R', 'D']) {
      const stream = appearance.lookup(key(mode));
      expect(stream).toBeInstanceOf(PDFStream);
      expect((stream as PDFStream).getContentsString()).toContain(
        `% ${mode} custom appearance`,
      );
    }
    const edited = output.getForm().getTextField(original.name);
    expect(edited.getText()).toBe('Changed independently');
    const regenerated = edited.acroField
      .getWidgets()[0]!
      .dict.lookup(key('AP'), PDFDict);
    expect(regenerated.get(key('N'))).toBe(regenerated.get(key('D')));
    expect(regenerated.get(key('N'))).toBe(regenerated.get(key('R')));
    expect(regenerated.get(key('N'))).not.toBe(appearance.get(key('N')));
  });

  it('moves terminal fields across a hierarchy without resetting inherited values or widget ownership', async () => {
    const input = await PDFDocument.create();
    const page = input.addPage();
    page.drawText('Unrelated original text');
    const form = input.getForm();
    const field = form.createTextField('department.person.name');
    field.setText('Inherited');
    field.addToPage(page, { x: 30, y: 85, width: 150, height: 24 });
    const parent = field.acroField.dict.lookup(key('Parent'), PDFDict);
    for (const name of ['FT', 'V']) {
      parent.set(key(name), field.acroField.dict.get(key(name))!);
      field.acroField.dict.delete(key(name));
    }
    parent.set(key('DV'), PDFString.of('Inherited default'));
    parent.set(key('Q'), PDFNumber.of(2));
    const other = form.createTextField('destination.other');
    other.addToPage(page, { x: 30, y: 20, width: 150, height: 24 });
    const source = await input.save({ updateFieldAppearances: false });
    const session = await PDFDocument.load(source);
    const editor = editorFor(session);
    const original = editor
      .formFields()
      .find(({ name }) => name === 'department.person.name')!;
    expect(original.value).toBe('Inherited');
    editor.changeForms([
      {
        id: original.id,
        field: { ...original, name: 'destination.section.name' },
      },
    ]);
    const output = await PDFDocument.load(await save(source, editor));
    expect(
      inspectForms(output).fields.find(({ id }) => id === original.id),
    ).toMatchObject({
      name: 'destination.section.name',
      defaultValue: 'Inherited default',
      value: 'Inherited',
      widgets: original.widgets,
    });
    const terminal = output.getForm().getTextField('destination.section.name');
    expect(terminal.ref.toString()).toBe(original.id);
    expect(terminal.acroField.dict.lookup(key('Q'), PDFNumber).asNumber()).toBe(
      2,
    );
    expect(terminal.acroField.getWidgets()[0]!.P()).toBe(output.getPage(0).ref);
    expect(output.getForm().getTextField('destination.other')).toBeDefined();
    const nested = editorFor(output);
    const edited = nested.formFields().find(({ id }) => id === original.id)!;
    nested.changeForms([
      {
        id: edited.id,
        field: { ...edited, name: 'destination.section.name.record' },
      },
    ]);
    const moved = await PDFDocument.load(
      await save(await output.save({ updateFieldAppearances: false }), nested),
    );
    const materialized = moved
      .getForm()
      .getTextField('destination.section.name.record');
    expect(materialized.ref.toString()).toBe(original.id);
    expect(materialized.getText()).toBe('Inherited');
  });

  it('persists CJK comb text with auto sizing without requiring the viewer to generate an appearance', async () => {
    const input = await PDFDocument.create();
    input.addPage();
    const source = await input.save();
    const editor = editorFor(input);
    const comb = field('text', {
      maxLength: 8,
      comb: true,
      value: '東京한A',
      style: { ...defaultFormStyle, size: 0 },
    });
    editor.changeForms([{ id: comb.id, field: comb }]);
    const bytes = await save(source, editor);
    const output = await PDFDocument.load(bytes);
    const text = output.getForm().getTextField(comb.name);
    expect(text.isCombed()).toBe(true);
    expect(text.getMaxLength()).toBe(8);
    expect(text.acroField.getDefaultAppearance()).toMatch(/\s0 Tf/u);
    expect(inspectForms(output).fields[0]?.style?.size).toBe(0);
    const pdf = getDocument({ data: bytes.slice(), verbosity: 0 });
    try {
      const [annotation] = await (
        await (await pdf.promise).getPage(1)
      ).getAnnotations();
      expect(annotation).toMatchObject({
        fieldValue: '東京한A',
        hasAppearance: true,
        comb: true,
      });
    } finally {
      await pdf.destroy();
    }
  });

  it('keeps tagged field OBJR and ParentTree identities during a value edit', async () => {
    const input = await PDFDocument.create();
    const page = input.addPage();
    page.drawText('Tagged original body');
    const field = input.getForm().createTextField('application.name');
    field.setText('Before');
    field.addToPage(page, { x: 45, y: 90, width: 160, height: 24 });
    const widget = field.acroField.Kids()!.get(0) as PDFRef;
    input.context
      .lookup(widget, PDFDict)
      .set(key('StructParent'), PDFNumber.of(4));
    const structure = input.context.obj({ Type: 'StructTreeRoot' });
    const root = input.context.register(structure);
    const form = input.context.register(
      input.context.obj({
        Type: 'StructElem',
        S: 'Form',
        P: root,
        Pg: page.ref,
        K: { Type: 'OBJR', Pg: page.ref, Obj: widget },
      }),
    );
    structure.set(key('K'), input.context.obj([form]));
    structure.set(key('ParentTree'), input.context.obj({ Nums: [4, form] }));
    structure.set(key('ParentTreeNextKey'), PDFNumber.of(5));
    input.catalog.set(key('StructTreeRoot'), root);
    input.catalog.set(key('MarkInfo'), input.context.obj({ Marked: true }));
    const source = await input.save();
    const editor = editorFor(await PDFDocument.load(source));
    const model = editor.formFields()[0]!;
    editor.changeForms([
      { id: model.id, field: { ...model, value: '서울 Tokyo' } },
    ]);
    const output = await PDFDocument.load(await save(source, editor));
    const tags = output.catalog.lookup(key('StructTreeRoot'), PDFDict);
    const entry = tags.lookup(key('K'), PDFArray).lookup(0, PDFDict);
    const tree = tags
      .lookup(key('ParentTree'), PDFDict)
      .lookup(key('Nums'), PDFArray);
    expect(entry.lookup(key('K'), PDFDict).get(key('Obj'))).toBe(widget);
    expect(tree.get(1)).toBe(form);
    expect(output.getPage(0).node.Annots()!.get(0)).toBe(widget);
    expect(output.getForm().getTextField(model.name).getText()).toBe(
      '서울 Tokyo',
    );
  });

  it('keeps optional-content membership, the hidden default, and widget values in page composition', async () => {
    const input = await PDFDocument.create();
    const page = input.addPage();
    input.addPage();
    const field = input.getForm().createTextField('layered.name');
    field.setText('Before');
    field.addToPage(page, { x: 45, y: 90, width: 160, height: 24 });
    const layer = input.context.register(
      input.context.obj({ Type: 'OCG', Name: PDFString.of('Private notes') }),
    );
    const membership = input.context.register(
      input.context.obj({ Type: 'OCMD', OCGs: [layer], P: 'AllOn' }),
    );
    field.acroField.getWidgets()[0]!.dict.set(key('OC'), membership);
    input.catalog.set(
      key('OCProperties'),
      input.context.obj({
        OCGs: [layer],
        D: { BaseState: 'ON', OFF: [layer], Order: [layer] },
      }),
    );
    const source = await input.save();
    const editor = editorFor(await PDFDocument.load(source));
    const model = editor.formFields()[0]!;
    editor.changeForms([
      { id: model.id, field: { ...model, value: 'Updated' } },
    ]);
    editor.select(0);
    editor.apply({ kind: 'duplicate' });
    const bytes = await save(source, editor);
    const output = await PDFDocument.load(bytes);
    const layers = output.catalog.lookup(key('OCProperties'), PDFDict);
    const declared = layers.lookup(key('OCGs'), PDFArray).get(0);
    expect(
      layers.lookup(key('D'), PDFDict).lookup(key('OFF'), PDFArray).get(0),
    ).toBe(declared);
    for (const saved of inspectForms(output).fields) {
      const widget = output
        .getForm()
        .getTextField(saved.name)
        .acroField.getWidgets()[0]!;
      expect(
        widget.dict
          .lookup(key('OC'), PDFDict)
          .lookup(key('OCGs'), PDFArray)
          .get(0),
      ).toBe(declared);
      expect(saved.value).toBe('Updated');
    }
    const pdf = getDocument({ data: bytes.slice(), verbosity: 0 });
    try {
      const config = await (await pdf.promise).getOptionalContentConfig();
      const [group] = config.getOrder();
      expect(config.getGroup(group)).toMatchObject({
        name: 'Private notes',
        visible: false,
      });
    } finally {
      await pdf.destroy();
    }
    const layerEditor = editorFor(output);
    const original = layerEditor
      .formFields()
      .find(({ name }) => name === model.name)!;
    layerEditor.changeForms([
      { id: original.id, field: original, flatten: true },
    ]);
    const flattened = await PDFDocument.load(await save(bytes, layerEditor));
    expect(inspectForms(flattened).fields).toHaveLength(1);
    const properties = flattened
      .getPage(original.widgets[0]!.pageIndex)
      .node.Resources()!
      .lookup(key('Properties'), PDFDict);
    const layerProperty = properties.lookup(key('PDFNekoLayer0'), PDFDict);
    expect(layerProperty.lookup(key('OCGs'), PDFArray).get(0)).toBe(declared);
  });
});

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
