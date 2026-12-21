import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import fontkit from '@pdf-lib/fontkit';
import { degrees, PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { messages } from '@pdf/i18n';
import {
  hiddenTerm,
  privateTitle,
  redactionFixture,
  redactionTerm,
} from '../fixtures/redaction-fixture';
import { selectLocalFiles } from './file-selection';

const text = messages.en.redaction;
const control = (page: Page, id: string) =>
  page.locator(`[data-control="redaction.${id}"]`);
const qpdf = (args: string[]) =>
  execFileSync('qpdf', args, { encoding: 'utf8' });
const extract = (path: string) =>
  execFileSync('pdftotext', [path, '-'], { encoding: 'utf8' });

async function open(page: Page, file: string) {
  await page.goto('/en/');
  await page.locator('[data-control="workspace.redact"]').click();
  await expect(control(page, 'open')).toBeEnabled();
  await selectLocalFiles(
    page.locator('.redaction-workspace input[type=file]'),
    file,
  );
}
async function apply(page: Page) {
  await control(page, 'apply').click();
  await expect(page.getByRole('dialog')).toHaveAccessibleName(text.confirm);
  await control(page, 'confirm').click();
  await expect(control(page, 'save').or(page.getByRole('alert'))).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(control(page, 'save')).toBeEnabled({ timeout: 35_000 });
  await expect(control(page, 'surface')).toHaveAttribute(
    'data-render-state',
    'ready',
  );
}
async function download(page: Page, file: string) {
  const output = page.waitForEvent('download');
  await control(page, 'save').click();
  await (await output).saveAs(file);
}

async function draw(
  page: Page,
  [x0, y0, x1, y1]: [number, number, number, number],
) {
  const surface = control(page, 'surface');
  await expect(surface).toHaveAttribute('data-render-state', 'ready');
  await surface.scrollIntoViewIfNeeded();
  const bounds = (await surface.boundingBox())!;
  const at = (x: number, y: number): [number, number] => [
    bounds.x + (x / 440) * bounds.width,
    bounds.y + ((400 - y) / 400) * bounds.height,
  ];
  await page.mouse.move(...at(x0, y1));
  await page.mouse.down();
  await page.mouse.move(...at(x1, y0), { steps: 6 });
  await page.mouse.up();
}

async function imageSamples(prefix: string, pdf: string, image: number) {
  if (image === 0) execFileSync('pdfimages', [pdf, prefix]);
  const ppm = await readFile(`${prefix}-${String(image).padStart(3, '0')}.ppm`);
  const header = Buffer.from('P6\n48 48\n255\n');
  expect(ppm.subarray(0, header.length)).toEqual(header);
  return ppm.subarray(header.length);
}

test('literal search removes actual text, preserves neighboring content and strips selected metadata', async ({
  page,
}, info) => {
  const external: string[] = [];
  page.context().on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.hostname !== '127.0.0.1')
      external.push(url.origin);
  });
  const original = info.outputPath('input.pdf');
  const output = info.outputPath('redacted.pdf');
  const bytes = await redactionFixture();
  await writeFile(original, bytes);
  await open(page, original);
  await expect(control(page, 'surface')).toHaveAttribute(
    'data-render-state',
    'ready',
  );
  await page.getByText(text.search, { exact: true }).click();
  await control(page, 'search-query').fill(redactionTerm);
  await control(page, 'search-run').press('Enter');
  await control(page, 'search-add-all').click();
  await expect(control(page, 'search-add')).toHaveCount(1);
  await expect(control(page, 'mark-select')).toBeVisible();
  await control(page, 'undo').click();
  await expect(control(page, 'apply')).toBeDisabled();
  await control(page, 'redo').click();
  await expect(control(page, 'apply')).toBeEnabled();
  await control(page, 'verify-terms').check();
  await page.getByText(text.inspect, { exact: true }).click();
  await control(page, 'sanitize-metadata').check();
  await control(page, 'apply').click();
  await control(page, 'cancel-confirm').press('Escape');
  await expect(control(page, 'apply')).toBeFocused();
  await apply(page);
  await download(page, output);
  expect(qpdf(['--check', output])).toContain('No syntax');
  expect(qpdf(['--show-object=trailer', output])).not.toMatch(
    /\/(Info|Prev)\b/u,
  );
  expect(extract(output)).not.toContain(redactionTerm);
  expect(extract(output)).toContain('KEEP');
  expect(extract(output)).toContain('RETAIN');
  expect(extract(output)).toContain('Untouched second page');
  expect(extract(original)).toContain(redactionTerm);
  expect(await readFile(original)).toEqual(Buffer.from(bytes));
  expect(
    (
      await PDFDocument.load(await readFile(output), { updateMetadata: false })
    ).getTitle(),
  ).not.toBe(privateTitle);
  expect(external).toEqual([]);
});

test('checks real output across redaction batches and preserves unmarked pages', async ({
  page,
}, info) => {
  const source = await PDFDocument.create();
  source.setTitle('Synthetic batch fixture');
  for (let index = 1; index <= 56; index++) {
    const sheet = source.addPage([440, 400 + index]);
    sheet.drawText(`RETAINED_${String(index).padStart(2, '0')}`, {
      x: 40,
      y: 290,
      size: 14,
    });
    if (index !== 17 && index !== 54)
      sheet.drawText('PRIVATE', { x: 40, y: 330, size: 12 });
  }
  const input = info.outputPath('batch-input.pdf');
  const destination = info.outputPath('batch-output.pdf');
  const original = await source.save();
  await writeFile(input, original);
  await open(page, input);
  await page.getByText(text.search, { exact: true }).click();
  await control(page, 'search-query').fill('PRIVATE');
  await control(page, 'search-run').click();
  await control(page, 'search-add-all').click();
  await expect(control(page, 'mark-select').locator('option')).toHaveCount(54);
  await control(page, 'verify-terms').check();
  await apply(page);
  await download(page, destination);
  expect(qpdf(['--check', destination])).toContain('No syntax');
  expect(qpdf(['--show-xref', destination])).toMatch(/compressed; stream/u);
  const pages = extract(destination).split('\f').slice(0, 56);
  expect(pages).toHaveLength(56);
  for (const [index, content] of pages.entries()) {
    expect(content).toContain(`RETAINED_${String(index + 1).padStart(2, '0')}`);
    expect(content).not.toContain('PRIVATE');
  }
  const result = await PDFDocument.load(await readFile(destination), {
    updateMetadata: false,
  });
  expect(result.getTitle()).toBe(source.getTitle());
  expect(result.getPages().map((pdfPage) => pdfPage.getSize())).toEqual(
    source.getPages().map((pdfPage) => pdfPage.getSize()),
  );
  expect(await readFile(input)).toEqual(Buffer.from(original));
});

test('a drawn area removes invisible OCR and covered raster samples from the saved copy', async ({
  page,
}, info) => {
  const original = info.outputPath('image-source.pdf');
  const output = info.outputPath('image-redacted.pdf');
  await writeFile(original, await redactionFixture());
  await open(page, original);
  await draw(page, [32, 110, 182, 226]);
  await expect(control(page, 'mark-select').locator('option')).toHaveCount(1);
  await apply(page);
  await download(page, output);
  qpdf(['--check', output]);
  expect(extract(original)).toContain(hiddenTerm);
  expect(extract(output)).not.toContain(hiddenTerm);
  expect(extract(output)).toContain(redactionTerm);
  expect(
    await imageSamples(info.outputPath('result-image'), output, 0),
  ).toEqual(Buffer.alloc(48 * 48 * 3, 255));
  const expanded = info.outputPath('image-output-qdf.pdf');
  qpdf(['--qdf', '--object-streams=disable', output, expanded]);
  const graph = await readFile(expanded);
  expect(
    graph.includes(Buffer.from([197, 42, 163, 197, 42, 163, 197, 42, 163])),
  ).toBe(false);
});

test('partial pixel redaction clones a shared image and preserves unmarked samples and pages', async ({
  page,
}, info) => {
  const original = info.outputPath('shared-input.pdf');
  const output = info.outputPath('shared-output.pdf');
  await writeFile(original, await redactionFixture(true));
  await open(page, original);
  await draw(page, [32, 152, 83, 227]);
  await apply(page);
  await download(page, output);
  qpdf(['--check', output]);
  expect(extract(output)).toContain(hiddenTerm);
  const prefix = info.outputPath('shared-output-image');
  const first = await imageSamples(prefix, output, 0);
  const second = await imageSamples(prefix, output, 1);
  const input = await imageSamples(
    info.outputPath('shared-input-image'),
    original,
    0,
  );
  const sample = (data: Buffer, x: number, y: number) =>
    Array.from(data.subarray((y * 48 + x) * 3, (y * 48 + x) * 3 + 3));
  expect(sample(first, 7, 7)).toEqual([255, 255, 255]);
  expect(sample(first, 7, 44)).toEqual([197, 42, 163]);
  expect(sample(first, 38, 7)).toEqual([41, 183, 64]);
  expect(second).toEqual(input);
});

test('partial vector redaction rewrites the drawing operators around the marked rectangle', async ({
  page,
}, info) => {
  const original = info.outputPath('vector-input.pdf');
  const output = info.outputPath('vector-output.pdf');
  const expanded = info.outputPath('vector-output-qdf.pdf');
  await writeFile(original, await redactionFixture());
  await open(page, original);
  await draw(page, [228, 143, 277, 214]);
  await apply(page);
  await download(page, output);
  qpdf(['--qdf', '--object-streams=disable', output, expanded]);
  const operators = (await readFile(expanded)).toString('latin1');
  const paint = /0 0?\.3 0?\.8 rg .*?190 160 cm (.+?) f\*/u.exec(operators);
  expect(paint).not.toBeNull();
  const paths = paint![1]!.split(' h').filter((segment) => segment.trim());
  expect(paths).toHaveLength(2);
  const horizontal = paths.map((segment) =>
    [...segment.matchAll(/([\d.]+) [\d.]+ [ml]/gu)].map((match) =>
      Number(match[1]),
    ),
  );
  expect(horizontal[0]).toHaveLength(5);
  expect(horizontal[1]).toHaveLength(5);
  expect(Math.max(...horizontal[0]!)).toBeLessThanOrEqual(38.1);
  expect(Math.min(...horizontal[1]!)).toBeGreaterThanOrEqual(86.9);
  expect(extract(output)).toBe(extract(original));
});

test('protected inputs retain the existing guard and offer no save action', async ({
  page,
}) => {
  await open(page, resolve('tests/fixtures/source/password.pdf'));
  await expect(page.getByRole('alert')).toHaveText(text.errors.encrypted);
  await expect(control(page, 'save')).toHaveCount(0);
  await expect(control(page, 'apply')).toHaveCount(0);
  await selectLocalFiles(
    page.locator('.redaction-workspace input[type=file]'),
    resolve('tests/fixtures/source/signatures/certified.pdf'),
  );
  await expect(page.getByRole('alert')).toHaveText(text.errors.protected);
  await expect(control(page, 'apply')).toBeDisabled();
});

test('selected cleanup removes comments, form values, attachments and actions from saved objects', async ({
  page,
}, info) => {
  const original = info.outputPath('private-objects.pdf');
  const output = info.outputPath('cleaned-objects.pdf');
  const source = await PDFDocument.create();
  const first = source.addPage([440, 400]);
  first.drawText('Preserve page contents', { x: 45, y: 350 });
  first.node.addAnnot(
    source.context.register(
      source.context.obj({
        Type: 'Annot',
        Subtype: 'Text',
        Rect: [10, 50, 25, 65],
        Contents: PDFString.of('SYNTHETIC_COMMENT_3814'),
      }),
    ),
  );
  const field = source.getForm().createTextField('form.fixture');
  field.setText('SYNTHETIC_FIELD_3814');
  field.addToPage(first, { x: 70, y: 60 });
  await source.attach(
    Buffer.from('SYNTHETIC_ATTACHMENT_3814'),
    'attachment.bin',
  );
  source.catalog.set(
    PDFName.of('OpenAction'),
    source.context.obj({
      S: 'JavaScript',
      JS: PDFString.of('/* SYNTHETIC_SCRIPT_3814 */'),
    }),
  );
  await writeFile(original, await source.save());
  await open(page, original);
  await page.getByText(text.inspect, { exact: true }).click();
  for (const option of ['comments', 'formValues', 'attachments', 'actions']) {
    await control(page, `sanitize-${option}`).check();
  }
  await apply(page);
  await download(page, output);
  qpdf(['--check', output]);
  expect(extract(output).trim()).toBe('Preserve page contents');
  const inspected = await PDFDocument.load(await readFile(output), {
    updateMetadata: false,
  });
  expect(
    inspected.getForm().getTextField('form.fixture').getText(),
  ).toBeUndefined();
  expect(inspected.catalog.has(PDFName.of('OpenAction'))).toBe(false);
  const attachments = (file: string) =>
    JSON.parse(qpdf(['--json', '--json-key=attachments', file])).attachments;
  expect(Object.keys(attachments(original))).toEqual(['attachment.bin']);
  expect(attachments(output)).toEqual({});
  const expanded = info.outputPath('cleanup-qdf.pdf');
  qpdf(['--qdf', '--object-streams=disable', output, expanded]);
  const serialized = (await readFile(expanded)).toString('latin1');
  expect(serialized).not.toMatch(
    /SYNTHETIC_(COMMENT|FIELD|ATTACHMENT|SCRIPT)_3814/u,
  );
  expect(serialized).not.toMatch(/\/Subtype \/Text\b/u);
});

test('selectable PDF.js text becomes actual redaction geometry and leaves adjacent words intact', async ({
  page,
}, info) => {
  const original = info.outputPath('selection.pdf');
  const output = info.outputPath('selection-output.pdf');
  await writeFile(original, await redactionFixture());
  await open(page, original);
  await control(page, 'mode-text').press('Enter');
  const span = page
    .locator('.redaction-surface .textLayer span')
    .filter({ hasText: redactionTerm });
  await expect(span).toHaveCount(1);
  await span.evaluate((element, term) => {
    const node = element.firstChild!;
    const start = node.textContent!.indexOf(term);
    const selection = window.getSelection()!;
    const range = document.createRange();
    range.setStart(node, start);
    range.setEnd(node, start + term.length);
    selection.removeAllRanges();
    selection.addRange(range);
  }, redactionTerm);
  await control(page, 'add-selection').press('Enter');
  await expect(control(page, 'mark-select')).toBeVisible();
  await apply(page);
  await download(page, output);
  const extracted = extract(output);
  expect(extracted).not.toContain(redactionTerm);
  expect(extracted).toContain('KEEP');
  expect(extracted).toContain('RETAIN');
});

for (const locale of ['ja', 'ko'] as const) {
  test(`keyboard marks and localized confirmation in a narrow ${locale} workspace`, async ({
    page,
  }, info) => {
    const localized = messages[locale].redaction;
    const path = info.outputPath('narrow.pdf');
    await writeFile(path, await redactionFixture());
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/${locale}/`);
    await page.locator('[data-control="workspace.redact"]').click();
    await expect(page.locator('[data-control="workspace.switch"]')).toHaveValue(
      'redact',
    );
    await expect(control(page, 'open')).toHaveAccessibleName(localized.open);
    await selectLocalFiles(
      page.locator('.redaction-workspace input[type=file]'),
      path,
    );
    await control(page, 'mark-create').press('Space');
    await expect(control(page, 'mark-select').locator('option')).toHaveCount(1);
    await control(page, 'apply').press('Enter');
    await expect(page.getByRole('dialog')).toHaveAccessibleName(
      localized.confirm,
    );
    await control(page, 'cancel-confirm').press('Escape');
    await expect(control(page, 'apply')).toBeFocused();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
  });
}

test('CJK redaction survives a rotated, cropped page with a nondefault user unit', async ({
  page,
}, info) => {
  const original = info.outputPath('cjk-input.pdf');
  const output = info.outputPath('cjk-output.pdf');
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(
    await readFile('tests/fixtures/source/PDFTestSubset.otf'),
  );
  const first = pdf.addPage([440, 400]);
  first.setRotation(degrees(90));
  first.setCropBox(10, 15, 410, 370);
  first.node.set(PDFName.of('UserUnit'), pdf.context.obj(1.25));
  const target = '日本語のPDFテスト。';
  const retained = '한국어 PDF 테스트.';
  first.drawText(target, { x: 55, y: 280, font, size: 23 });
  first.drawText(retained, { x: 55, y: 220, font, size: 23 });
  await writeFile(original, await pdf.save());
  await open(page, original);
  await expect(control(page, 'surface')).toHaveAttribute(
    'data-render-state',
    'ready',
  );
  await page.getByText(text.search, { exact: true }).click();
  await control(page, 'search-query').fill(target);
  await control(page, 'search-run').press('Enter');
  await control(page, 'search-add').click();
  await control(page, 'verify-terms').check();
  await apply(page);
  await download(page, output);
  qpdf(['--check', output]);
  expect(extract(original)).toContain(target);
  expect(extract(output)).not.toContain(target);
  expect(extract(output)).toContain(retained);
  const result = await PDFDocument.load(await readFile(output), {
    updateMetadata: false,
  });
  const checked = result.getPage(0);
  expect(checked.getRotation().angle).toBe(90);
  expect(checked.getCropBox()).toEqual(first.getCropBox());
  expect(checked.node.lookup(PDFName.of('UserUnit'))?.toString()).toBe('1.25');
});

test('whole-copy verification withholds Save As while a selected term remains on an unmarked page', async ({
  page,
}, info) => {
  const file = info.outputPath('repeated-term.pdf');
  const pdf = await PDFDocument.create();
  for (let index = 0; index < 2; index++) {
    pdf.addPage([440, 400]).drawText(redactionTerm, { x: 55, y: 280 });
  }
  await writeFile(file, await pdf.save());
  await open(page, file);
  await page.getByText(text.search, { exact: true }).click();
  await control(page, 'search-query').fill(redactionTerm);
  await control(page, 'search-last').fill('1');
  await control(page, 'search-run').click();
  await control(page, 'search-add-all').click();
  await control(page, 'verify-terms').check();
  await control(page, 'apply').click();
  await control(page, 'confirm').click();
  await expect(page.getByRole('alert')).toHaveText(text.errors.residue);
  await expect(control(page, 'save')).toHaveCount(0);
  await expect(control(page, 'mark-select')).toBeVisible();
});

test('verified area replacement handles JPEG and transparent PNG placements', async ({
  page,
}, info) => {
  const original = info.outputPath('encoded-source.pdf');
  const output = info.outputPath('encoded-output.pdf');
  const jpg = await readFile('tests/fixtures/source/images/orientation-1.jpg');
  const png = await readFile('tests/fixtures/source/images/alpha.png');
  const pdf = await PDFDocument.create();
  const sheet = pdf.addPage([440, 400]);
  sheet.drawImage(await pdf.embedJpg(jpg), {
    x: 40,
    y: 145,
    width: 100,
    height: 80,
  });
  sheet.drawImage(await pdf.embedPng(png), {
    x: 150,
    y: 145,
    width: 100,
    height: 80,
  });
  sheet.drawText('Retain this heading', { x: 40, y: 325 });
  await writeFile(original, await pdf.save());
  await open(page, original);
  await draw(page, [32, 135, 260, 235]);
  await apply(page);
  await download(page, output);
  qpdf(['--check', output]);
  expect((await readFile(original)).includes(jpg)).toBe(true);
  expect((await readFile(output)).includes(jpg)).toBe(false);
  expect(extract(output)).toContain('Retain this heading');
  expect(
    await page
      .getByText(text.checkedImages, { exact: true })
      .locator('..')
      .locator('dd')
      .textContent(),
  ).toBe('2');
});

test('coordinates, repeat range and color produce verified marks on matching pages', async ({
  page,
}, info) => {
  const original = info.outputPath('range-source.pdf');
  const output = info.outputPath('range-output.pdf');
  const expanded = info.outputPath('range-qdf.pdf');
  const pdf = await PDFDocument.create();
  for (let index = 0; index < 2; index++) {
    const sheet = pdf.addPage([440, 400]);
    sheet.drawText('COVERED TARGET', { x: 45, y: 325, size: 14 });
    sheet.drawText('Retained line', { x: 45, y: 270, size: 14 });
  }
  await writeFile(original, await pdf.save());
  await open(page, original);
  await control(page, 'next').click();
  await expect(control(page, 'page')).toHaveValue('1');
  await control(page, 'previous').click();
  await control(page, 'zoom').selectOption('1.25');
  await control(page, 'mark-create').click();
  await control(page, 'mark-duplicate').click();
  await expect(control(page, 'mark-select').locator('option')).toHaveCount(2);
  await control(page, 'mark-remove').click();
  await control(page, 'coordinates-panel').press('Enter');
  for (const [coordinate, value] of [
    ['x0', '30'],
    ['y0', '315'],
    ['x1', '215'],
    ['y1', '345'],
  ] as const) {
    await control(page, `coordinate-${coordinate}`).fill(value);
  }
  await control(page, 'coordinates-apply').click();
  await control(page, 'repeat-panel').press('Enter');
  await control(page, 'repeat').click();
  await expect(control(page, 'mark-select').locator('option')).toHaveCount(2);
  await control(page, 'mark-select').selectOption('1');
  await control(page, 'mark-page').click();
  await expect(control(page, 'page')).toHaveValue('1');
  await control(page, 'color').fill('#ff0000');
  await apply(page);
  await download(page, output);
  qpdf(['--qdf', '--object-streams=disable', output, expanded]);
  expect((await readFile(expanded)).toString('latin1')).toContain('1 0 0 rg');
  expect(extract(output)).not.toContain('COVERED TARGET');
  expect(extract(output).match(/Retained line/gu)).toHaveLength(2);
});

test('private candidate review, cancellation and annotation consent preserve the draft', async ({
  page,
}, info) => {
  const input = info.outputPath('candidate-review.pdf');
  const doc = await PDFDocument.create();
  const first = doc.addPage([440, 400]);
  const second = doc.addPage([440, 400]);
  for (let i = 1; i <= 21; i++) {
    first.drawText(`synthetic${i}@example.invalid`, {
      x: 45,
      y: 358 - i * 14,
      size: 10,
    });
  }
  first.node.addAnnot(
    doc.context.register(
      doc.context.obj({
        Type: 'Annot',
        Subtype: 'Text',
        Rect: [44, 342, 58, 352],
        Contents: PDFString.of('Synthetic comment'),
      }),
    ),
  );
  second.node.set(
    PDFName.of('Thumb'),
    doc.context.register(
      doc.context.stream(new Uint8Array([120]), {
        Type: 'XObject',
        Subtype: 'Image',
        Width: 1,
        Height: 1,
        ColorSpace: 'DeviceGray',
        BitsPerComponent: 8,
      }),
    ),
  );
  second.drawText('Unaffected second page', { x: 45, y: 130 });
  await writeFile(input, await doc.save());
  await open(page, input);
  await control(page, 'mode-text').click();
  await control(page, 'mode-area').press('Enter');
  await expect(control(page, 'mode-area')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await control(page, 'search-panel').click();
  await control(page, 'search-query').fill('synthetic');
  await control(page, 'search-case').check();
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const wasm = '**/embedpdf-*.wasm';
  await page.route(wasm, async (route) => {
    await gate;
    await route.abort().catch(() => {});
  });
  try {
    const requested = page.waitForRequest((request) =>
      request.url().includes('/embedpdf-'),
    );
    await control(page, 'search-run').click();
    await requested;
    await control(page, 'cancel-job').press('Enter');
    await expect(page.getByRole('alert')).toHaveText(text.errors.cancelled);
  } finally {
    release();
    await page.unroute(wasm);
  }
  await control(page, 'search-pattern').selectOption('email');
  await control(page, 'search-first').fill('2');
  await control(page, 'search-run').click();
  await expect(page.getByText(text.emptySearch, { exact: true })).toBeVisible();
  await control(page, 'search-first').fill('1');
  await control(page, 'search-run').click();
  await expect(control(page, 'search-add')).toHaveCount(20);
  await control(page, 'search-more').click();
  await expect(control(page, 'search-add')).toHaveCount(21);
  await control(page, 'search-add').first().click();
  const count = await control(page, 'mark-select').locator('option').count();
  await control(page, 'repeat-panel').click();
  await control(page, 'repeat-first').fill('2');
  await control(page, 'repeat-last').fill('2');
  await control(page, 'repeat').click();
  await expect(control(page, 'mark-select').locator('option')).toHaveCount(
    count + 1,
  );
  await control(page, 'privacy-panel').click();
  await control(page, 'sanitize-thumbnails').check();
  await control(page, 'apply').click();
  await control(page, 'confirm').click();
  await expect(page.getByRole('alert')).toHaveText(text.errors.unsupported);
  await expect(control(page, 'mark-select').locator('option')).toHaveCount(
    count + 1,
  );
  await control(page, 'annotations').check();
  await apply(page);
  await control(page, 'review').click();
  await expect(control(page, 'page')).toHaveValue('1');
  await control(page, 'page').selectOption('0');
  await expect(control(page, 'page')).toHaveValue('0');
  await control(page, 'original').click();
  await expect(control(page, 'mark-select').locator('option')).toHaveCount(
    count + 1,
  );
});
