import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { selectLocalFiles } from './file-selection';

const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
const fileInput = (page: Page) => page.locator('input[type="file"]').first();
const tool = (page: Page) =>
  page.getByRole('complementary', { name: 'Visual signatures' });

test('draws and stores a visual signature only on request, places, edits and reopens local marks', async ({
  page,
}, info) => {
  const source = await PDFDocument.create();
  source.addPage([520, 660]).drawText('Source page 1');
  source.addPage([520, 660]).drawText('Source page 2');
  await page.goto('/en/');
  const local = new URL(page.url()).origin;
  const external: string[] = [];
  await page.context().route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin === local) return route.continue();
    external.push(url.origin);
    return route.abort();
  });
  await expect(fileInput(page)).toBeEnabled();
  await selectLocalFiles(fileInput(page), {
    name: 'unsigned.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await source.save()),
  });
  await button(page, 'Visual signatures').click();
  const panel = tool(page);
  const add = () =>
    panel.getByRole('button', { name: 'Add signature', exact: true }).click();
  const apply = () =>
    panel.getByRole('button', { name: 'Apply signature', exact: true }).click();
  await add();
  await expect(button(page, 'Page decorations')).toBeDisabled();
  const pad = panel.getByRole('img', { name: 'Signature drawing area' });
  await pad.scrollIntoViewIfNeeded();
  const area = (await pad.boundingBox())!;
  await page.mouse.move(area.x + 25, area.y + 23);
  await page.mouse.down();
  await page.mouse.move(area.x + 73, area.y + 48, { steps: 5 });
  await page.mouse.move(area.x + 132, area.y + 25, { steps: 5 });
  await page.mouse.up();
  await panel.getByRole('button', { name: 'Undo stroke', exact: true }).click();
  await panel.getByRole('button', { name: 'Redo stroke', exact: true }).click();
  await panel
    .getByLabel('Date, name, title or other text')
    .fill('Synthetic ink');
  await panel.getByText('Local signature library', { exact: true }).click();
  const library = panel.getByRole('list', { name: 'Local signature library' });
  await expect(library).toHaveCount(0);
  await panel.getByLabel('Name in library').fill('Local sample');
  await panel
    .getByRole('button', { name: 'Save signature to this device' })
    .click();
  await expect(library.getByRole('listitem')).toHaveCount(1);
  const entry = library.getByRole('listitem');
  await entry.getByRole('button', { name: 'Rename', exact: true }).click();
  await entry.getByLabel('Name in library').fill('Renamed local sample');
  await entry.getByRole('button', { name: 'Rename', exact: true }).click();
  await expect(entry).toContainText('Renamed local sample');
  await button(page, 'Next page').click();
  await panel
    .getByRole('button', { name: 'Choose position on the page' })
    .click();
  const second = page.locator('.pdf-page[data-page="2"]');
  await second
    .getByRole('button', { name: 'Choose position on the page' })
    .click();
  await expect(second.locator('.decoration-drag')).toBeVisible();
  const outline = second.locator('.decoration-drag');
  const group = await outline.evaluate((target) =>
    target
      .closest('g[data-decoration-group]')!
      .getAttribute('data-decoration-group'),
  );
  const painted = second.locator(`g[data-decoration-group="${group}"]`);
  // Wait for both the handwritten mark and its separately laid-out caption.
  await expect(painted).toHaveCount(2);
  await outline.scrollIntoViewIfNeeded();
  const stampBounds = (await outline.boundingBox())!;
  const startX = stampBounds.x + stampBounds.width / 2;
  const startY = stampBounds.y + stampBounds.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 22, startY + 12, { steps: 6 });
  const moving = painted.and(second.locator('[transform^="translate"]'));
  await expect(moving).toHaveCount(2);
  await page.mouse.up();
  await expect(moving).toHaveCount(0);
  await second.locator('.decoration-drag').press('ArrowRight');
  await second
    .getByRole('button', { name: 'Resize signature' })
    .press('ArrowRight');
  await panel.getByLabel('Rotation (degrees)', { exact: true }).fill('-15');
  await apply();
  const selector = panel.getByRole('combobox', {
    name: 'Visual signatures',
    exact: true,
  });
  await selector.selectOption('stamp');
  await add();
  await selectLocalFiles(
    panel.getByLabel('Choose a signature image', { exact: true }),
    'tests/fixtures/source/images/alpha.png',
  );
  await expect(
    panel.getByLabel('Image crop (%) · Left', { exact: true }),
  ).toBeVisible();
  await panel.getByLabel('Image crop (%) · Left', { exact: true }).fill('10');
  await apply();
  await selector.selectOption('typed');
  await add();
  await panel
    .getByRole('textbox', { name: 'Type a signature', exact: true })
    .fill('署名 한국어');
  await apply();
  const placed = panel.getByRole('list', { name: 'Signatures in this PDF' });
  await expect(placed.getByRole('listitem')).toHaveCount(3);
  await button(page, 'Undo').click();
  await expect(placed.getByRole('listitem')).toHaveCount(2);
  await button(page, 'Redo').click();
  await expect(placed.getByRole('listitem')).toHaveCount(3);
  const download = page.waitForEvent('download');
  await button(page, 'Save a copy').click();
  const path = info.outputPath('visual-signatures.pdf');
  await (await download).saveAs(path);
  execFileSync('qpdf', ['--check', path]);
  execFileSync('pdftoppm', [
    '-f',
    '2',
    '-l',
    '2',
    '-singlefile',
    '-png',
    path,
    info.outputPath('visual-signatures'),
  ]);
  const parser = getDocument({
    data: new Uint8Array(await readFile(path)),
    verbosity: 0,
  });
  try {
    const pdf = await parser.promise;
    const text = (await (await pdf.getPage(2)).getTextContent()).items
      .flatMap((item) => ('str' in item ? [item.str] : []))
      .join(' ');
    expect(text).toContain('Source page 2');
    expect(text).toContain('署名');
    expect(text).toContain('한국어');
    expect(text).toContain('Synthetic ink');
  } finally {
    await parser.destroy();
  }
  await expect(button(page, 'Save a copy')).toBeEnabled();
  await selectLocalFiles(fileInput(page), path);
  await button(page, 'Visual signatures').click();
  await expect(placed.getByRole('listitem')).toHaveCount(3);
  await placed
    .getByRole('listitem')
    .filter({ hasText: 'Stamp or seal image' })
    .getByRole('button', { name: 'Edit', exact: true })
    .click();
  await panel.getByLabel('Image crop (%) · Left', { exact: true }).fill('18');
  await apply();
  await panel.getByText('Local signature library', { exact: true }).click();
  await library
    .getByRole('button', { name: 'Reuse signature', exact: true })
    .click();
  await apply();
  await expect(placed.getByRole('listitem')).toHaveCount(4);
  await library
    .getByRole('button', { name: 'Delete saved signature', exact: true })
    .click();
  await expect(library).toHaveCount(0);
  await expect(placed.getByRole('listitem')).toHaveCount(4);
  expect(external).toEqual([]);
});

test('opens the real certified PDF, exposes integrity separately and blocks edits', async ({
  page,
}) => {
  await page.goto('/en/');
  await expect(fileInput(page)).toBeEnabled();
  await selectLocalFiles(
    fileInput(page),
    'tests/fixtures/source/signatures/certified.pdf',
  );
  await expect(
    page.locator('.pdf-page [data-render-state="ready"]').first(),
  ).toBeVisible();
  await page.getByText('Digital signature details', { exact: false }).click();
  await expect(
    page.getByText('The signature matches the covered bytes.', {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    page.getByText(
      'Certificate trust, revocation and timestamps were not verified offline.',
    ),
  ).toBeVisible();
  await expect(page.getByText('DocMDP permission level')).toBeVisible();
  await expect(button(page, 'Visual signatures')).toBeDisabled();
  await expect(button(page, 'Save a copy')).toBeDisabled();
});

test('touch strokes and keyboard cancellation work in the compact high-DPI signature panel', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    await page.goto('/en/');
    await expect(fileInput(page)).toBeEnabled();
    await selectLocalFiles(
      fileInput(page),
      'tests/fixtures/generated/pages-1.pdf',
    );
    await button(page, 'Visual signatures').tap();
    const panel = tool(page);
    await panel
      .getByRole('button', { name: 'Add signature', exact: true })
      .press('Enter');
    const pad = panel.getByRole('img', { name: 'Signature drawing area' });
    await pad.scrollIntoViewIfNeeded();
    const bounds = (await pad.boundingBox())!;
    const cdp = await context.newCDPSession(page);
    const x = bounds.x + 25,
      y = bounds.y + 28;
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y }],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + 46, y: y + 8 }],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await expect(
      panel.getByRole('button', { name: 'Undo stroke', exact: true }),
    ).toBeEnabled();
    await panel
      .getByRole('button', { name: 'Apply signature', exact: true })
      .press('Enter');
    const list = panel.getByRole('list', { name: 'Signatures in this PDF' });
    await expect(list.getByRole('listitem')).toHaveCount(1);
    await panel
      .getByRole('combobox', { name: 'Visual signatures', exact: true })
      .selectOption('typed');
    await panel
      .getByRole('button', { name: 'Add signature', exact: true })
      .press('Enter');
    const field = panel.getByRole('textbox', {
      name: 'Type a signature',
      exact: true,
    });
    await field.fill('署名 한국어');
    await field.dispatchEvent('keydown', { key: 'Escape', isComposing: true });
    await expect(field).toBeVisible();
    await field.press('Escape');
    await expect(list.getByRole('listitem')).toHaveCount(1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
  } finally {
    await context.close();
  }
});

test('closing a signed PDF cancels a pending inspection without publishing a result', async ({
  page,
}) => {
  let blocked = false;
  let release = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\/_astro\/worker-[^/]+\.js$/, async (route) => {
    blocked = true;
    await pending;
    await route.continue().catch(() => {});
  });
  try {
    await page.goto('/en/');
    await expect(fileInput(page)).toBeEnabled();
    await selectLocalFiles(
      fileInput(page),
      'tests/fixtures/source/signatures/multiple.pdf',
    );
    await expect(
      page.locator('.pdf-page [data-render-state="ready"]').first(),
    ).toBeVisible();
    await expect.poll(() => blocked).toBe(true);
    await button(page, 'Close document').click();
    await expect(page.locator('.pdf-page')).toHaveCount(0);
    release();
    await expect(
      page.getByText('Digital signature details', { exact: false }),
    ).toHaveCount(0);
  } finally {
    release();
  }
});
