import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { selectLocalFiles } from './file-selection';

const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });

test('creates text and region links, navigates locally, and saves standard navigation without network traffic', async ({
  page,
}, info) => {
  const pdf = await PDFDocument.create();
  pdf
    .addPage([340, 390])
    .drawText('Select this link', { x: 40, y: 320, size: 18 });
  pdf
    .addPage([340, 390])
    .drawText('Destination page', { x: 40, y: 320, size: 18 });
  const external: string[] = [];
  await page.goto('/en/');
  const origin = new URL(page.url()).origin;
  await page.context().route('**/*', (route) => {
    if (new URL(route.request().url()).origin === origin)
      return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  await selectLocalFiles(page.locator('input[type=file]'), {
    name: 'navigation.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await pdf.save()),
  });
  await expect(button(page, 'Document navigation')).toBeEnabled();
  const paper = page.locator('.pdf-page[data-page="1"]');
  await expect(paper.locator('.text-clip')).toHaveAttribute(
    'data-text-state',
    'ready',
  );
  await button(page, 'Document navigation').click();
  const panel = page.getByRole('complementary', {
    name: 'Document navigation',
  });
  await page.evaluate(() => {
    const span = [
      ...document.querySelectorAll('.pdf-page[data-page="1"] .textLayer span'),
    ].find((node) => node.textContent === 'Select this link');
    const selection = window.getSelection()!;
    const range = document.createRange();
    range.selectNodeContents(span!);
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await panel.getByRole('button', { name: 'Link selected text' }).click();
  await panel
    .getByLabel('Web address')
    .fill('https://example.test/explicit-only');
  await panel.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(
    panel.getByText('https://example.test/explicit-only'),
  ).toBeVisible();
  expect(external).toEqual([]);
  await panel
    .getByRole('button', { name: 'Draw link area', exact: true })
    .click();
  const drawSurface = paper.locator('.pdf-links[data-drawing="true"]');
  await expect(drawSurface).toBeVisible();
  const crop = (await drawSurface.boundingBox())!;
  const viewport = (await page.locator('.pdf-viewport').boundingBox())!;
  const startX = Math.max(crop.x, viewport.x) + 55;
  const startY = Math.max(crop.y, viewport.y) + 110;
  expect(
    await drawSurface.evaluate(
      (element, point) =>
        document.elementFromPoint(point.x, point.y) === element,
      { x: startX, y: startY },
    ),
  ).toBe(true);
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 75, startY + 25, { steps: 4 });
  await page.mouse.up();
  await expect(panel.locator('.navigation-form')).toBeVisible();
  await panel.getByLabel('Destination type').selectOption('page');
  await panel.getByLabel('Physical page').fill('2');
  await panel.getByRole('button', { name: 'Apply', exact: true }).click();
  await button(page, 'Undo').click();
  await expect(panel.getByText('Physical page 2 · Fit page')).toHaveCount(0);
  await button(page, 'Redo').click();
  await expect(panel.getByText('Physical page 2 · Fit page')).toBeVisible();
  await panel.getByRole('button', { name: 'Close navigation panel' }).click();
  await paper.getByRole('button', { name: 'Follow destination' }).click();
  await expect(page.getByLabel('Page', { exact: true })).toHaveValue('2');

  await button(page, 'Document navigation').click();
  await panel
    .getByRole('button', { name: 'Named destinations', exact: true })
    .click();
  await panel.getByRole('button', { name: 'Add', exact: true }).click();
  await panel.getByLabel('Destination name').fill('목차 見出し');
  await panel.getByRole('button', { name: 'Apply', exact: true }).click();
  await panel.getByRole('button', { name: 'Bookmarks', exact: true }).click();
  await panel.getByRole('button', { name: 'Add', exact: true }).click();
  await panel.getByLabel('Bookmark title').fill('Chapter 日本語 한국어');
  await panel.getByLabel('Destination type').selectOption('named');
  await panel.getByRole('button', { name: 'Apply', exact: true }).click();
  await panel.getByRole('button', { name: 'Page labels', exact: true }).click();
  await panel.getByRole('button', { name: 'Add', exact: true }).click();
  await panel.getByRole('textbox', { name: 'Prefix', exact: true }).fill('部-');
  await panel.getByLabel('Number format').selectOption('r');
  await expect(panel.locator('output')).toHaveText('Preview · 部-i');
  await panel.getByRole('button', { name: 'Apply', exact: true }).click();
  await panel.getByRole('button', { name: 'Close navigation panel' }).click();
  const pending = page.waitForEvent('download');
  await button(page, 'Save a copy').click();
  const output = info.outputPath('navigation-roundtrip.pdf');
  await (await pending).saveAs(output);
  execFileSync('qpdf', ['--check', output]);
  expect(execFileSync('pdfinfo', [output], { encoding: 'utf8' })).toMatch(
    /Pages:\s+2/,
  );
  const task = getDocument({
    data: new Uint8Array(await readFile(output)),
    verbosity: 0,
  });
  try {
    const reopened = await task.promise;
    expect(await reopened.getPageLabels()).toEqual(['1', '部-i']);
    expect((await reopened.getOutline())?.[0]).toMatchObject({
      title: 'Chapter 日本語 한국어',
      dest: '목차 見出し',
    });
    const target = await reopened.getDestination('목차 見出し');
    expect(await reopened.getPageIndex(target![0])).toBe(1);
    expect(await (await reopened.getPage(1)).getAnnotations()).toMatchObject([
      { subtype: 'Link', url: 'https://example.test/explicit-only' },
      { subtype: 'Link', dest: expect.any(Array) },
    ]);
  } finally {
    await task.destroy();
  }
  expect(external).toEqual([]);
  await page.context().route('https://example.test/explicit-only', (route) =>
    route.fulfill({
      contentType: 'text/plain',
      body: 'Synthetic explicit destination',
    }),
  );
  await button(page, 'First page').click();
  const newPage = page.context().waitForEvent('page');
  await paper
    .getByRole('button', { name: 'https://example.test/explicit-only' })
    .click();
  const popup = await newPage;
  await expect(popup.locator('body')).toHaveText(
    'Synthetic explicit destination',
  );
  expect(
    await popup.evaluate(() => ({
      opener: window.opener === null,
      referrer: document.referrer,
    })),
  ).toEqual({ opener: true, referrer: '' });
  await popup.close();
});

test('touch placement on a narrow high-DPI page and localized keyboard controls', async ({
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
    pdf.addPage([340, 390]);
    await page.goto('/ko/');
    await selectLocalFiles(page.locator('input[type=file]'), {
      name: 'scan-style.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await pdf.save()),
    });
    const toggle = button(page, '문서 탐색');
    await expect(toggle).toBeEnabled();
    await toggle.focus();
    await expect(toggle).toBeFocused();
    await page.keyboard.press('Enter');
    const panel = page.getByRole('complementary', { name: '문서 탐색' });
    await panel.getByRole('button', { name: '링크 영역 그리기' }).tap();
    const surface = page.locator(
      '.pdf-page[data-page="1"] .pdf-links[data-drawing="true"]',
    );
    await expect(surface).toBeVisible();
    const rect = (await surface.boundingBox())!;
    const viewport = (await page.locator('.pdf-viewport').boundingBox())!;
    const x = Math.max(rect.x, viewport.x) + 35;
    const y = Math.max(rect.y, viewport.y) + 35;
    const session = await context.newCDPSession(page);
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y }],
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + 45, y: y + 25 }],
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    const address = panel.getByRole('textbox', { name: '웹 주소' });
    await expect(address).toBeVisible();
    await address.fill('https://example.test/touch');
    await address.press('Escape');
    await expect(address).toHaveCount(0);
    await expect(surface).toHaveCount(0);
    await expect(panel.getByText('https://example.test/touch')).toHaveCount(0);
  } finally {
    await context.close();
  }
});
