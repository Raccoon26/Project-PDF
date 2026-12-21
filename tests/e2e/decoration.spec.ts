import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { selectLocalFiles } from './file-selection';

const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
const pdfInput = (page: Page) => page.locator('input[type="file"]').first();
const paper = (page: Page, i = 1) =>
  page.locator(`.pdf-page[data-page="${i}"]`);
async function sourcePreview(page: Page) {
  return page.evaluate(() => {
    const surface = document.querySelector<HTMLCanvasElement>(
      '.pdf-page[data-page="1"] .canvas-surface[data-render-state="ready"] canvas',
    );
    if (!surface?.width || !surface.height) return false;
    const copy = document.createElement('canvas');
    copy.width = 170;
    copy.height = 200;
    const context = copy.getContext('2d')!;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, 170, 200);
    context.drawImage(surface, 0, 0, 170, 200);
    const { data } = context.getImageData(0, 0, copy.width, copy.height);
    let originalInk = 0;
    let remainingInk = 0;
    for (let y = 0; y < copy.height; y++) {
      for (let x = 0; x < copy.width; x++) {
        const pixel = (y * copy.width + x) * 4;
        if (
          data[pixel]! >= 250 &&
          data[pixel + 1]! >= 250 &&
          data[pixel + 2]! >= 250
        )
          continue;
        if (y < 29) originalInk++;
        else remainingInk++;
      }
    }
    return originalInk > 20 && remainingInk === 0;
  });
}

test('applies text, dropped image, page numbers and running fields, then safely re-edits the saved PDF', async ({
  page,
}, info) => {
  const fixture = await PDFDocument.create();
  fixture
    .addPage([340, 400])
    .drawText('Original first page', { x: 30, y: 365 });
  fixture
    .addPage([360, 430])
    .drawText('Original second page', { x: 30, y: 395 });
  const input = Buffer.from(await fixture.save());
  await page.goto('/en/');
  const origin = new URL(page.url()).origin;
  const external: string[] = [];
  await page.context().route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    external.push(url.origin);
    return route.abort();
  });
  await expect(pdfInput(page)).toBeEnabled();
  await selectLocalFiles(pdfInput(page), {
    name: 'decorations.pdf',
    mimeType: 'application/pdf',
    buffer: input,
  });
  await expect(button(page, 'Page decorations')).toBeEnabled();
  await button(page, 'Page decorations').click();
  const panel = page.getByRole('complementary', { name: 'Page decorations' });
  await expect.poll(() => sourcePreview(page)).toBe(true);
  const tool = panel.getByRole('combobox', {
    name: 'Page decorations',
    exact: true,
  });
  const add = () =>
    panel.getByRole('button', { name: 'Add decoration', exact: true }).click();
  const apply = () =>
    panel
      .getByRole('button', { name: 'Apply decoration', exact: true })
      .click();
  await add();
  await panel
    .getByRole('textbox', { name: 'Watermark text', exact: true })
    .fill('検証 한국어');
  await panel.getByLabel('Opacity (%)', { exact: true }).fill('38');
  await expect(
    paper(page).locator('[data-decoration-group] path').first(),
  ).toBeVisible();
  await apply();

  await tool.selectOption('number');
  await add();
  await panel
    .getByLabel('Number format', { exact: true })
    .fill('頁 {page} / {count}');
  await panel.getByLabel('Apply to', { exact: true }).selectOption('custom');
  await panel.getByLabel('Physical page ranges', { exact: true }).fill('2');
  await expect(panel.locator('output')).toHaveText('Target pages · 1');
  await apply();

  await tool.selectOption('running');
  await add();
  await panel.getByLabel('Header left', { exact: true }).fill('{title}');
  await panel
    .getByLabel('Document title to print', { exact: true })
    .fill('文書 한국어');
  await panel
    .getByLabel('Footer right', { exact: true })
    .fill('{physical} / {total}');
  await panel.getByLabel('Add separator rules', { exact: true }).check();
  await apply();

  await tool.selectOption('image');
  await add();
  const bytes = await readFile('tests/fixtures/source/images/alpha.png');
  await panel.locator('.decoration-image-drop').evaluate(
    (element, source) => {
      const data = new DataTransfer();
      data.items.add(
        new File([Uint8Array.from(source)], 'alpha.png', { type: 'image/png' }),
      );
      element.dispatchEvent(
        new DragEvent('drop', {
          bubbles: true,
          cancelable: true,
          dataTransfer: data,
        }),
      );
    },
    [...bytes],
  );
  await expect(
    paper(page).locator('[data-decoration-group] image').first(),
  ).toBeAttached();
  await panel.getByLabel('Content layer').selectOption('background');
  await panel.getByLabel('Repeat across the page').check();
  await apply();
  const listing = panel.getByRole('list', { name: 'Saved decoration groups' });
  await expect(listing.getByRole('listitem')).toHaveCount(4);
  await button(page, 'Undo').click();
  await expect(listing.getByRole('listitem')).toHaveCount(3);
  await button(page, 'Redo').click();
  await expect(listing.getByRole('listitem')).toHaveCount(4);

  const pending = page.waitForEvent('download');
  await button(page, 'Save a copy').click();
  const file = info.outputPath('decorated.pdf');
  await (await pending).saveAs(file);
  await expect(button(page, 'Save a copy')).toBeEnabled();
  execFileSync('qpdf', ['--check', file]);
  execFileSync('pdftoppm', [
    '-f',
    '2',
    '-l',
    '2',
    '-r',
    '96',
    '-png',
    '-singlefile',
    file,
    info.outputPath('decorated'),
  ]);
  const task = getDocument({
    data: new Uint8Array(await readFile(file)),
    verbosity: 0,
  });
  try {
    const saved = await task.promise;
    const parts = await Promise.all(
      [1, 2].map(async (n) => {
        const result = await (await saved.getPage(n)).getTextContent();
        return result.items
          .flatMap((entry) => ('str' in entry ? [entry.str] : []))
          .join(' ');
      }),
    );
    expect(parts[0]).toContain('Original first page');
    expect(parts[0]).toContain('한국어');
    expect(parts[0]).not.toContain('頁');
    expect(parts[1]).toContain('Original second page');
    expect(parts[1]).toContain('頁');
  } finally {
    await task.destroy();
  }
  expect(external).toEqual([]);

  await selectLocalFiles(pdfInput(page), file);
  await expect(button(page, 'Page decorations')).toBeEnabled();
  await button(page, 'Page decorations').click();
  await expect(listing.getByRole('listitem')).toHaveCount(4);
  await panel.getByRole('checkbox', { name: 'Preview decorations' }).uncheck();
  await expect(paper(page).locator('[data-decoration-group]')).toHaveCount(0);
  await expect.poll(() => sourcePreview(page)).toBe(true);
  await panel.getByRole('checkbox', { name: 'Preview decorations' }).check();
  const watermark = listing
    .getByRole('listitem')
    .filter({ hasText: 'Text watermark' });
  await watermark.getByRole('button', { name: 'Edit', exact: true }).click();
  await panel
    .getByRole('textbox', { name: 'Watermark text' })
    .fill('Edited after reopen');
  await apply();
  await expect(watermark).toContainText('Edited after reopen');
  await watermark.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(listing.getByRole('listitem')).toHaveCount(3);
  const navigation = button(page, 'Document navigation');
  await navigation.click();
  await expect(navigation).toHaveAttribute('aria-expanded', 'true');
  await expect(panel).toHaveCount(0);
  await button(page, 'Page decorations').click();
  await expect(listing.getByRole('listitem')).toHaveCount(3);
  await expect(navigation).toHaveAttribute('aria-expanded', 'false');
});

test('keeps keyboard and touch decoration controls usable in a compact high-DPI workspace', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    const pdf = await PDFDocument.create();
    pdf.addPage([300, 400]);
    await page.goto('/en/');
    await expect(pdfInput(page)).toBeEnabled();
    await selectLocalFiles(pdfInput(page), {
      name: 'touch.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await pdf.save()),
    });
    await button(page, 'Page decorations').tap();
    const panel = page.getByRole('complementary', { name: 'Page decorations' });
    const add = panel.getByRole('button', { name: 'Add decoration' });
    await add.press('Enter');
    const input = panel.getByRole('textbox', { name: 'Watermark text' });
    await input.fill('検証 한국어');
    await input.evaluate((target) => {
      target.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Escape',
          bubbles: true,
          isComposing: true,
        }),
      );
    });
    await expect(input).toBeVisible();
    await input.press('Escape');
    await expect(add).toBeVisible();
    await add.tap();
    await input.fill('Touch');
    const drag = paper(page).locator('.decoration-drag');
    await drag.scrollIntoViewIfNeeded();
    const bounds = (await drag.boundingBox())!;
    const vp = (await page.locator('.pdf-viewport').boundingBox())!;
    const x = bounds.x + bounds.width / 2;
    const y = Math.max(bounds.y + bounds.height / 2, vp.y + 4);
    expect(
      await page.evaluate(
        ({ x, y }) => document.elementFromPoint(x, y)?.getAttribute('class'),
        { x, y },
      ),
      JSON.stringify({ bounds, vp, x, y }),
    ).toBe('decoration-drag');
    const session = await context.newCDPSession(page);
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y }],
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + 28, y }],
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await expect(panel.getByLabel('Horizontal offset')).not.toHaveValue('0');
    await panel
      .getByRole('button', { name: 'Apply decoration', exact: true })
      .press('Enter');
    await expect(panel.getByRole('listitem')).toHaveCount(1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
  } finally {
    await context.close();
  }
});

test('saves local JPEG and transparent WebP watermarks with the original JPEG encoding', async ({
  page,
}, info) => {
  const source = await PDFDocument.create();
  source.addPage();
  await page.goto('/en/');
  await expect(pdfInput(page)).toBeEnabled();
  await selectLocalFiles(pdfInput(page), {
    name: 'images.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await source.save()),
  });
  await button(page, 'Page decorations').click();
  const panel = page.getByRole('complementary', { name: 'Page decorations' });
  for (const image of ['orientation-8.jpg', 'alpha.webp']) {
    await panel
      .getByRole('combobox', { name: 'Page decorations', exact: true })
      .selectOption('image');
    await panel
      .getByRole('button', { name: 'Add decoration', exact: true })
      .click();
    await selectLocalFiles(
      panel.getByLabel('Choose a watermark image'),
      `tests/fixtures/source/images/${image}`,
    );
    await expect(
      panel.getByText('Preparing image', { exact: false }),
    ).toHaveCount(0);
    await expect(paper(page).locator('.decoration-drag').last()).toBeVisible();
    await panel
      .getByRole('button', { name: 'Apply decoration', exact: true })
      .click();
  }
  await expect(panel.getByRole('listitem')).toHaveCount(2);
  const pending = page.waitForEvent('download');
  await button(page, 'Save a copy').click();
  const file = info.outputPath('image-watermarks.pdf');
  await (await pending).saveAs(file);
  execFileSync('qpdf', ['--check', file]);
  const pdf = await PDFDocument.load(await readFile(file));
  const key = PDFName.of;
  const images = pdf.context
    .enumerateIndirectObjects()
    .flatMap(([, value]) =>
      value instanceof PDFRawStream &&
      value.dict.get(key('Subtype')) === key('Image')
        ? [value]
        : [],
    );
  expect(images).toHaveLength(3);
  expect(
    images.filter(({ dict }) => dict.get(key('Filter')) === key('DCTDecode')),
  ).toHaveLength(1);
  expect(images.filter(({ dict }) => dict.has(key('SMask')))).toHaveLength(1);
});
