import { execFileSync } from 'node:child_process';
import { writeFile, readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { ocrImage, scannedOcrPdf } from '../fixtures/ocr-fixture';
import {
  multilingualOcrImage,
  multilingualSamples,
} from '../fixtures/multilingual-ocr-fixture';
import { PDFDocument } from 'pdf-lib';
import { selectLocalFiles } from './file-selection';
const tool = (page: Page, id: string) =>
  page.locator(`[data-control="ocr.${id}"]`);
const input = (page: Page) =>
  page.locator('input[accept=".pdf,application/pdf"]');
const fold = (text: string) => text.replace(/\s/gu, '');
async function open(page: Page, file: string | Buffer) {
  await selectLocalFiles(
    input(page),
    typeof file === 'string'
      ? file
      : { name: 'scan.pdf', mimeType: 'application/pdf', buffer: file },
  );
  await expect(
    page.locator(
      '.pdf-page[data-page="1"] .canvas-surface[data-render-state=ready]',
    ),
  ).toBeVisible();
}
async function save(page: Page, path: string) {
  const button = tool(page, 'save-searchable');
  await expect(button).toBeEnabled();
  const download = page.waitForEvent('download', { timeout: 100_000 });
  await button.click();
  await (await download).saveAs(path);
  execFileSync('qpdf', ['--check', path]);
}
const extracted = (file: string) =>
  execFileSync('pdftotext', ['-enc', 'UTF-8', file, '-'], { encoding: 'utf8' });

for (const locale of [
  {
    id: 'ja',
    skip: '既存テキストのあるページを省略',
    save: '検索可能なPDFを保存',
  },
  {
    id: 'ko',
    skip: '기존 텍스트가 있는 페이지 건너뛰기',
    save: '검색 가능한 PDF로 저장',
  },
]) {
  test(`exports a mixed-page selection with localized keyboard controls (${locale.id})`, async ({
    page,
  }, info) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/${locale.id}/`);
    const doc = await PDFDocument.load(
      await scannedOcrPdf(await ocrImage(page), 1),
    );
    doc
      .getPage(0)
      .drawText('Existing text outside selection', { x: 55, y: 45 });
    const original = info.outputPath('mixed.pdf'),
      output = info.outputPath('searchable.pdf');
    const source = Buffer.from(await doc.save());
    await writeFile(original, source);
    await open(page, original);
    await tool(page, 'open').press('Enter');
    const skip = tool(page, 'skip-text');
    await expect(skip).toHaveAccessibleName(locale.skip);
    await skip.press('Space');
    await expect(skip).toBeChecked();
    await skip.press('Space');
    await expect(skip).not.toBeChecked();
    await tool(page, 'preparation-options').press('Enter');
    await tool(page, 'preview-page').press('Enter');
    await tool(page, 'region-left').fill('2');
    await tool(page, 'region-top').fill('2');
    await tool(page, 'region-right').fill('98');
    await tool(page, 'region-bottom').fill('80');
    await tool(page, 'region-run').press('Enter');
    await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
      timeout: 30_000,
    });
    await expect(tool(page, 'preview')).toHaveValue(/Invoice 2048/);
    const button = tool(page, 'save-searchable');
    await expect(button).toHaveAccessibleName(locale.save);
    await expect(button).toBeEnabled();
    const download = page.waitForEvent('download', { timeout: 45_000 });
    await button.press('Enter');
    await (await download).saveAs(output);
    execFileSync('qpdf', ['--check', output]);
    expect(extracted(output)).toContain('Invoice 2048');
    expect(extracted(output)).toContain('Existing text outside selection');
    expect(await readFile(original)).toEqual(source);
  });
}

test('saves a deskewed scan after cancelling an interrupted searchable export', async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await page.goto('/en/');
  const source = await scannedOcrPdf(await ocrImage(page, 'skew'), 1);
  const original = info.outputPath('skew.pdf'),
    output = info.outputPath('searchable.pdf');
  await writeFile(original, source);
  await open(page, original);
  await tool(page, 'open').click();
  await tool(page, 'preparation-options').click();
  await tool(page, 'preparation-mode').selectOption('custom');
  await tool(page, 'deskew').check();
  await tool(page, 'start').click();
  await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
    timeout: 30_000,
  });
  const recognized = await tool(page, 'preview').inputValue();
  expect(recognized).toContain('Invoice 2048');
  let intercepted = false;
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const pattern = /\/(?:_astro|assets)\/worker-[^/]+\.js$/u;
  await page.route(pattern, async (route) => {
    intercepted = true;
    await pending;
    await route.continue().catch(() => undefined);
  });
  let downloads = 0;
  page.on('download', () => downloads++);
  try {
    await tool(page, 'save-searchable').click();
    await expect.poll(() => intercepted).toBe(true);
    await tool(page, 'cancel').click();
    await expect(tool(page, 'save-searchable')).toBeEnabled();
    await expect(tool(page, 'preview')).toHaveValue(recognized);
    expect(downloads).toBe(0);
  } finally {
    release();
    await page.unroute(pattern);
  }
  await save(page, output);
  expect(downloads).toBe(1);
  expect(fold(extracted(output))).toBe(fold(recognized));
  const render = (file: string) =>
    execFileSync('pdftoppm', ['-f', '1', '-l', '1', '-r', '72', file], {
      maxBuffer: 8 * 1024 * 1024,
    });
  expect(render(output)).toEqual(render(original));
  expect(await readFile(original)).toEqual(source);
  await open(page, output);
  await expect(
    page.locator('.pdf-page[data-page="1"] [data-text-state=ready]'),
  ).toBeVisible();
  expect(
    fold(
      (await page
        .locator('.pdf-page[data-page="1"] .textLayer')
        .textContent()) ?? '',
    ),
  ).toContain(fold(recognized));
  await page.goto('/en/');
  await page.locator('[data-control="workspace.redact"]').click();
  await selectLocalFiles(
    page.locator('.redaction-workspace input[type=file]'),
    output,
  );
  const red = (id: string) => page.locator(`[data-control="redaction.${id}"]`);
  await expect(red('surface')).toHaveAttribute('data-render-state', 'ready');
  await page.getByText('Find redaction targets', { exact: true }).click();
  await red('search-query').fill('Invoice 2048');
  await red('search-run').click();
  await red('search-add-all').click();
  await red('verify-terms').check();
  await red('apply').click();
  await red('confirm').click();
  await expect(red('save')).toBeEnabled({ timeout: 35_000 });
  const download = page.waitForEvent('download');
  await red('save').click();
  const redacted = info.outputPath('redacted.pdf');
  await (await download).saveAs(redacted);
  execFileSync('qpdf', ['--check', redacted]);
  expect(extracted(redacted)).not.toContain('Invoice 2048');
  expect(fold(extracted(redacted))).toContain(
    'Readthefirstline,thenthesecond.',
  );
  const decoded = info.outputPath('redacted-inspection.qdf');
  execFileSync('qpdf', [
    '--qdf',
    '--object-streams=disable',
    redacted,
    decoded,
  ]);
  const codeUnits = Array.from('Invoice 2048', (character) =>
    character.charCodeAt(0).toString(16).padStart(4, '0'),
  ).join('');
  expect(
    (await readFile(decoded)).toString('latin1').toLowerCase(),
  ).not.toContain(codeUnits);
});

for (const id of ['ja-notice', 'ko-address', 'ja-ko-en', 'vertical-book']) {
  test(`saves real ${id} OCR and reopens standard text`, async ({
    page,
  }, info) => {
    test.setTimeout(90_000);
    await page.goto('/en/');
    const sample = multilingualSamples.find((item) => item.id === id)!;
    const { png } = await multilingualOcrImage(page, sample);
    const source = await scannedOcrPdf(png, 1, true, {
      width: 940,
      height: 600,
    });
    const original = info.outputPath('original.pdf'),
      output = info.outputPath('searchable.pdf');
    await writeFile(original, source);
    await open(page, original);
    await tool(page, 'open').click();
    if (sample.models === 'jpn_vert')
      await tool(page, 'writing-direction').selectOption('vertical');
    else await tool(page, 'language').selectOption(sample.models);
    await tool(page, 'start').click();
    await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
      timeout: 30_000,
    });
    const reviewed = await tool(page, 'preview').inputValue();
    const expected = fold(reviewed);
    const regions = await page
      .locator(
        '[data-ocr-overlay="pdf"] rect, [data-ocr-overlay="pdf"] polygon',
      )
      .evaluateAll((elements) => elements.map((el) => el.outerHTML));
    expect(expected.length).toBeGreaterThan(10);
    await save(page, output);
    expect(
      fold(extracted(output)),
      `Reviewed OCR lines:\n${reviewed}\nSource regions:\n${regions.join('\n')}`,
    ).toBe(expected);
    expect(await readFile(original)).toEqual(source);
    await open(page, output);
    await expect(
      page.locator('.pdf-page[data-page="1"] [data-text-state=ready]'),
    ).toBeVisible();
    const text = await page
      .locator('.pdf-page[data-page="1"] .textLayer')
      .textContent();
    expect(fold(text ?? '')).toContain(expected);
    if (id === 'ja-notice') {
      // CJK logical replacement text must disappear with a partially redacted line.
      await page.goto('/en/');
      await page.locator('[data-control="workspace.redact"]').click();
      await selectLocalFiles(
        page.locator('.redaction-workspace input[type=file]'),
        output,
      );
      const red = (id: string) =>
        page.locator(`[data-control="redaction.${id}"]`);
      await expect(red('surface')).toHaveAttribute(
        'data-render-state',
        'ready',
      );
      await page.getByText('Find redaction targets', { exact: true }).click();
      await red('search-query').fill('施設利用');
      await red('search-run').click();
      await red('search-add-all').click();
      await red('verify-terms').check();
      await red('apply').click();
      await red('confirm').click();
      await expect(red('save')).toBeEnabled({ timeout: 35_000 });
      const download = page.waitForEvent('download');
      await red('save').click();
      const removed = info.outputPath('redacted.pdf');
      await (await download).saveAs(removed);
      execFileSync('qpdf', ['--check', removed]);
      expect(fold(extracted(removed))).not.toContain('施設利用');
      expect(fold(extracted(removed))).toContain('旧字体');
      const decoded = info.outputPath('redacted-inspection.qdf');
      execFileSync('qpdf', [
        '--qdf',
        '--object-streams=disable',
        removed,
        decoded,
      ]);
      const codeUnits = Array.from('施設利用', (ch) =>
        ch.charCodeAt(0).toString(16).padStart(4, '0'),
      ).join('');
      expect(
        (await readFile(decoded)).toString('latin1').toLowerCase(),
      ).not.toContain(codeUnits);
    }
  });
}

test('skips existing pages and saves a searchable scan, verifies search and removes the hidden text with redaction', async ({
  page,
  context,
}, info) => {
  test.setTimeout(120_000);
  await page.goto('/en/');
  const png = await ocrImage(page);
  const doc = await PDFDocument.load(await scannedOcrPdf(png, 1));
  doc
    .addPage([580, 400])
    .drawText('Existing selectable text', { x: 30, y: 200 });
  const original = info.outputPath('mixed.pdf'),
    output = info.outputPath('searchable.pdf'),
    redacted = info.outputPath('redacted.pdf');
  const source = Buffer.from(await doc.save());
  await writeFile(original, source);
  await open(page, original);
  await tool(page, 'open').click();
  await tool(page, 'scope').selectOption('all');
  await tool(page, 'skip-text').check();
  await tool(page, 'start').click();
  await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
    timeout: 30_000,
  });
  await expect(tool(page, 'result')).toHaveText(/Page 2.*Skipped/s);
  await save(page, output);
  expect(extracted(output)).toContain('Invoice 2048');
  expect(extracted(output)).toContain('Existing selectable text');
  await open(page, output);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page
    .getByRole('button', { name: 'Search document', exact: true })
    .click();
  await page.getByRole('searchbox', { name: 'Find text' }).fill('Invoice 2048');
  await expect(
    page.getByRole('status', { name: 'Search results' }),
  ).toContainText('Search complete');
  await expect(page.locator('.text-match.active').first()).toBeVisible();
  const mark = page
    .locator('.pdf-page[data-page="1"] .text-match.active')
    .first();
  const coordinates = await mark.evaluate((el) => {
    const box = el.getBoundingClientRect(),
      sheet = el.closest('.pdf-page')!.getBoundingClientRect();
    return {
      x: (box.x - sheet.x) / sheet.width,
      y: (box.y - sheet.y) / sheet.height,
    };
  });
  expect(coordinates.x).toBeLessThan(0.2);
  expect(coordinates.y).toBeGreaterThan(0.22);
  expect(coordinates.y).toBeLessThan(0.48);
  await page.getByRole('searchbox', { name: 'Find text' }).press('Escape');
  const span = page
    .locator('.pdf-page[data-page="1"] .textLayer span')
    .filter({ hasText: 'Invoice' })
    .first();
  await span.scrollIntoViewIfNeeded();
  const bounds = (await span.boundingBox())!;
  await page.mouse.move(bounds.x + 1, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    bounds.x + bounds.width - 1,
    bounds.y + bounds.height / 2,
    { steps: 8 },
  );
  await page.mouse.up();
  await expect
    .poll(() => page.evaluate(() => getSelection()?.toString()))
    .toContain('Invoice');
  await page.keyboard.press('Control+c');
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain('Invoice');
  await page.goto('/en/');
  await page.locator('[data-control="workspace.redact"]').click();
  await selectLocalFiles(
    page.locator('.redaction-workspace input[type=file]'),
    output,
  );
  const red = (id: string) => page.locator(`[data-control="redaction.${id}"]`);
  await expect(red('surface')).toHaveAttribute('data-render-state', 'ready');
  await page.getByText('Find redaction targets', { exact: true }).click();
  await red('search-query').fill('Invoice 2048');
  await red('search-run').click();
  await red('search-add-all').click();
  await red('verify-terms').check();
  await red('apply').click();
  await red('confirm').click();
  await expect(red('save')).toBeEnabled({ timeout: 35_000 });
  const download = page.waitForEvent('download');
  await red('save').click();
  await (await download).saveAs(redacted);
  execFileSync('qpdf', ['--check', redacted]);
  expect(extracted(redacted)).not.toContain('Invoice 2048');
  expect(extracted(redacted)).toContain('Existing selectable text');
  expect(await readFile(original)).toEqual(source);
});
