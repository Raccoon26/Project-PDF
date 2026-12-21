import { test, expect, type Page } from '@playwright/test';
import { messages, locales } from '@pdf/i18n';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { viewerPolicy } from '@pdf/viewer';
import { selectLocalFiles } from './file-selection';
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
async function open(page: Page) {
  await page.goto('/en/');
  await page.waitForFunction(
    () => !document.querySelector('astro-island[ssr]'),
  );
  await selectLocalFiles(
    page.locator('input[type=file]'),
    resolve('tests/fixtures/generated/pages-12.pdf'),
  );
  await expect(button(page, 'Save a copy')).toBeEnabled();
  await expect(
    page.locator('.pdf-page[data-page="1"] [data-render-state=ready]'),
  ).toBeVisible();
}
async function add(page: Page, value: string) {
  await button(page, 'Add text').click();
  const sheet = page.locator('.pdf-page[data-page="1"] .text-placement');
  await sheet.click({ position: { x: 80, y: 210 } });
  await page
    .getByRole('textbox', { name: 'Text content', exact: true })
    .fill(value);
  await expect(button(page, 'Apply text')).toBeEnabled({ timeout: 15000 });
  await button(page, 'Apply text').click();
  await expect(
    page.locator('.pdf-page[data-page="1"] .text-object path'),
  ).toHaveAttribute('d', /.+/);
}
test('added multilingual text is editable, searchable before saving and real searchable PDF content after reopen', async ({
  page,
}) => {
  await open(page);
  const value = '日本語 한국어 English e\u0301';
  await add(page, value);
  await expect(page.locator('.document-name')).toContainText('Unsaved changes');
  await button(page, 'Select PDF text').click();
  await button(page, 'Search document').click();
  await page.getByRole('searchbox', { name: 'Find text' }).fill('한국어');
  await expect(
    page.getByRole('status', { name: 'Search results' }),
  ).toContainText('Search complete');
  await expect(
    page.locator('.pdf-page[data-page="1"] .text-match.active'),
  ).toBeVisible();
  const download = page.waitForEvent('download');
  await button(page, 'Save a copy').click();
  const output = await download;
  const path = (await output.path())!,
    bytes = new Uint8Array(await readFile(path));
  const task = getDocument({ data: bytes, verbosity: 0 });
  try {
    const pdf = await task.promise;
    expect(pdf.numPages).toBe(12);
    const content = await (await pdf.getPage(1)).getTextContent();
    const text = content.items
      .flatMap((i) => ('str' in i ? [i.str] : []))
      .join('');
    expect(text).toContain(value);
    expect(text).toContain('Local PDF fixture');
  } finally {
    await task.destroy();
  }
  await expect(button(page, 'Save a copy')).toBeEnabled();
  await expect(page.locator('.document-name')).not.toContainText(
    'Unsaved changes',
  );
  await selectLocalFiles(page.locator('input[type=file]'), {
    name: output.suggestedFilename(),
    mimeType: 'application/pdf',
    buffer: await readFile(path),
  });
  await expect(page.locator('.document-name')).toContainText(
    output.suggestedFilename(),
  );
  await expect(page.locator('.text-object')).toHaveCount(0);
  await expect(
    page.locator('.pdf-page[data-page="1"] [data-text-state=ready]'),
  ).toBeVisible();
  await expect(
    page.locator('.pdf-page[data-page="1"] .text-clip > .textLayer'),
  ).toContainText('한국어');
  await expect(page.locator('.document-name')).not.toContainText(
    'Unsaved changes',
  );
});
test('draft cancellation, unsupported glyph recovery, object history and independent duplicates', async ({
  page,
}) => {
  await open(page);
  await add(page, 'First object');
  await button(page, 'Edit text').click();
  await page
    .getByRole('textbox', { name: 'Text content', exact: true })
    .fill('取消');
  await page
    .getByRole('combobox', { name: 'Font', exact: true })
    .selectOption('liberation-serif');
  await expect(page.getByRole('alert')).toContainText('cannot display');
  await expect(button(page, 'Apply text')).toBeDisabled();
  await expect(button(page, 'Save a copy')).toBeDisabled();
  await button(page, 'Cancel text edit').click();
  await button(page, 'Duplicate text').click();
  await expect(
    page.locator('.pdf-page[data-page="1"] .text-object'),
  ).toHaveCount(2);
  await button(page, 'Undo').click();
  await expect(
    page.locator('.pdf-page[data-page="1"] .text-object'),
  ).toHaveCount(1);
  await button(page, 'Redo').click();
  await expect(
    page.locator('.pdf-page[data-page="1"] .text-object'),
  ).toHaveCount(2);
  await button(page, 'Delete text').click();
  await expect(
    page.locator('.pdf-page[data-page="1"] .text-object'),
  ).toHaveCount(1);
});

test('native selection of committed text, precise preview, keyboard move and style history', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page);
  await add(page, 'Editable Latin');
  const font = page.getByRole('combobox', { name: 'Font', exact: true });
  await font.focus();
  await font.selectOption('liberation-serif');
  await expect(font).toBeFocused();
  await page
    .getByRole('spinbutton', { name: 'Font size (pt)', exact: true })
    .fill('24');
  await button(page, 'Bold').click();
  await button(page, 'Italic / oblique').click();
  await page
    .getByRole('combobox', { name: 'Alignment', exact: true })
    .selectOption('center');
  await expect(button(page, 'Apply text')).toBeEnabled();
  await button(page, 'Apply text').click();
  const object = page.locator('.pdf-page[data-page="1"] .text-object');
  await object.scrollIntoViewIfNeeded();
  await object.focus();
  const before = await object.getAttribute('style');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(object).not.toHaveAttribute('style', before!);
  await page.keyboard.press('Control+z');
  await expect(object).toHaveAttribute('style', before!);
  await page.keyboard.press('Control+y');
  await expect(object).not.toHaveAttribute('style', before!);
  await button(page, 'Select PDF text').click();
  const sheet = page.locator('.pdf-page[data-page="1"]');
  await expect
    .poll(() =>
      sheet.evaluate((element, padding) => {
        const viewport = element.closest('.pdf-viewport')!;
        return Math.abs(
          viewport.clientWidth -
            2 * padding -
            element.getBoundingClientRect().width,
        );
      }, viewerPolicy.viewportPadding),
    )
    .toBeLessThan(1);
  await expect(sheet.locator('[data-text-state=ready]')).toBeVisible();
  const span = page
    .locator('.pdf-page[data-page="1"] .textLayer span')
    .filter({ hasText: 'Editable Latin' });
  await span.scrollIntoViewIfNeeded();
  await expect(span).toHaveCount(1);
  const bounds = await span.boundingBox(),
    path = await object.locator('path').boundingBox();
  expect(Math.abs(bounds!.x - path!.x)).toBeLessThan(8);
  expect(Math.abs(bounds!.width - path!.width)).toBeLessThan(12);
  await page.mouse.move(bounds!.x + 1, bounds!.y + bounds!.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    bounds!.x + bounds!.width - 1,
    bounds!.y + bounds!.height / 2,
    { steps: 12 },
  );
  await page.mouse.up();
  await expect
    .poll(() => page.evaluate(() => getSelection()?.toString()))
    .toBe('Editable Latin');
  await page.keyboard.press('Control+c');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'Editable Latin',
  );
});

test('IME composition stays in draft, cancel/replacement protects original and releases editor Worker/fonts', async ({
  page,
}) => {
  await open(page);
  await button(page, 'Add text').click();
  await page.locator('.pdf-page[data-page="1"] .text-placement').press('Enter');
  const input = page.getByRole('textbox', {
    name: 'Text content',
    exact: true,
  });
  await expect(input).toBeFocused();
  await input.dispatchEvent('compositionstart');
  await input.fill('日本語 한국어');
  await input.dispatchEvent('keydown', {
    key: 'Enter',
    code: 'Enter',
    isComposing: true,
    bubbles: true,
  });
  await input.dispatchEvent('keydown', {
    key: 'Escape',
    code: 'Escape',
    isComposing: true,
    bubbles: true,
  });
  await expect(input).toHaveValue('日本語 한국어');
  await expect(button(page, 'Cancel text edit')).toBeVisible();
  await input.dispatchEvent('compositionend', { data: '日本語 한국어' });
  await expect(button(page, 'Apply text')).toBeEnabled();
  await button(page, 'Apply text').click();
  await button(page, 'Select PDF text').click();
  await expect(page.locator('.textLayer').first()).toContainText('한국어');
  await button(page, 'Close document').click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Cancel', exact: true })
    .click();
  await expect(page.locator('.text-object')).toHaveCount(1);
  await button(page, 'Close document').click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Discard changes', exact: true })
    .click();
  await expect(page.locator('.text-object,.textLayer,canvas')).toHaveCount(0);
  await expect.poll(() => page.workers().length).toBe(0);
  expect(
    await page.evaluate(
      () =>
        [...document.fonts].filter((f) => f.family.startsWith('PDFNekoEditor'))
          .length,
    ),
  ).toBe(0);
});

test('page duplicate, rotation, Crop/Resize and deletion retain independent objects and shared history', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 });
    Object.defineProperty(navigator, 'deviceMemory', { get: () => 2 });
  });
  await open(page);
  await add(page, 'Page-linked text');
  await button(page, 'Select PDF text').click();
  await button(page, 'Page 1').click();
  await button(page, 'Duplicate').click();
  // Conservative devices deliberately do not mount offscreen pages. Navigate as a user would.
  await button(page, 'Page 2').click();
  await expect(
    page.locator('.pdf-page[data-page="2"] .text-object'),
  ).toHaveCount(1);
  await button(page, 'Rotate right').click();
  await button(page, 'Crop').click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByRole('combobox', { name: 'Units', exact: true })
    .selectOption('pt');
  await dialog.getByLabel('Top', { exact: true }).fill('10');
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
  await button(page, 'Resize page').click();
  await dialog
    .getByRole('combobox', { name: 'Page size', exact: true })
    .selectOption('A5');
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
  await button(page, 'Search document').click();
  await page.getByRole('searchbox', { name: 'Find text' }).fill('Page-linked');
  await expect(
    page.getByRole('status', { name: 'Search results' }),
  ).toContainText('1 / 2');
  await button(page, 'Delete').click();
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await button(page, 'Undo').click();
  const download = page.waitForEvent('download');
  await button(page, 'Save a copy').click();
  const output = await download;
  const task = getDocument({
    data: new Uint8Array(await readFile((await output.path())!)),
    verbosity: 0,
  });
  try {
    const pdf = await task.promise;
    expect(pdf.numPages).toBe(13);
    for (const i of [1, 2]) {
      const content = await (await pdf.getPage(i)).getTextContent();
      expect(
        content.items.flatMap((v) => ('str' in v ? [v.str] : [])).join(''),
      ).toContain('Page-linked text');
    }
  } finally {
    await task.destroy();
  }
});

test('committed vector text also appears in explicit image output without clearing PDF edits', async ({
  page,
}) => {
  await open(page);
  await add(page, 'Raster integration');
  await button(page, 'Edit text').click();
  await page.getByLabel('Text color', { exact: true }).fill('#cc2233');
  await expect(button(page, 'Apply text')).toBeEnabled();
  await button(page, 'Apply text').click();
  await button(page, 'PDF to images').click();
  await page.getByLabel('Resolution (DPI)').fill('72');
  const pending = page.waitForEvent('download');
  await button(page, 'Export images').click();
  const output = await pending;
  const bytes = await readFile((await output.path())!);
  const colored = await page.evaluate(
    async (data) => {
      const bitmap = await createImageBitmap(
        new Blob([new Uint8Array(data)], { type: 'image/png' }),
      );
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4)
        if (
          pixels[i]! - pixels[i + 1]! > 40 &&
          pixels[i]! - pixels[i + 2]! > 30
        )
          count++;
      canvas.width = canvas.height = 0;
      return count;
    },
    [...bytes],
  );
  expect(colored).toBeGreaterThan(100);
  await expect(page.locator('.document-name')).toContainText('Unsaved changes');
  await button(page, 'View / Edit').click();
  await expect(
    page.locator('.pdf-page[data-page="1"] .text-object'),
  ).toHaveCount(1);
});

for (const locale of locales)
  test(`text editor ${locale}: narrow keyboard/IME controls, focus and local-only requests`, async ({
    page,
  }, info) => {
    const t = messages[locale].viewer.textEditor,
      requests: string[] = [];
    page.on('request', (r) => {
      if (/^https?:/.test(r.url()))
        requests.push(r.url() + (r.postData() ?? ''));
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/${locale}/`);
    await page.waitForFunction(
      () => !document.querySelector('astro-island[ssr]'),
    );
    await selectLocalFiles(
      page.locator('input[type=file]'),
      resolve('tests/fixtures/generated/pages-12.pdf'),
    );
    await page.getByRole('button', { name: t.add, exact: true }).click();
    const placement = page.locator('.pdf-page[data-page="1"] .text-placement');
    await placement.focus();
    await placement.press('Enter');
    const input = page.getByRole('textbox', { name: t.content, exact: true });
    await expect(input).toBeFocused();
    await input.fill('日本語 한국어 PrivateTextLocalOnly');
    await expect(
      page.getByRole('button', { name: t.apply, exact: true }),
    ).toBeEnabled();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath(`dev07-${locale}-narrow.png`),
      fullPage: true,
    });
    await page.getByRole('button', { name: t.apply, exact: true }).click();
    await page.getByRole('button', { name: t.edit, exact: true }).click();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.screenshot({
      path: info.outputPath(`dev07-${locale}-workspace.png`),
      fullPage: true,
    });
    await input.press('Escape');
    await expect(
      page.getByRole('button', { name: t.cancel, exact: true }),
    ).toHaveCount(0);
    expect(
      requests.every((url) => url.startsWith('http://127.0.0.1:4321/')),
    ).toBe(true);
    expect(requests.join('')).not.toContain('PrivateTextLocalOnly');
    expect(
      await page.evaluate(() =>
        JSON.stringify({ ...localStorage, ...sessionStorage }),
      ),
    ).not.toContain('PrivateTextLocalOnly');
  });

test('pointer move and resize are single shared undo transactions with real reflow', async ({
  page,
}) => {
  const content = 'Move and resize this multiline box';
  await page.addInitScript((text) => {
    const postMessage = Worker.prototype.postMessage;
    let holdResize = true;
    Worker.prototype.postMessage = function (
      this: Worker,
      message: unknown,
      ...args: unknown[]
    ) {
      const box = message as { text?: string; width?: number } | null;
      if (holdResize && box?.text === text && Number(box.width) < 240) {
        holdResize = false;
        document.documentElement.dataset.heldTextLayout = 'true';
        window.addEventListener(
          'test-resume-text-layout',
          () => Reflect.apply(postMessage, this, [message, ...args]),
          { once: true },
        );
        return;
      }
      Reflect.apply(postMessage, this, [message, ...args]);
    };
  }, content);
  await open(page);
  await add(page, content);
  const object = page.locator('.pdf-page[data-page="1"] .text-object');
  await object.scrollIntoViewIfNeeded();
  const before = await object.getAttribute('style'),
    box = await object.boundingBox();
  await page.mouse.move(box!.x + 10, box!.y + 10);
  await page.mouse.down();
  await page.mouse.move(box!.x + 40, box!.y + 20, { steps: 8 });
  await page.mouse.up();
  await expect(object).not.toHaveAttribute('style', before!);
  await button(page, 'Undo').click();
  await expect(object).toHaveAttribute('style', before!);
  await button(page, 'Redo').click();
  const moved = await object.getAttribute('style');
  await object.scrollIntoViewIfNeeded();
  const moving = await object.boundingBox();
  await page.mouse.move(moving!.x + 10, moving!.y + 10);
  await page.mouse.down();
  await page.mouse.move(moving!.x + 50, moving!.y + 15);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(object).toHaveAttribute('style', moved!);
  await object.focus();
  const handle = object.locator('.text-resize');
  await handle.scrollIntoViewIfNeeded();
  const h = await handle.boundingBox();
  await page.mouse.move(h!.x + h!.width / 2, h!.y + h!.height / 2);
  await page.mouse.down();
  await page.mouse.move(h!.x - 60, h!.y + 20, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator('html')).toHaveAttribute(
    'data-held-text-layout',
    'true',
  );
  await expect(button(page, 'Undo')).toBeDisabled();
  await expect(button(page, 'Save a copy')).toBeDisabled();
  await page.keyboard.press('Control+z');
  await page.evaluate(() =>
    window.dispatchEvent(new Event('test-resume-text-layout')),
  );
  await expect(object).not.toHaveAttribute('style', moved!);
  await expect(object.locator('path')).toHaveAttribute('d', /.+/);
  await button(page, 'Undo').click();
  await expect(object).toHaveAttribute('style', moved!);
});
