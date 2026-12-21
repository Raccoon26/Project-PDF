import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { writeFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { locales, messages } from '@pdf/i18n';
import { PDFDocument, PDFName, PDFNumber, degrees } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { selectLocalFiles } from './file-selection';

const control = (page: Page, id: string) =>
  page.locator(`[data-control="${id}"]`);
const fieldText = '東京 한국어 English';
async function input(page: Page, source: Buffer) {
  const fileInput = page.locator('.viewer input[type=file]').first();
  await expect(fileInput).toBeEnabled();
  await selectLocalFiles(fileInput, {
    name: 'synthetic-form.pdf',
    mimeType: 'application/pdf',
    buffer: source,
  });
  await expect(control(page, 'forms.open')).toBeEnabled();
}
async function fixture(existing = false) {
  const document = await PDFDocument.create();
  const page = document.addPage([420, 530]);
  page.drawText('Original body', { x: 45, y: 470 });
  page.setMediaBox(-20, -15, 440, 545);
  page.setCropBox(-10, 0, 420, 517);
  page.node.set(PDFName.of('UserUnit'), PDFNumber.of(1.25));
  page.setRotation(degrees(90));
  if (existing) {
    const field = document.getForm().createTextField('application.name');
    field.setText('Original');
    field.addToPage(page, { x: 50, y: 50, width: 160, height: 30 });
  }
  return Buffer.from(await document.save());
}

test('edits a page copy and creates and moves a form on a new page before the first save', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/en/');
  await input(page, await fixture(true));
  const thumbnail = (number: number) =>
    page.getByRole('button', { name: `Page ${number}`, exact: true });
  const onPage = (number: number, id: string) =>
    page.locator(`.pdf-page[data-page="${number}"] [data-control="${id}"]`);
  await thumbnail(1).click();
  await control(page, 'pages.duplicate').click();
  await control(page, 'forms.open').click();
  const copy = onPage(2, 'forms.fill.text');
  await expect(copy).toHaveValue('Original');
  await copy.fill('복제 Tokyo');
  await copy.press('Enter');
  await control(page, 'history.undo').click();
  await expect(copy).toHaveValue('Original');
  await control(page, 'history.redo').click();
  await expect(copy).toHaveValue('복제 Tokyo');
  await expect(onPage(1, 'forms.fill.text')).toHaveValue('Original');

  await page
    .getByRole('button', { name: 'Insert blank page', exact: true })
    .click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByRole('combobox', { name: 'Insert position', exact: true })
    .selectOption('end');
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
  await thumbnail(3).click();
  await control(page, 'forms.mode.design').click();
  await control(page, 'forms.add').click();
  await onPage(3, 'forms.widget.place').click({ position: { x: 110, y: 80 } });
  await control(page, 'forms.property.name').fill('application.reference');
  await control(page, 'forms.property.maximum').fill('10');
  const comb = control(page, 'forms.property.comb');
  await expect(comb).toHaveAccessibleName(
    'One character per box (requires maximum length)',
  );
  await comb.click();
  await expect(comb).toBeChecked();
  await comb.press('Space');
  await expect(comb).not.toBeChecked();
  await comb.press('Space');
  await expect(comb).toBeChecked();
  await control(page, 'forms.property.apply').click();
  await control(page, 'forms.mode.fill').click();
  const blank = onPage(3, 'forms.fill.text');
  await blank.fill('東京 서울');
  await blank.press('Enter');

  await control(page, 'forms.mode.design').click();
  await control(page, 'forms.field.select')
    .filter({ hasText: /PDFNekoCopy/ })
    .click();
  await thumbnail(3).click();
  const move = control(page, 'forms.widget.move.current');
  await expect(move).toHaveAccessibleName(
    messages.en.viewer.forms.moveWidgetHere,
  );
  await move.press('Enter');
  await expect(onPage(3, 'forms.widget.select')).toHaveCount(2);
  await control(page, 'history.undo').click();
  await expect(onPage(2, 'forms.widget.select')).toHaveCount(1);
  await move.click();
  await expect(onPage(3, 'forms.widget.select')).toHaveCount(2);
  const download = page.waitForEvent('download');
  await control(page, 'document.save').click();
  const path = info.outputPath('editable-derived-pages.pdf');
  await (await download).saveAs(path);
  execFileSync('qpdf', ['--check', path]);
  const pdf = getDocument({
    data: Uint8Array.from(await readFile(path)),
    verbosity: 0,
  });
  try {
    const opened = await pdf.promise;
    expect(await (await opened.getPage(2)).getAnnotations()).toHaveLength(0);
    expect(await (await opened.getPage(3)).getAnnotations()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fieldName: 'application.reference',
          fieldValue: '東京 서울',
          hasAppearance: true,
        }),
        expect.objectContaining({
          fieldName: expect.stringMatching(
            /^PDFNekoCopy\d+\.application\.name$/u,
          ),
          fieldValue: '복제 Tokyo',
          hasAppearance: true,
        }),
      ]),
    );
  } finally {
    await pdf.destroy();
  }
});

test('designs, fills, saves and reopens a real form without outbound requests', async ({
  page,
}, info) => {
  const external: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.host !== '127.0.0.1:4321')
      external.push(url.origin);
  });
  await page.goto('/en/');
  await input(page, await fixture());
  await control(page, 'forms.open').press('Space');
  await control(page, 'forms.mode.design').click();
  await control(page, 'forms.add').click();
  await control(page, 'forms.widget.place')
    .first()
    .click({ position: { x: 120, y: 80 } });
  await expect(control(page, 'forms.widget.resize')).toBeVisible();
  await control(page, 'forms.widget.select').first().press('ArrowRight');
  await control(page, 'forms.widget.resize').press('+');
  await control(page, 'forms.property.name').fill('application.full_name');
  await control(page, 'forms.property.label').fill('Full name');
  await control(page, 'forms.property.required').check();
  await control(page, 'forms.property.apply').click();
  await control(page, 'forms.mode.fill').click();
  const value = control(page, 'forms.fill.text');
  await expect(value).toHaveAccessibleName('Full name *');
  await control(page, 'forms.fill.next').click();
  await expect(value).toBeFocused();
  await value.fill(fieldText);
  await value.press('Enter');
  await expect(value).toHaveValue(fieldText);
  await control(page, 'history.undo').click();
  await expect(value).toHaveValue('');
  await control(page, 'history.redo').click();
  await expect(value).toHaveValue(fieldText);
  const pending = page.waitForEvent('download');
  await control(page, 'document.save').click();
  const output = info.outputPath('acroform.pdf');
  await (await pending).saveAs(output);
  execFileSync('qpdf', ['--check', output]);
  execFileSync('pdftoppm', [
    '-f',
    '1',
    '-l',
    '1',
    '-r',
    '72',
    '-png',
    '-singlefile',
    output,
    info.outputPath('acroform'),
  ]);
  expect(
    (await readFile(info.outputPath('acroform.png'))).byteLength,
  ).toBeGreaterThan(800);
  const bytes = await readFile(output);
  const task = getDocument({
    data: Uint8Array.from(bytes),
    verbosity: 0,
  });
  try {
    const document = await task.promise;
    const annotations = await (await document.getPage(1)).getAnnotations();
    expect(annotations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fieldName: 'application.full_name',
          fieldValue: fieldText,
          hasAppearance: true,
        }),
      ]),
    );
  } finally {
    await task.destroy();
  }
  await input(page, bytes);
  await control(page, 'forms.open').click();
  await expect(value).toHaveValue(fieldText);
  await value.fill('다시入力');
  await value.press('Enter');
  await expect(value).toHaveValue('다시入力');
  expect(external).toEqual([]);
});

test('creates and operates all standard field controls in both modes', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/en/');
  await input(page, await fixture());
  await control(page, 'forms.open').click();
  await control(page, 'forms.mode.design').click();
  const kinds = [
    'text',
    'multiline',
    'checkbox',
    'radio',
    'combo',
    'list',
  ] as const;
  for (const [index, kind] of kinds.entries()) {
    await control(page, 'forms.kind').selectOption(kind);
    await control(page, 'forms.add').click();
    await control(page, 'forms.widget.place')
      .first()
      .click({
        position: {
          x: 45 + (index % 2) * 230,
          y: 24 + Math.floor(index / 2) * 95,
        },
      });
    await expect(control(page, 'forms.field.select')).toHaveCount(index + 1);
  }
  await control(page, 'forms.mode.fill').click();
  await control(page, 'forms.fill.text').fill('One line');
  await control(page, 'forms.fill.text').press('Enter');
  await control(page, 'forms.fill.multiline').fill('第一行\n두 번째 줄');
  await control(page, 'forms.fill.multiline').press('Tab');
  await control(page, 'forms.fill.checkbox').check();
  await control(page, 'forms.fill.radio').check();
  await control(page, 'forms.fill.combo').selectOption('Option1');
  await control(page, 'forms.fill.list').selectOption('Option1');
  const pending = page.waitForEvent('download');
  await control(page, 'document.save').click();
  const output = info.outputPath('six-fields.pdf');
  await (await pending).saveAs(output);
  execFileSync('qpdf', ['--check', output]);
  const native = (await PDFDocument.load(await readFile(output))).getForm();
  expect(native.getFields()).toHaveLength(6);
  expect(native.getTextField('text_1').getText()).toBe('One line');
  expect(native.getTextField('multiline_2').getText()).toBe(
    '第一行\n두 번째 줄',
  );
  expect(native.getCheckBox('checkbox_3').isChecked()).toBe(true);
  expect(native.getOptionList('list_6').getSelected()).toEqual(['Option1']);
});

test('reviews JSON import, reset and selected flattening with shared undo', async ({
  page,
}, info) => {
  await page.goto('/en/');
  await input(page, await fixture(true));
  await control(page, 'forms.open').click();
  const value = control(page, 'forms.fill.text');
  await expect(value).toHaveValue('Original');
  await control(page, 'forms.actions').click();
  const promise = page.waitForEvent('filechooser');
  await control(page, 'forms.data.import').click();
  await (
    await promise
  ).setFiles({
    name: 'form-values.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'pdfneko.form-values.v1',
        fields: [
          { name: 'application.name', kind: 'text', value: fieldText },
          { name: 'missing', kind: 'text', value: 'ignored' },
        ],
      }),
    ),
  });
  await expect(page.getByRole('dialog')).toContainText('application.name');
  await control(page, 'forms.confirm.apply').click();
  await expect(value).toHaveValue(fieldText);
  const download = page.waitForEvent('download');
  await control(page, 'forms.data.export').click();
  const exported = info.outputPath('form-values.json');
  await (await download).saveAs(exported);
  expect(JSON.parse(await readFile(exported, 'utf8')).fields).toEqual([
    { name: 'application.name', kind: 'text', value: fieldText },
  ]);
  await control(page, 'forms.reset.all').click();
  await control(page, 'forms.confirm.cancel').click();
  await expect(value).toHaveValue(fieldText);
  await control(page, 'forms.reset.all').click();
  await control(page, 'forms.confirm.apply').click();
  await expect(value).toHaveValue('');
  await control(page, 'history.undo').click();
  await expect(value).toHaveValue(fieldText);
  await control(page, 'forms.mode.design').click();
  await control(page, 'forms.field.select').first().click();
  await control(page, 'forms.flatten.field').click();
  await control(page, 'forms.confirm.apply').click();
  await expect(control(page, 'forms.field.select')).toHaveCount(0);
  const pending = page.waitForEvent('download');
  await control(page, 'document.save').click();
  const output = info.outputPath('flattened-form.pdf');
  await (await pending).saveAs(output);
  execFileSync('qpdf', ['--check', output]);
  expect(
    execFileSync('pdftotext', [output, '-'], { encoding: 'utf8' }),
  ).toContain('Original body');
  expect(
    (await PDFDocument.load(await readFile(output))).getForm().getFields(),
  ).toHaveLength(0);
});

test('applies field properties and group placement without changing unrelated fields', async ({
  page,
}, info) => {
  const document = await PDFDocument.create();
  document.addPage([550, 700]);
  await page.goto('/en/');
  await input(page, Buffer.from(await document.save()));
  await control(page, 'forms.open').click();
  await control(page, 'forms.mode.design').click();
  const rows = control(page, 'forms.field.select');
  for (let index = 0; index < 3; index++) {
    await control(page, 'forms.add.centered').click();
    await control(page, 'forms.property.x').fill(String(40 + 150 * index));
    await control(page, 'forms.property.y').fill(String(120 + 18 * index));
    await control(page, 'forms.property.width').fill('90');
    await control(page, 'forms.property.height').fill('28');
    await control(page, 'forms.property.apply').click();
  }
  await rows.nth(0).click();
  await control(page, 'forms.property.name').fill('application.reference');
  await control(page, 'forms.property.label').fill('Reference number');
  await control(page, 'forms.property.maximum').fill('12');
  await control(page, 'forms.property.default').fill('D-100');
  await control(page, 'forms.property.required').check();
  await control(page, 'forms.property.readonly').check();
  await control(page, 'forms.property.appearance').click();
  await control(page, 'forms.property.font').selectOption('serif');
  await control(page, 'forms.property.font-size').fill('14');
  await control(page, 'forms.property.alignment').selectOption('center');
  await control(page, 'forms.property.color').fill('#143259');
  await control(page, 'forms.property.transparent').check();
  await control(page, 'forms.property.background').fill('#ffffff');
  await control(page, 'forms.property.border').fill('#1e3b2c');
  await control(page, 'forms.property.border-width').fill('2');
  await control(page, 'forms.property.apply').click();
  await rows.nth(1).click({ modifiers: ['Control'] });
  await rows.nth(2).click({ modifiers: ['Control'] });
  await control(page, 'forms.align.top').click();
  await control(page, 'forms.align.distribute').click();
  await control(page, 'forms.filter.kind').selectOption('text');
  await control(page, 'forms.filter.page').check();
  await control(page, 'forms.filter.missing').check();
  await expect(rows).toHaveCount(1);
  await control(page, 'forms.filter.missing').uncheck();
  await control(page, 'forms.mode.fill').click();
  const reference = page.getByRole('textbox', {
    name: 'Reference number *',
    exact: true,
  });
  await expect(reference).toHaveAttribute('readonly', '');
  await control(page, 'forms.mode.design').click();
  await rows.nth(0).click();
  await control(page, 'forms.property.readonly').uncheck();
  await control(page, 'forms.property.apply').click();
  await control(page, 'forms.mode.fill').click();
  await reference.fill('ABC-5');
  await reference.press('Enter');
  await control(page, 'forms.reset.field').click();
  await control(page, 'forms.confirm.apply').click();
  await expect(reference).toHaveValue('D-100');
  const pending = page.waitForEvent('download');
  await control(page, 'document.save').click();
  const output = info.outputPath('designed-properties.pdf');
  await (await pending).saveAs(output);
  execFileSync('qpdf', ['--check', output]);
  const form = (await PDFDocument.load(await readFile(output))).getForm();
  const saved = form.getTextField('application.reference');
  expect(saved.getText()).toBe('D-100');
  expect(saved.getMaxLength()).toBe(12);
  expect(saved.isRequired()).toBe(true);
  expect(saved.getAlignment()).toBe(1);
  expect(form.getTextField('text_2').getText()).toBe('');
  expect(
    form
      .getFields()
      .map((field) => field.acroField.getWidgets()[0]!.getRectangle().y),
  ).toEqual([156, 156, 156]);
});

test('keeps the workspace accessible at standard sizes and HiDPI', async ({
  browser,
}, info) => {
  const context = await browser.newContext({
    deviceScaleFactor: 2,
    baseURL: 'http://127.0.0.1:4321',
  });
  try {
    const page = await context.newPage();
    await page.goto('/en/');
    await input(page, await fixture(true));
    const open = control(page, 'forms.open');
    const viewport = page.locator('.pdf-viewport');
    const samples = [];
    for (const [width, height] of [
      [390, 844],
      [683, 384],
      [1024, 768],
      [1280, 720],
      [1366, 768],
      [1920, 1080],
    ] as const) {
      await page.setViewportSize({ width, height });
      const before = await viewport.boundingBox();
      await open.click();
      await expect(control(page, 'forms.fill.text')).toBeVisible();
      const during = await viewport.boundingBox();
      expect(during?.height).toBeGreaterThan(100);
      expect(during?.width).toBeGreaterThan(200);
      if (width === 390 || width === 1366)
        await page.screenshot({ path: info.outputPath(`forms-${width}.png`) });
      await open.click();
      await expect(control(page, 'forms.fill.text')).toHaveCount(0);
      await expect
        .poll(async () => (await viewport.boundingBox())?.height)
        .toBe(before?.height);
      samples.push({ width, height, before, during, deviceScaleFactor: 2 });
    }
    await writeFile(
      info.outputPath('forms-viewports.json'),
      JSON.stringify(samples, null, 2),
    );
  } finally {
    await context.close();
  }
});

for (const locale of locales) {
  test(`narrow ${locale} form controls remain keyboard accessible`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/${locale}/`);
    await input(page, await fixture(true));
    const open = control(page, 'forms.open');
    await expect(open).toHaveAccessibleName(
      messages[locale].viewer.forms.title,
    );
    await open.press('Enter');
    await expect(control(page, 'forms.mode.fill')).toHaveAccessibleName(
      messages[locale].viewer.forms.fill,
    );
    await expect(control(page, 'forms.fill.text')).toHaveValue('Original');
    await control(page, 'forms.search').fill('no-matching-field');
    await expect(control(page, 'forms.field.select')).toHaveCount(0);
    await control(page, 'forms.mode.fill').press('Escape');
    await expect(open).toBeFocused();
    await expect(control(page, 'forms.mode.fill')).toHaveCount(0);
    await expect
      .poll(
        async () =>
          (await page.locator('.pdf-viewport').boundingBox())?.height ?? 0,
      )
      .toBeGreaterThanOrEqual(470);
  });
}
