import { test, expect, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { PDFDocument, PDFName, PDFDict } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { selectLocalFiles } from './file-selection';
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
async function open(page: Page) {
  await page.goto('/en/');
  await expect(page.locator('input[type=file]')).toBeEnabled();
  await selectLocalFiles(
    page.locator('input[type=file]'),
    resolve('tests/fixtures/generated/pages-1.pdf'),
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
async function addImage(page: Page, file: string) {
  const chosen = page.waitForEvent('filechooser');
  await button(page, 'Add image').click();
  await (await chosen).setFiles(resolve('tests/fixtures/source/images', file));
  await expect(page.locator('input[type=file]')).toHaveCount(1);
  await expect(button(page, 'Add image')).toBeEnabled();
  await expect(
    page.locator('[data-kind=image][data-selected=true]'),
  ).toBeVisible();
}
async function save(page: Page) {
  const pending = page.waitForEvent('download');
  await button(page, 'Save a copy').click();
  const out = await pending;
  await expect(button(page, 'Save a copy')).toBeEnabled();
  return out;
}
test('real alpha image, vector shapes and text share ordering/history and save as independent PDF content', async ({
  page,
}) => {
  await open(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await addImage(page, 'alpha.png');
  await expect(page.locator('.document-name')).toContainText('pages-1.pdf');
  await expect(page.locator('.document-name')).toContainText('Unsaved changes');
  await expect(page.locator('[data-kind=image] image')).toHaveAttribute(
    'href',
    /^blob:/,
  );
  await page
    .getByRole('combobox', { name: 'Add shape', exact: true })
    .selectOption('rectangle');
  await place(page, 110, 130);
  await page.getByLabel('No fill', { exact: true }).uncheck();
  await page.getByLabel('Fill color', { exact: true }).fill('#ee2200');
  await button(page, 'Apply changes').click();
  await button(page, 'Send to back').click();
  await button(page, 'Undo').click();
  await button(page, 'Redo').click();
  await button(page, 'Select PDF text').click();
  await button(page, 'Add text').click();
  await place(page, 90, 180);
  await page
    .getByRole('textbox', { name: 'Text content', exact: true })
    .fill('Mixed 日本語 한국어');
  await expect(button(page, 'Apply text')).toBeEnabled();
  await button(page, 'Apply text').click();
  const out = await save(page),
    path = (await out.path())!,
    bytes = new Uint8Array(await readFile(path));
  execFileSync('qpdf', ['--check', path]);
  const parsed = await PDFDocument.load(bytes);
  expect(parsed.getPageCount()).toBe(1);
  expect(
    parsed
      .getPage(0)
      .node.Resources()!
      .lookup(PDFName.of('XObject'), PDFDict)
      .entries(),
  ).toHaveLength(1);
  const task = getDocument({ data: bytes, verbosity: 0 });
  try {
    const pdf = await task.promise;
    const content = await (await pdf.getPage(1)).getTextContent();
    const text = content.items
      .flatMap((v) => ('str' in v ? [v.str] : []))
      .join('');
    expect(text).toContain('Mixed 日本語 한국어');
    expect(text).toContain('Local PDF fixture');
  } finally {
    await task.destroy();
  }
  await selectLocalFiles(page.locator('input[type=file]'), {
    name: out.suggestedFilename(),
    mimeType: 'application/pdf',
    buffer: await readFile(path),
  });
  await expect(page.locator('.text-object')).toHaveCount(0);
  await expect(
    page.locator('.pdf-page [data-render-state=ready]'),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
test('all five shapes expose valid inspector controls, line endpoints, keyboard and undo', async ({
  page,
}) => {
  await open(page);
  for (const kind of [
    'rectangle',
    'ellipse',
    'line',
    'arrow',
    'double-arrow',
  ]) {
    await page
      .getByRole('combobox', { name: 'Add shape', exact: true })
      .selectOption(kind);
    await place(page);
  }
  await expect(page.locator('[data-kind=shape]')).toHaveCount(5);
  await page.getByLabel('End X', { exact: true }).fill('90');
  await page.getByLabel('Opacity', { exact: true }).fill('0.4');
  await button(page, 'Apply changes').click();
  const selected = page.locator('[data-kind=shape][data-selected=true]');
  await selected.focus();
  const before = await selected.getAttribute('style');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(selected).not.toHaveAttribute('style', before!);
  await page.keyboard.press('Delete');
  await expect(page.locator('[data-kind=shape]')).toHaveCount(4);
  await button(page, 'Undo').click();
  await expect(page.locator('[data-kind=shape]')).toHaveCount(5);
  await page.locator('[data-kind=shape]').last().focus();
  await button(page, 'Rotate object 90°').click();
  await button(page, 'Cancel changes').click();
  await save(page);
});
for (const file of ['orientation-6.jpg', 'quadrants.webp'])
  test(`local ${file} image insertion retains current PDF and real output`, async ({
    page,
  }) => {
    await open(page);
    await addImage(page, file);
    await button(page, 'Rotate object 90°').click();
    await button(page, 'Apply changes').click();
    const out = await save(page);
    const bytes = new Uint8Array(await readFile((await out.path())!));
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });

test('invalid graphic drafts recover preview and aspect without console errors', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await open(page);
  await addImage(page, 'alpha.png');
  const width = page.getByLabel('Box width (pt)', { exact: true });
  await width.fill('');
  await expect(button(page, 'Apply changes')).toBeDisabled();
  await expect(page.getByRole('alert')).toBeVisible();
  await width.fill('240');
  await expect(page.getByLabel('Box height (pt)', { exact: true })).toHaveValue(
    '160',
  );
  await expect(page.locator('[data-kind=image] image')).toHaveAttribute(
    'href',
    /^blob:/,
  );
  await button(page, 'Apply changes').click();
  await page
    .getByRole('combobox', { name: 'Add shape', exact: true })
    .selectOption('arrow');
  await place(page, 100, 150);
  await page.getByLabel('End X', { exact: true }).fill('');
  await expect(button(page, 'Apply changes')).toBeDisabled();
  await page.getByLabel('End X', { exact: true }).fill('90');
  await button(page, 'Apply changes').click();
  await save(page);
  expect(errors).toEqual([]);
});
