import { test, expect, type Page, type Worker } from '@playwright/test';
import { messages, locales } from '@pdf/i18n';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { PDFDocument, PDFName, PDFDict } from 'pdf-lib';
import { selectLocalFiles } from './file-selection';
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
async function open(page: Page, fixture = 'pages-1.pdf') {
  await page.goto('/en/');
  await expect(page.locator('input[type=file]')).toBeEnabled();
  await selectLocalFiles(
    page.locator('input[type=file]'),
    resolve('tests/fixtures/generated', fixture),
  );
  await expect(button(page, 'Save a copy')).toBeEnabled();
  await expect(
    page.locator('.pdf-page[data-page="1"] [data-render-state=ready]'),
  ).toBeVisible();
}
async function place(page: Page, x = 70, y = 110) {
  await page
    .locator('.pdf-page[data-page="1"] .text-placement')
    .click({ position: { x, y } });
}
async function addImage(page: Page) {
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Add image').click();
  await (
    await chooser
  ).setFiles(resolve('tests/fixtures/source/images/alpha.png'));
  await expect(button(page, 'Add image')).toBeEnabled();
  await expect(
    page.locator('[data-kind=image][data-selected=true]'),
  ).toBeVisible();
}
test('a slow multi-chunk JPEG commits once to the page selected when the picker opened', async ({
  page,
}) => {
  await open(page, 'pages-12.pdf');
  const jpeg = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1800;
    canvas.height = 1200;
    const drawing = canvas.getContext('2d')!;
    const image = drawing.createImageData(canvas.width, canvas.height);
    let seed = 7;
    for (let n = 0; n < image.data.length; n += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      image.data[n] = seed >>> 24;
      image.data[n + 1] = (seed >>> 16) & 255;
      image.data[n + 2] = (seed >>> 8) & 255;
      image.data[n + 3] = 255;
    }
    drawing.putImageData(image, 0, 0);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1]!;
  });
  const buffer = Buffer.from(jpeg, 'base64');
  expect(buffer.byteLength).toBeGreaterThan(512 * 1024);
  await button(page, 'Next page').click();
  await expect(page.locator('.page-form input')).toHaveValue('2');
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    '**/image-worker-*.js',
    async (route) => {
      await gate;
      await route.continue();
    },
    { times: 1 },
  );
  try {
    const choosing = page.waitForEvent('filechooser');
    await button(page, 'Add image').click();
    await (
      await choosing
    ).setFiles({
      name: '한글 日本語 photo.jpg',
      mimeType: 'image/jpeg',
      buffer,
    });
    await expect(button(page, 'Cancel image import')).toBeEnabled();
    await expect(
      page
        .getByRole('status')
        .filter({ hasText: 'Opening and preparing the image' }),
    ).toBeVisible();
    await expect(button(page, 'Add image')).toBeDisabled();
    await expect(page.locator('.text-placement')).toHaveCount(0);
    await page
      .locator('.pdf-page[data-page="2"]')
      .click({ position: { x: 30, y: 30 } });
    await button(page, 'Next page').click();
    await expect(page.locator('.page-form input')).toHaveValue('3');
  } finally {
    release();
  }
  await expect(
    page.locator(
      '.pdf-page[data-page="2"] [data-kind=image][data-selected=true]',
    ),
  ).toHaveCount(1);
  await expect(
    page.locator('.pdf-page[data-page="3"] [data-kind=image]'),
  ).toHaveCount(0);
  await button(page, 'Previous page').click();
  await expect(page.locator('.page-form input')).toHaveValue('2');
  const image = page.locator('.pdf-page[data-page="2"] [data-kind=image]');
  await expect(image.locator('[data-resize=true]')).toBeVisible();
  expect(
    await image.evaluate((item) => {
      const frame = item.getBoundingClientRect();
      const pageRect = item.closest('.pdf-page')!.getBoundingClientRect();
      return Math.hypot(
        frame.x + frame.width / 2 - pageRect.x - pageRect.width / 2,
        frame.y + frame.height / 2 - pageRect.y - pageRect.height / 2,
      );
    }),
  ).toBeLessThan(2);
  await page
    .locator('.pdf-page[data-page="2"]')
    .click({ position: { x: 30, y: 30 } });
  await expect(image).toHaveCount(1);
  await button(page, 'Undo').click();
  await expect(image).toHaveCount(0);
  await button(page, 'Redo').click();
  await expect(image).toHaveCount(1);
});
test('pointer movement, aspect resize and arrow endpoint changes use unified undo', async ({
  page,
}) => {
  await open(page);
  await addImage(page);
  const image = page.locator('[data-kind=image]');
  const width = page.getByLabel(messages.en.viewer.textEditor.width, {
    exact: true,
  });
  const initialWidth = await width.inputValue();
  await image.scrollIntoViewIfNeeded();
  const initial = await image.getAttribute('style'),
    rect = (await image.boundingBox())!;
  await page.mouse.move(rect.x + 30, rect.y + 30);
  await page.mouse.down();
  await page.mouse.move(rect.x + 55, rect.y + 47, { steps: 8 });
  await page.mouse.up();
  await expect(image).not.toHaveAttribute('style', initial!);
  await button(page, 'Undo').click();
  await expect(image).toHaveAttribute('style', initial!);
  await button(page, 'Redo').click();
  const resize = page.locator('[data-kind=image] [data-resize=true]');
  const corner = (await resize.boundingBox())!;
  await page.mouse.move(
    corner.x + corner.width / 2,
    corner.y + corner.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    corner.x + corner.width / 2 + 30,
    corner.y + corner.height / 2 + 20,
    { steps: 6 },
  );
  await page.mouse.up();
  const height = page.getByLabel(messages.en.viewer.textEditor.height, {
    exact: true,
  });
  expect(
    Number(await width.inputValue()) / Number(await height.inputValue()),
  ).toBeCloseTo(1.5, 3);
  await button(page, 'Undo').click();
  await expect(width).toHaveValue(initialWidth);
  await page
    .getByRole('combobox', { name: 'Add shape', exact: true })
    .selectOption('arrow');
  await place(page, 60, 100);
  const handle = page.locator('[data-endpoint=end]');
  await handle.scrollIntoViewIfNeeded();
  const end = (await handle.boundingBox())!;
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    end.x + end.width / 2 - 25,
    end.y + end.height / 2 - 15,
    { steps: 6 },
  );
  await page.mouse.up();
  await expect(page.getByLabel('End X', { exact: true })).not.toHaveValue(
    '160',
  );
  await button(page, 'Undo').click();
  await expect(page.getByLabel('End X', { exact: true })).toHaveValue('160');
});
test('invalid input and cancelled decoder can be retried; document replacement releases workers', async ({
  page,
}) => {
  const workers = new Set<Worker>();
  page.on('worker', (w) => {
    workers.add(w);
    w.on('close', () => workers.delete(w));
  });
  await open(page);
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Add image').click();
  await (
    await chooser
  ).setFiles({
    name: 'broken.png',
    mimeType: 'image/png',
    buffer: Buffer.from('not a PNG'),
  });
  await expect(page.getByRole('alert')).toContainText(
    'Could not decode this image',
  );
  await expect(page.locator('.document-name')).toContainText('pages-1.pdf');
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    '**/image-worker-*.js',
    async (route) => {
      await gate;
      await route.continue();
    },
    { times: 1 },
  );
  const next = page.waitForEvent('filechooser');
  await button(page, 'Add image').click();
  await (
    await next
  ).setFiles(resolve('tests/fixtures/source/images/alpha.png'));
  await expect(button(page, 'Cancel image import')).toBeEnabled();
  await button(page, 'Cancel image import').click();
  release();
  await expect(button(page, 'Add image')).toBeEnabled();
  await expect(page.locator('[data-kind=image]')).toHaveCount(0);
  await addImage(page);
  await selectLocalFiles(
    page.locator('input[type=file]'),
    resolve('tests/fixtures/generated/pages-12.pdf'),
  );
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Discard changes', exact: true })
    .click();
  await expect(page.locator('.document-name')).toContainText('pages-12.pdf');
  await expect(page.locator('[data-kind=image]')).toHaveCount(0);
  await button(page, 'Close document').click();
  await expect(page.locator('canvas,.text-object')).toHaveCount(0);
  await expect.poll(() => workers.size).toBe(0);
});
for (const locale of locales)
  test(`graphic tools ${locale}: narrow keyboard and forced colors`, async ({
    page,
  }) => {
    const t = messages[locale].viewer.textEditor;
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto(`/${locale}/`);
    await expect(page.locator('input[type=file]')).toBeEnabled();
    await selectLocalFiles(
      page.locator('input[type=file]'),
      resolve('tests/fixtures/generated/pages-1.pdf'),
    );
    await expect(
      button(page, messages[locale].viewer.management.save),
    ).toBeEnabled();
    await page
      .getByRole('combobox', { name: t.shape, exact: true })
      .selectOption('ellipse');
    await place(page, 40, 40);
    const object = page.locator('[data-kind=shape]');
    await object.focus();
    await expect(object).toBeFocused();
    const before = await object.getAttribute('style');
    await page.keyboard.press('ArrowRight');
    await expect(object).not.toHaveAttribute('style', before!);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
    await button(page, t.read).click();
    await expect(page.locator('.text-inspector')).toHaveCount(0);
  });
test('duplicate, rotate, crop, resize and extract retain independent image objects', async ({
  page,
}) => {
  await open(page, 'pages-12.pdf');
  await addImage(page);
  await button(page, 'Select PDF text').click();
  await button(page, 'Page 1').click();
  await button(page, 'Duplicate').click();
  await button(page, 'Page 2').click();
  const object = page.locator('.pdf-page[data-page="2"] [data-kind=image]');
  await expect(object).toHaveCount(1);
  await button(page, 'Rotate right').click();
  await button(page, 'Crop').click();
  let dialog = page.getByRole('dialog');
  await dialog
    .getByRole('combobox', { name: 'Units', exact: true })
    .selectOption('pt');
  await dialog.getByLabel('Top', { exact: true }).fill('10');
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
  await button(page, 'Resize page').click();
  dialog = page.getByRole('dialog');
  await dialog
    .getByRole('combobox', { name: 'Page size', exact: true })
    .selectOption('A5');
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
  await button(page, 'Add text').click();
  await object.focus();
  await page
    .getByLabel(messages.en.viewer.textEditor.width, { exact: true })
    .fill('100');
  await button(page, 'Apply changes').click();
  await button(page, 'Select PDF text').click();
  const pending = page.waitForEvent('download');
  await button(page, 'Extract selected').click();
  const extracted = await pending;
  const pdf = await PDFDocument.load(
    new Uint8Array(await readFile((await extracted.path())!)),
  );
  expect(pdf.getPageCount()).toBe(1);
  expect(
    pdf
      .getPage(0)
      .node.Resources()!
      .lookup(PDFName.of('XObject'), PDFDict)
      .entries(),
  ).toHaveLength(1);
  await expect(button(page, 'Save a copy')).toBeEnabled();
  await button(page, 'Delete').click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Delete', exact: true })
    .click();
  await button(page, 'Undo').click();
  const outputPending = page.waitForEvent('download');
  await button(page, 'Save a copy').click();
  const output = await outputPending;
  const reopened = await PDFDocument.load(
    new Uint8Array(await readFile((await output.path())!)),
  );
  expect(reopened.getPageCount()).toBe(13);
  for (const p of reopened.getPages().slice(0, 2))
    expect(
      p.node.Resources()!.lookup(PDFName.of('XObject'), PDFDict).entries(),
    ).toHaveLength(1);
});
