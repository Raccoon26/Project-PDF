import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { selectLocalFiles } from './file-selection';
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
async function open(page: Page, name = 'pages-12.pdf') {
  await page.goto('/en/');
  await expect(page.locator('input[type=file]')).toBeEnabled();
  await selectLocalFiles(
    page.locator('input[type=file]'),
    resolve('tests/fixtures/generated', name),
  );
  await expect(button(page, 'Save a copy')).toBeEnabled();
  await expect(
    page.locator('.pdf-page [data-render-state=ready]').first(),
  ).toBeVisible();
}
async function save(page: Page) {
  const pending = page.waitForEvent('download');
  await button(page, 'Save a copy').click();
  const download = await pending;
  const path = (await download.path())!;
  await expect(button(page, 'Save a copy')).toBeEnabled();
  return { path, bytes: new Uint8Array(await readFile(path)) };
}
const dialog = (page: Page) => page.getByRole('dialog');
test('numeric multi-page crop, validation, Undo/Redo, exact output boxes and reopen', async ({
  page,
}) => {
  await open(page);
  await button(page, 'Page 2').click();
  await button(page, 'Page 5').click({ modifiers: ['Shift'] });
  await button(page, 'Crop').click();
  await dialog(page)
    .getByRole('combobox', { name: 'Units', exact: true })
    .selectOption('pt');
  const topRight = dialog(page).getByRole('button', {
    name: 'Crop: Top Right',
    exact: true,
  });
  const bottomLeft = dialog(page).getByRole('button', {
    name: 'Crop: Bottom Left',
    exact: true,
  });
  const bottomRight = dialog(page).getByRole('button', {
    name: 'Crop: Bottom Right',
    exact: true,
  });
  const rightMargin = dialog(page).getByLabel('Right', { exact: true });
  const bottomMargin = dialog(page).getByLabel('Bottom', { exact: true });
  await topRight.press('ArrowLeft');
  await bottomLeft.press('ArrowUp');
  await expect(rightMargin).toHaveValue('1');
  await expect(bottomMargin).toHaveValue('1');
  await bottomRight.press('ArrowLeft');
  await bottomRight.press('ArrowUp');
  await expect(rightMargin).toHaveValue('2');
  await expect(bottomMargin).toHaveValue('2');
  await rightMargin.fill('8');
  await bottomMargin.fill('9');
  await dialog(page)
    .getByRole('button', { name: 'Reset adjustment', exact: true })
    .click();
  await expect(rightMargin).toHaveValue('0');
  await expect(bottomMargin).toHaveValue('0');
  await dialog(page).getByLabel('Top', { exact: true }).fill('10000');
  await expect(
    dialog(page).getByRole('button', { name: 'Apply', exact: true }),
  ).toBeDisabled();
  await dialog(page).getByLabel('Top', { exact: true }).fill('10');
  await dialog(page).getByLabel('Left', { exact: true }).fill('20');
  await dialog(page)
    .getByRole('button', { name: 'Apply', exact: true })
    .click();
  await expect(button(page, 'Crop')).toBeFocused();
  await expect(page.locator('.document-name')).toContainText('Unsaved changes');
  await button(page, 'Undo').click();
  await expect(page.locator('.document-name')).not.toContainText(
    'Unsaved changes',
  );
  await button(page, 'Redo').click();
  const { path, bytes } = await save(page),
    pdf = await PDFDocument.load(bytes);
  for (let i = 0; i < 12; i++)
    expect(pdf.getPage(i).getCropBox()).toEqual(
      i >= 1 && i <= 4
        ? { x: 20, y: 0, width: 575, height: 832 }
        : { x: 0, y: 0, width: 595, height: 842 },
    );
  await selectLocalFiles(page.locator('input[type=file]'), path);
  await expect(button(page, 'Save a copy')).toBeEnabled();
  await expect(
    page.locator('.pdf-page [data-render-state=ready]').first(),
  ).toBeVisible();
});
test('visual crop handles and keyboard alternatives agree with saved rotated physical margins', async ({
  page,
}) => {
  await open(page, 'geometry.pdf');
  await button(page, 'Page 2').click();
  await button(page, 'Crop').click();
  await dialog(page)
    .getByRole('combobox', { name: 'Units', exact: true })
    .selectOption('pt');
  const handle = dialog(page).getByRole('button', {
    name: 'Crop: Top Left',
    exact: true,
  });
  await handle.focus();
  await handle.press('ArrowRight');
  await handle.press('ArrowDown');
  await expect(dialog(page).getByLabel('Left', { exact: true })).toHaveValue(
    '1',
  );
  await expect(dialog(page).getByLabel('Top', { exact: true })).toHaveValue(
    '1',
  );
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + 12, box.y + 12);
  await page.mouse.down();
  await page.mouse.move(box.x + 22, box.y + 22, { steps: 4 });
  await page.mouse.up();
  const left = Number(
      await dialog(page).getByLabel('Left', { exact: true }).inputValue(),
    ),
    top = Number(
      await dialog(page).getByLabel('Top', { exact: true }).inputValue(),
    );
  expect(left).toBeGreaterThan(1);
  expect(top).toBeGreaterThan(1);
  await dialog(page)
    .getByRole('button', { name: 'Apply', exact: true })
    .click();
  const { bytes } = await save(page),
    pdf = await PDFDocument.load(bytes),
    actual = pdf.getPage(1).getCropBox();
  expect(actual.x).toBeCloseTo(-10 + top / 1.5, 6);
  expect(actual.y).toBeCloseTo(50 + left / 1.5, 6);
  expect(actual.width).toBeCloseTo(280 - top / 1.5, 6);
  expect(actual.height).toBeCloseTo(380 - left / 1.5, 6);
});
test('Resize presets, units and orientation affect all mixed pages; canvas-only preserves text scale', async ({
  page,
}) => {
  await open(page, 'mixed.pdf');
  await button(page, 'Resize page').click();
  await dialog(page)
    .getByRole('combobox', { name: 'Page size', exact: true })
    .selectOption('A4');
  await dialog(page)
    .getByRole('combobox', { name: 'Orientation', exact: true })
    .selectOption('landscape');
  await expect(dialog(page).getByLabel('Width', { exact: true })).toHaveValue(
    '297',
  );
  await dialog(page)
    .getByRole('combobox', { name: 'Units', exact: true })
    .selectOption('in');
  expect(
    Number(
      await dialog(page).getByLabel('Width', { exact: true }).inputValue(),
    ),
  ).toBeCloseTo(297 / 25.4, 9);
  await dialog(page)
    .getByRole('combobox', { name: 'Units', exact: true })
    .selectOption('mm');
  await expect(dialog(page).getByLabel('Width', { exact: true })).toHaveValue(
    '297',
  );
  await dialog(page).getByLabel('Apply to all pages', { exact: true }).check();
  await dialog(page)
    .getByRole('button', { name: 'Apply', exact: true })
    .click();
  const a = await save(page),
    pdf = await PDFDocument.load(a.bytes);
  for (const p of pdf.getPages()) {
    expect(p.getWidth()).toBeCloseTo((297 * 72) / 25.4, 8);
    expect(p.getHeight()).toBeCloseTo((210 * 72) / 25.4, 8);
    expect(p.getRotation().angle).toBe(0);
  }
  await button(page, 'Resize page').click();
  await dialog(page)
    .getByRole('combobox', { name: 'Units', exact: true })
    .selectOption('pt');
  await dialog(page).getByLabel('Width', { exact: true }).fill('1200');
  await dialog(page).getByLabel('Height', { exact: true }).fill('1000');
  await dialog(page)
    .getByRole('combobox', { name: 'Resize mode', exact: true })
    .selectOption('canvas');
  await dialog(page)
    .getByRole('button', { name: 'Apply', exact: true })
    .click();
  const b = await save(page);
  const tasks = [a.bytes, b.bytes].map((data) =>
    getDocument({ data: data.slice(), verbosity: 0 }),
  );
  try {
    const texts = await Promise.all(
      tasks.map(async (task) =>
        (
          await (await (await task.promise).getPage(1)).getTextContent()
        ).items.filter((v) => 'str' in v),
      ),
    );
    expect(texts[0]![0]!.height).toBeCloseTo(texts[1]![0]!.height, 8);
  } finally {
    await Promise.all(tasks.map((t) => t.destroy()));
  }
});
test('blank before/after/start/end, count limits, history, extraction, save and original protection', async ({
  page,
}) => {
  await open(page, 'pages-1.pdf');
  for (const position of ['before', 'after', 'start', 'end']) {
    await button(page, 'Insert blank page').click();
    await dialog(page)
      .getByRole('combobox', { name: 'Insert position', exact: true })
      .selectOption(position);
    await dialog(page)
      .getByRole('combobox', { name: 'Page size', exact: true })
      .selectOption('Letter');
    await dialog(page)
      .getByLabel('Number of pages', { exact: true })
      .fill('101');
    await expect(
      dialog(page).getByRole('button', { name: 'Apply', exact: true }),
    ).toBeDisabled();
    await dialog(page).getByLabel('Number of pages', { exact: true }).fill('1');
    await dialog(page)
      .getByRole('button', { name: 'Apply', exact: true })
      .click();
    await expect(page.locator('.page-form')).toContainText('of 2');
    await button(page, 'Undo').click();
    await expect(page.locator('.page-form')).toContainText('of 1');
  }
  await button(page, 'Redo').click();
  const result = await save(page),
    pdf = await PDFDocument.load(result.bytes);
  expect(pdf.getPageCount()).toBe(2);
  expect(pdf.getPage(1).getWidth()).toBe(612);
  expect(pdf.getPage(1).node.Contents()).toBeUndefined();
  const pending = page.waitForEvent('download');
  await button(page, 'Extract selected').click();
  const extracted = await pending;
  expect(
    (
      await PDFDocument.load(await readFile((await extracted.path())!))
    ).getPageCount(),
  ).toBe(1);
});
for (const fixture of [
  'pages-1.pdf',
  'geometry-0.pdf',
  'geometry-90.pdf',
  'geometry-180.pdf',
  'geometry-270.pdf',
]) {
  test(`edited preview matches saved output: ${fixture}`, async ({ page }) => {
    await open(page, fixture);
    await button(page, 'Crop').click();
    await dialog(page)
      .getByRole('combobox', { name: 'Units', exact: true })
      .selectOption('pt');
    await dialog(page).getByLabel('Top', { exact: true }).fill('40');
    await dialog(page).getByLabel('Left', { exact: true }).fill('50');
    await dialog(page)
      .getByRole('button', { name: 'Apply', exact: true })
      .click();
    await button(page, 'Resize page').click();
    await dialog(page)
      .getByRole('combobox', { name: 'Page size', exact: true })
      .selectOption('Letter');
    await dialog(page)
      .getByRole('button', { name: 'Apply', exact: true })
      .click();
    const pixels = async () => {
      await expect(
        page.locator('.pdf-page [data-render-state=ready]').first(),
      ).toBeVisible();
      return page
        .locator('.pdf-page canvas')
        .first()
        .evaluate((canvas: HTMLCanvasElement) => {
          const pixels = canvas
            .getContext('2d')!
            .getImageData(0, 0, canvas.width, canvas.height).data;
          // Sample RGB on a 4px grid; avoid serializing millions of numbers over the test transport.
          const data: number[] = [];
          for (let y = 0; y < canvas.height; y += 4)
            for (let x = 0; x < canvas.width; x += 4) {
              const i = (y * canvas.width + x) * 4;
              data.push(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!);
            }
          return { width: canvas.width, height: canvas.height, data };
        });
    };
    const before = await pixels(),
      result = await save(page);
    await selectLocalFiles(page.locator('input[type=file]'), result.path);
    await expect(button(page, 'Save a copy')).toBeEnabled();
    const after = await pixels();
    expect([after.width, after.height]).toEqual([before.width, before.height]);
    const differences = before.data.filter(
      (v, i) => Math.abs(v - after.data[i]!) > 20,
    ).length;
    expect(differences / before.data.length).toBeLessThan(0.01);
  });
}
test('geometry dialogs remain usable at narrow width in JA/KO, cancel restores focus and leaves clean state', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [locale, crop, cancel] of [
    ['ja', 'トリミング', 'キャンセル'],
    ['ko', '자르기', '취소'],
  ] as const) {
    await page.goto(`/${locale}/`);
    await selectLocalFiles(
      page.locator('input[type=file]'),
      resolve('tests/fixtures/generated/pages-1.pdf'),
    );
    await expect(button(page, crop)).toBeEnabled();
    await button(page, crop).click();
    await expect(dialog(page)).toBeVisible();
    expect(
      await dialog(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
    await dialog(page)
      .getByRole('button', { name: cancel, exact: true })
      .click();
    await expect(button(page, crop)).toBeFocused();
  }
});

test('cancel geometry export terminates Worker, retains dirty plan and releases resources on close', async ({
  page,
}) => {
  await open(page, 'pages-1000.pdf');
  await button(page, 'Select all').click();
  await button(page, 'Resize page').click();
  await dialog(page)
    .getByRole('combobox', { name: 'Page size', exact: true })
    .selectOption('A4');
  await dialog(page)
    .getByRole('button', { name: 'Apply', exact: true })
    .click();
  let downloads = 0;
  page.on('download', () => downloads++);
  await button(page, 'Save a copy').click();
  await button(page, 'Cancel export').click();
  await expect(page.getByRole('alert')).toHaveText('Operation canceled.');
  await expect(page.locator('.document-name')).toContainText('Unsaved changes');
  await expect.poll(() => page.workers().length).toBe(1);
  expect(downloads).toBe(0);
  await button(page, 'Close document').click();
  await button(page, 'Discard changes').click();
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect.poll(() => page.workers().length).toBe(0);
});
