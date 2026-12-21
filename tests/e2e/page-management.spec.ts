import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PDFDocument, PDFName } from 'pdf-lib';
import { selectLocalFiles } from './file-selection';
const fixture = (name: string) => resolve('tests/fixtures/generated', name);
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
async function open(page: Page, name = 'mixed.pdf') {
  await expect(page.locator('input[type=file]')).toBeEnabled();
  await selectLocalFiles(page.locator('input[type=file]'), fixture(name));
  await expect(
    page.locator('.pdf-page [data-render-state=ready]').first(),
  ).toBeVisible();
  // Editing inspection starts only after Viewer metadata readiness. Observe the
  // actual rendered workspace before testing the separate editing capability.
  await expect(button(page, 'Save a copy')).toBeEnabled();
}

test('render readiness and independent edit inspection remain separate observable stages', async ({
  page,
  context,
}) => {
  let release!: () => void;
  const inspection = new Promise<void>((resolve) => {
    release = resolve;
  });
  await context.route('**/_astro/worker-*.js', async (route) => {
    await inspection;
    await route.continue();
  });
  try {
    await page.goto('/en/');
    await expect(page.locator('input[type=file]')).toBeEnabled();
    await selectLocalFiles(
      page.locator('input[type=file]'),
      fixture('pages-12.pdf'),
    );
    await expect(
      page.locator('.pdf-page[data-page="1"] [data-render-state=ready]'),
    ).toBeVisible();
    await expect(
      page.getByText('Checking editing support…', { exact: true }),
    ).toBeVisible();
    await expect(button(page, 'Save a copy')).toBeDisabled();
    release();
    await expect(button(page, 'Save a copy')).toBeEnabled();
    await expect(
      page.getByText('Checking editing support…', { exact: true }),
    ).toHaveCount(0);
    await button(page, 'Close document').click();
    await expect.poll(() => page.workers().length).toBe(0);
  } finally {
    release();
  }
});
async function download(page: Page, name: string) {
  const next = page.waitForEvent('download');
  await button(page, name).click();
  const result = await next;
  const path = await result.path();
  expect(path).toBeTruthy();
  await expect(button(page, 'Save a copy')).toBeEnabled();
  return {
    download: result,
    bytes: new Uint8Array(await readFile(path!)),
    path: path!,
  };
}
test('select, multi-reorder, rotate, delete, undo/redo, export and reopen real PDF', async ({
  page,
}) => {
  const external: string[] = [];
  const errors: string[] = [];
  page.on('request', (request) => {
    if (
      !request.url().startsWith('http://127.0.0.1:4321/') ||
      request.method() !== 'GET'
    )
      external.push(request.url());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/en/');
  await open(page);
  await button(page, 'Page 1').click();
  await button(page, 'Page 3').click({ modifiers: ['Control'] });
  await expect(
    page.getByText('2 pages selected', { exact: true }),
  ).toBeVisible();
  await page.getByText('More page actions', { exact: true }).click();
  await button(page, 'Move to end').click(); // [1,3,4,0,2]
  await button(page, 'Rotate right').click();
  await button(page, 'Delete').click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Delete', exact: true })
    .click();
  await expect(page.locator('.page-form')).toContainText('of 3');
  await button(page, 'Undo').click();
  await button(page, 'Redo').click();
  await button(page, 'Undo').click();
  const output = await download(page, 'Save a copy');
  expect(output.download.suggestedFilename()).toBe('mixed-edited.pdf');
  const pdf = await PDFDocument.load(output.bytes);
  expect(pdf.getPages().map((p) => p.getWidth())).toEqual([
    842, 800, 300, 595, 420,
  ]);
  expect(pdf.getPages().map((p) => p.getRotation().angle)).toEqual([
    0, 0, 270, 90, 180,
  ]);
  await expect(page.locator('.document-name')).not.toContainText(
    'Unsaved changes',
  );
  await selectLocalFiles(page.locator('input[type=file]'), output.path);
  await expect(button(page, 'Save a copy')).toBeEnabled();
  await expect(
    page.locator('.pdf-page [data-render-state=ready]').first(),
  ).toBeVisible();
  await expect(page.locator('.page-form')).toContainText('of 5');
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});
test('range selection, duplicate, extraction and dirty close/replace with Cancel/Discard/Save', async ({
  page,
}) => {
  await page.goto('/en/');
  await open(page);
  await button(page, 'Page 2').click();
  await button(page, 'Page 4').click({ modifiers: ['Shift'] });
  await expect(
    page.getByText('3 pages selected', { exact: true }),
  ).toBeVisible();
  await button(page, 'Duplicate').click();
  await expect(page.locator('.page-form')).toContainText('of 8');
  const extracted = await download(page, 'Extract selected');
  expect(extracted.download.suggestedFilename()).toBe('mixed-pages-3-5-7.pdf');
  const pdf = await PDFDocument.load(extracted.bytes);
  expect(pdf.getPages().map((p) => p.getWidth())).toEqual([842, 420, 800]);
  await expect(page.locator('.document-name')).toContainText('Unsaved changes');
  await button(page, 'Close document').click();
  await expect(
    page.getByRole('dialog', { name: 'Unsaved changes' }),
  ).toBeVisible();
  await button(page, 'Cancel').click();
  await expect(page.locator('.page-form')).toContainText('of 8');
  await selectLocalFiles(
    page.locator('input[type=file]'),
    fixture('pages-1.pdf'),
  );
  await button(page, 'Discard changes').click();
  await expect(page.locator('.page-form')).toContainText('of 1');
  await expect(button(page, 'Save a copy')).toBeEnabled();
  await button(page, 'Page 1').click();
  await button(page, 'Rotate right').click();
  await button(page, 'Close document').click();
  const next = page.waitForEvent('download');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Save a copy', exact: true })
    .click();
  await next;
  await expect(page.locator('.pdf-page')).toHaveCount(0);
});
test('real drag reorder, keyboard undo, all-page delete protection and Worker cleanup', async ({
  page,
}) => {
  // Keep both real drag endpoints visible in the viewport-fitted workspace.
  await page.setViewportSize({ width: 1280, height: 1100 });
  const live = new Set<string>();
  page.on('worker', (worker) => {
    const id = worker.url() + Math.random();
    live.add(id);
    worker.on('close', () => live.delete(id));
  });
  await page.goto('/en/');
  await open(page);
  // Show both endpoints before pointer-down; scrolling the outer document in
  // the middle of a native drag changes its screen coordinates.
  await button(page, 'Page 3').scrollIntoViewIfNeeded();
  await button(page, 'Page 1').dragTo(button(page, 'Page 3'), {
    targetPosition: { x: 60, y: 15 },
  });
  await expect(page.locator('.document-name')).toContainText('Unsaved changes');
  await page.getByRole('region', { name: 'PDF workspace' }).focus();
  await page.keyboard.press('Control+z');
  await expect(page.locator('.document-name')).not.toContainText(
    'Unsaved changes',
  );
  await page.keyboard.press('Control+Shift+z');
  const output = await download(page, 'Save a copy');
  expect(
    (await PDFDocument.load(output.bytes)).getPages().map((p) => p.getWidth()),
  ).toEqual([842, 595, 420, 800, 300]);
  await button(page, 'Select all').click();
  await button(page, 'Delete').click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Delete', exact: true })
    .click();
  await expect(page.getByRole('alert')).toContainText('Keep at least one page');
  await expect(page.locator('.page-form')).toContainText('of 5');
  await button(page, 'Close document').click();
  await expect.poll(() => live.size).toBe(0);
});
test('structure preservation gates leave viewer available; password regression and localized tools', async ({
  page,
}) => {
  await page.goto('/en/');
  for (const name of ['annotations.pdf', 'links.pdf', 'outlines.pdf']) {
    await open(page, name);
    const result = await download(page, 'Save a copy');
    const reopened = await PDFDocument.load(result.bytes);
    expect(reopened.getPageCount()).toBe(1);
    if (name !== 'outlines.pdf')
      expect(reopened.getPage(0).node.has(PDFName.of('Annots'))).toBe(true);
  }
  await selectLocalFiles(
    page.locator('input[type=file]'),
    fixture('forms.pdf'),
  );
  await expect(button(page, 'Save a copy')).toBeEnabled();
  await expect(
    page.locator('.pdf-page [data-render-state=ready]').first(),
  ).toBeVisible();
  await button(page, 'Page 1').click();
  await expect(button(page, 'Duplicate')).toBeEnabled();
  await expect(button(page, 'Rotate right')).toBeEnabled();
  await button(page, 'Forms').click();
  const field = page.getByRole('textbox', { name: 'synthetic', exact: true });
  await field.fill('Saved through page remapping');
  await field.press('Tab');
  await button(page, 'Duplicate').click();
  const { bytes } = await download(page, 'Save a copy');
  await expect(button(page, 'Save a copy')).toBeEnabled();
  const form = await PDFDocument.load(bytes);
  expect(form.getForm().getTextField('synthetic').getText()).toBe(
    'Saved through page remapping',
  );
  expect(form.getPageCount()).toBe(2);
  const copy = form
    .getForm()
    .getFields()
    .find((item) => /^PDFNekoCopy\d+\.synthetic$/u.test(item.getName()));
  expect(copy).toBeDefined();
  expect(form.getForm().getTextField(copy!.getName()).getText()).toBe(
    'Saved through page remapping',
  );
  await button(page, 'Forms').click();
  await expect(
    page.getByRole('complementary', { name: 'Forms', exact: true }),
  ).toHaveCount(0);
  await selectLocalFiles(
    page.locator('input[type=file]'),
    resolve('tests/fixtures/source/password.pdf'),
  );
  await page.getByLabel('Password', { exact: true }).fill('viewer-test');
  await button(page, 'Unlock').click();
  await expect(page.getByRole('alert')).toContainText(
    'Encrypted or restricted',
  );
  await expect(button(page, 'Save a copy')).toBeDisabled();
  await expect(
    page.locator('.pdf-page [data-render-state=ready]'),
  ).toBeVisible();
  for (const [locale, label] of [
    ['ja', 'コピーを保存'],
    ['ko', '복사본 저장'],
  ]) {
    await page.goto(`/${locale}/`);
    await selectLocalFiles(
      page.locator('input[type=file]'),
      fixture('pages-1.pdf'),
    );
    await expect(button(page, label!)).toBeEnabled();
  }
});

test('multi-page drag and long-drag autoscroll preserve virtualization; export cancellation cleans Worker', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.goto('/en/');
  await open(page, 'pages-1000.pdf');
  await button(page, 'Page 1').click();
  await button(page, 'Page 3').click({ modifiers: ['Control'] });
  await expect(
    page.getByText('2 pages selected', { exact: true }),
  ).toBeVisible();
  // Position the outer document before pointer-down; native drag cannot follow an
  // automation-induced outer-page scroll after the drag has already started.
  await button(page, 'Page 5').scrollIntoViewIfNeeded();
  await button(page, 'Page 1').dragTo(button(page, 'Page 5'), {
    targetPosition: { x: 60, y: 10 },
  });
  await expect(
    page.getByText('2 pages selected', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('.document-name')).toContainText('Unsaved changes');
  // Genuine drag events exercise edge scrolling without rendering all 1000 thumbnails.
  const data = await page.evaluateHandle(() => new DataTransfer());
  await button(page, 'Page 3').dispatchEvent('dragstart', {
    dataTransfer: data,
    clientY: 300,
  });
  const sidebar = page.locator('.thumbnail-sidebar');
  const box = await sidebar.boundingBox();
  expect(box).not.toBeNull();
  await sidebar.dispatchEvent('dragover', {
    dataTransfer: data,
    clientY: box!.y + box!.height - 2,
  });
  await expect
    .poll(() => sidebar.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(250);
  expect(await page.locator('.thumbnail').count()).toBeLessThanOrEqual(14);
  expect(await page.locator('.pdf-page').count()).toBeLessThanOrEqual(10);
  await sidebar.dispatchEvent('drop', {
    dataTransfer: data,
    clientY: box!.y + box!.height - 2,
  });
  await expect(page.locator('.insertion-marker')).toHaveCount(0);
  await button(page, 'Save a copy').click();
  await button(page, 'Cancel export').click();
  await expect(page.getByRole('alert')).toHaveText('Operation canceled.');
  await expect.poll(() => page.workers().length).toBe(1); // Viewer only; export worker is gone.
  await button(page, 'Close document').click();
  await button(page, 'Discard changes').click();
  await expect.poll(() => page.workers().length).toBe(0);
});

test('dirty drop cancellation keeps document A; keyboard page range and narrow-screen tools work', async ({
  page,
}) => {
  await page.setViewportSize({ width: 480, height: 900 });
  await page.goto('/en/');
  await open(page);
  await button(page, 'Thumbnails').click();
  await button(page, 'Page 1').focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('Shift+ArrowDown');
  await expect(
    page.getByText('2 pages selected', { exact: true }),
  ).toBeVisible();
  await button(page, 'Rotate right').click();
  const bytes = Array.from(await readFile(fixture('pages-1.pdf')));
  const data = await page.evaluateHandle((values) => {
    const transfer = new DataTransfer();
    transfer.items.add(
      new File([new Uint8Array(values)], 'replacement.pdf', {
        type: 'application/pdf',
      }),
    );
    return transfer;
  }, bytes);
  await page.locator('.viewer').dispatchEvent('drop', { dataTransfer: data });
  await button(page, 'Cancel').click();
  await expect(page.locator('.document-name')).toContainText('mixed.pdf');
  await expect(page.locator('.page-form')).toContainText('of 5');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(480);
  await page.locator('.viewer').dispatchEvent('drop', { dataTransfer: data });
  await button(page, 'Discard changes').click();
  await expect(page.locator('.document-name')).toHaveText('replacement.pdf');
  await expect(button(page, 'Save a copy')).toBeEnabled();
});
