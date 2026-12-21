import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import {
  layoutImage,
  layoutTruth,
  type LayoutFixture,
} from '../fixtures/ocr-layout-fixture';
import { ocrImage, scannedOcrPdf } from '../fixtures/ocr-fixture';
import { PDFDocument } from 'pdf-lib';
import { selectLocalFiles } from './file-selection';

const tool = (page: Page, id: string) =>
  page.locator(`[data-control="ocr.${id}"]`);
const fold = (value: string) => value.replace(/\s/gu, '');
const clipboard = async (page: Page) =>
  (await page.evaluate(() => navigator.clipboard.readText())).replace(
    /\r\n/gu,
    '\n',
  );
const extract = (path: string) =>
  execFileSync('pdftotext', ['-enc', 'UTF-8', path, '-'], { encoding: 'utf8' });
const extractMode = (path: string, mode: '-raw' | '-layout') =>
  execFileSync('pdftotext', ['-enc', 'UTF-8', mode, path, '-'], {
    encoding: 'utf8',
  });
async function openLayout(page: Page, variant: LayoutFixture, model = 'eng') {
  await page.goto('/en/');
  const fixture = await layoutImage(page, variant);
  const pdf = await scannedOcrPdf(fixture.png, 1, false, fixture);
  await selectLocalFiles(page.locator('input[accept=".pdf,application/pdf"]'), {
    name: `${variant}.pdf`,
    mimeType: 'application/pdf',
    buffer: pdf,
  });
  await expect(
    page.locator(
      '.pdf-page[data-page="1"] .canvas-surface[data-render-state=ready]',
    ),
  ).toBeVisible();
  await tool(page, 'open').click();
  await tool(page, 'language').selectOption(model);
  await tool(page, 'layout.advanced').click();
  await tool(page, 'layout.enable').check();
  await tool(page, 'start').click();
  await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
    timeout: 75_000,
  });
  return pdf;
}
async function saveLayout(page: Page, path: string) {
  await expect(tool(page, 'save-searchable')).toBeEnabled();
  const download = page.waitForEvent('download', { timeout: 90_000 });
  await tool(page, 'save-searchable').click();
  await (await download).saveAs(path);
  execFileSync('qpdf', ['--check', path]);
}
async function redactLayout(
  page: Page,
  input: string,
  output: string,
  terms: readonly string[],
) {
  await page.goto('/en/');
  await page.locator('[data-control="workspace.redact"]').click();
  await selectLocalFiles(
    page.locator('.redaction-workspace input[type=file]'),
    input,
  );
  const red = (id: string) => page.locator(`[data-control="redaction.${id}"]`);
  await expect(red('surface')).toHaveAttribute('data-render-state', 'ready');
  await page.getByText('Find redaction targets', { exact: true }).click();
  for (const term of terms) {
    await red('search-query').fill(term);
    await red('search-run').click();
    await red('search-add-all').click();
  }
  await red('verify-terms').check();
  await red('apply').click();
  await red('confirm').click();
  await expect(red('save')).toBeEnabled({ timeout: 35000 });
  const download = page.waitForEvent('download');
  await red('save').click();
  await (await download).saveAs(output);
  execFileSync('qpdf', ['--check', output]);
  for (const term of terms) expect(extract(output)).not.toContain(term);
}

test('recognizes columns, changes reading order, and preserves the original scan', async ({
  page,
  context,
}, info) => {
  test.setTimeout(120_000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const source = await openLayout(page, 'columns');
  const original = info.outputPath('original.pdf'),
    output = info.outputPath('columns.pdf');
  await writeFile(original, source);
  const before = await tool(page, 'preview').inputValue();
  for (const text of layoutTruth.columns) expect(before).toContain(text);
  expect(before.indexOf('Final detail')).toBeLessThan(
    before.indexOf('Beta evidence'),
  );
  const regions = tool(page, 'layout.region').locator('option');
  expect(await regions.count()).toBeGreaterThanOrEqual(3);
  const labels = page.locator('.ocr-layout-region');
  expect(await labels.count()).toBe(await regions.count());
  for (const [index, label] of (await labels.all()).entries()) {
    await expect(label.locator('text')).toHaveText(String(index + 1));
    const colors = await label.evaluate((region) => ({
      badge: getComputedStyle(region.querySelector('.ocr-layout-label')!).fill,
      number: getComputedStyle(region.querySelector('text')!).fill,
    }));
    expect(colors.badge).not.toBe('none');
    expect(colors.badge).not.toBe('rgba(0, 0, 0, 0)');
    expect(colors.badge).not.toBe(colors.number);
  }
  const rawOptions = await regions.allTextContents();
  expect(rawOptions.length).toBeGreaterThanOrEqual(3);
  await tool(page, 'layout.region').selectOption('2');
  await tool(page, 'layout.up').click();
  await expect(tool(page, 'save-searchable')).toBeDisabled();
  await tool(page, 'layout.cancel').click();
  await expect(tool(page, 'preview')).toHaveValue(before);
  await tool(page, 'layout.region').selectOption('2');
  await tool(page, 'layout.up').click();
  await tool(page, 'layout.apply').click();
  const reviewed = await tool(page, 'preview').inputValue();
  expect(reviewed).not.toBe(before);
  await tool(page, 'layout.copy-all').click();
  expect(await clipboard(page)).toBe(reviewed);
  await expect(tool(page, 'layout.document-text')).toHaveValue(reviewed);
  await saveLayout(page, output);
  const extracted = extract(output);
  for (const text of layoutTruth.columns) expect(extracted).toContain(text);
  const render = (file: string) =>
    execFileSync('pdftoppm', ['-f', '1', '-l', '1', '-r', '72', file], {
      maxBuffer: 8 * 1024 * 1024,
    });
  expect(render(output)).toEqual(render(original));
  expect(await readFile(original)).toEqual(source);
  await page.screenshot({ path: info.outputPath('layout-reviewed.png') });
  const redacted = info.outputPath('columns-redacted.pdf');
  await redactLayout(page, output, redacted, [
    'Alpha evidence',
    'First section',
  ]);
  expect(extract(redacted)).toContain('Beta evidence');
});

test('recognizes ruled cells including the blank, copies TSV, and permanently removes cell text', async ({
  page,
  context,
}, info) => {
  test.setTimeout(150_000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openLayout(page, 'table');
  const cells = page.locator('[data-control^="ocr.layout.cell-"]');
  await expect(cells).toHaveCount(12);
  const values = await cells.allTextContents();
  expect(values).toEqual(layoutTruth.table.flat().map((value) => value || '—'));
  await tool(page, 'layout.cell-2-1').click();
  await tool(page, 'layout.copy-row').click();
  expect(await clipboard(page)).toBe('SECRET\t\t$18.50');
  await tool(page, 'layout.copy-column').click();
  expect(await clipboard(page)).toBe('Count\n12\n\n12');
  await tool(page, 'layout.copy-table').click();
  expect(await clipboard(page)).toBe(
    layoutTruth.table.map((row) => row.join('\t')).join('\n'),
  );
  await tool(page, 'layout.cell-2-0').click();
  await tool(page, 'layout.retry-cell').click();
  await expect(tool(page, 'layout.apply')).toBeEnabled({ timeout: 35_000 });
  await tool(page, 'layout.apply').click();
  const output = info.outputPath('table.pdf');
  expect(fold(await tool(page, 'preview').inputValue())).toBe(
    fold(layoutTruth.table.flat().join('')),
  );
  await saveLayout(page, output);
  const expectedTable = fold(layoutTruth.table.flat().join(''));
  expect(fold(extractMode(output, '-raw'))).toBe(expectedTable);
  expect(fold(extractMode(output, '-layout'))).toBe(expectedTable);
  expect([...fold(extract(output))].sort().join('')).toBe(
    [...expectedTable].sort().join(''),
  );
  await page.screenshot({ path: info.outputPath('table-review.png') });
  await page.goto('/en/');
  await page.locator('[data-control="workspace.redact"]').click();
  await selectLocalFiles(
    page.locator('.redaction-workspace input[type=file]'),
    output,
  );
  const red = (id: string) => page.locator(`[data-control="redaction.${id}"]`);
  await expect(red('surface')).toHaveAttribute('data-render-state', 'ready');
  await page.getByText('Find redaction targets', { exact: true }).click();
  await red('search-query').fill('SECRET');
  await red('search-run').click();
  await red('search-add-all').click();
  await red('verify-terms').check();
  await red('apply').click();
  await red('confirm').click();
  await expect(red('save')).toBeEnabled({ timeout: 35_000 });
  const download = page.waitForEvent('download');
  await red('save').click();
  const redacted = info.outputPath('redacted-table.pdf');
  await (await download).saveAs(redacted);
  execFileSync('qpdf', ['--check', redacted]);
  expect(extract(redacted)).not.toContain('SECRET');
  expect(extract(redacted)).toContain('$42.50');
  const decoded = info.outputPath('redacted.qdf.pdf');
  execFileSync('qpdf', [
    '--qdf',
    '--object-streams=disable',
    redacted,
    decoded,
  ]);
  expect(
    (await readFile(decoded)).toString('latin1').toLowerCase(),
  ).not.toContain('005300450043005200450054');
});

test('processes mixed Japanese directions by local regions and preserves the recognized characters', async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openLayout(page, 'mixed', 'jpn+eng');
  const options = await tool(page, 'layout.region')
    .locator('option')
    .allTextContents();
  expect(options.some((option) => option.includes('Vertical Japanese'))).toBe(
    true,
  );
  expect(options.some((option) => option.includes('Japanese + English'))).toBe(
    true,
  );
  const preview = await tool(page, 'preview').inputValue();
  expect(fold(preview)).toContain('Archivenotice2026');
  expect(fold(preview)).toContain('日本語');
  const path = info.outputPath('mixed.pdf');
  await saveLayout(page, path);
  // Independent Poppler may apply its own mixed-direction reading order.
  expect([...fold(extract(path))].sort().join('')).toBe(
    [...fold(preview)].sort().join(''),
  );
  const redacted = info.outputPath('mixed-redacted.pdf');
  await redactLayout(page, path, redacted, ['Archive notice 2026']);
  expect(fold(extract(redacted))).toContain('日本語');
});

test('batch OCR saves valid files sequentially and isolates an invalid source', async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await page.goto('/en/');
  await tool(page, 'open').click();
  await tool(page, 'batch.open').click();
  const scan = await scannedOcrPdf(await ocrImage(page), 1);
  const textPdf = await PDFDocument.create();
  textPdf.addPage().drawText('Existing searchable text');
  await selectLocalFiles(page.locator('input[accept="application/pdf,.pdf"]'), [
    { name: 'first.pdf', mimeType: 'application/pdf', buffer: scan },
    {
      name: 'invalid.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.7 invalid'),
    },
    {
      name: 'existing.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await textPdf.save()),
    },
    { name: 'second.pdf', mimeType: 'application/pdf', buffer: scan },
  ]);
  const downloads: Promise<string>[] = [];
  page.on('download', (download) => {
    const path = info.outputPath(download.suggestedFilename());
    downloads.push(download.saveAs(path).then(() => path));
  });
  await tool(page, 'batch.start').click();
  await expect(page.locator('[data-batch-status="saved"]')).toHaveCount(2, {
    timeout: 95_000,
  });
  await expect(page.locator('[data-batch-status="failed"]')).toHaveCount(1);
  await expect(page.locator('[data-batch-status="skipped"]')).toHaveCount(1);
  const files = await Promise.all(downloads);
  expect(files).toHaveLength(2);
  for (const file of files) {
    execFileSync('qpdf', ['--check', file]);
    expect(extract(file)).toContain('Invoice 2048');
  }
  await tool(page, 'batch.retry').click();
  await expect(page.locator('[data-batch-status="failed"]')).toHaveCount(1, {
    timeout: 30_000,
  });
  await expect(tool(page, 'batch.clear')).toBeEnabled();
  await tool(page, 'batch.clear').click();
  await expect(page.locator('[data-batch-status]')).toHaveCount(0);
});

test('detects a simple borderless amount table and keeps manual text correction distinct', async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await openLayout(page, 'borderless');
  const cells = page.locator('[data-control^="ocr.layout.cell-"]');
  await expect(cells).toHaveCount(8);
  const recognized = await cells.allTextContents();
  expect(['Item', 'ltem']).toContain(recognized[0]);
  expect(recognized.slice(1)).toEqual(layoutTruth.borderless.flat().slice(1));
  if (recognized[0] !== 'Item') {
    await tool(page, 'layout.cell-0-0').click();
    await tool(page, 'layout.correct').click();
    await tool(page, 'layout.correct-value').fill('Item');
    await tool(page, 'layout.correct-apply').click();
    await tool(page, 'layout.apply').click();
  }
  await tool(page, 'layout.cell-1-1').click();
  if (!(await tool(page, 'layout.correct-value').isVisible()))
    await tool(page, 'layout.correct').click();
  await tool(page, 'layout.correct-value').fill('$25.01');
  await tool(page, 'layout.correct-apply').click();
  await expect(tool(page, 'layout.region-text')).toHaveValue(/\$25\.00/u);
  await expect(tool(page, 'save-searchable')).toBeDisabled();
  await tool(page, 'layout.apply').click();
  await expect(tool(page, 'preview')).toHaveValue(/\$25\.01/u);
  const path = info.outputPath('reviewed-table.pdf');
  await saveLayout(page, path);
  expect(extract(path)).toContain('$25.01');
  expect(extract(path)).not.toContain('$25.00');
});

test('recognizes a horizontal merged cell and multiline cell without inventing a continuation value', async ({
  page,
}, info) => {
  test.setTimeout(110_000);
  await openLayout(page, 'merged');
  await expect(page.locator('[data-control^="ocr.layout.cell-"]')).toHaveCount(
    8,
  );
  await expect(tool(page, 'layout.cell-0-0').locator('..')).toHaveAttribute(
    'colspan',
    '2',
  );
  await expect(tool(page, 'layout.cell-0-1')).toHaveCount(0);
  await expect(tool(page, 'layout.cell-0-0')).toHaveText('Order summary');
  expect(fold(await tool(page, 'layout.cell-1-0').innerText())).toBe('PaperA4');
  await expect(tool(page, 'layout.grid-spans')).toHaveValue('1,1,2');
  const output = info.outputPath('merged-table.pdf');
  await saveLayout(page, output);
  const expected = fold(layoutTruth.merged.flat().join(''));
  expect(fold(extractMode(output, '-raw'))).toBe(expected);
  // Poppler's physical layout mode can interleave a neighboring cell with
  // the first line of a multiline cell. Verify the actual word bounds in
  // the authored grid as well as the exact logical content-object sequence.
  const spatial = extractMode(output, '-layout');
  expect([...fold(spatial)].sort().join('')).toBe(
    [...expected].sort().join(''),
  );
  const bbox = execFileSync(
    'pdftotext',
    ['-enc', 'UTF-8', '-bbox-layout', '-cropbox', output, '-'],
    {
      encoding: 'utf8',
    },
  );
  const words = [
    ...bbox.matchAll(
      /<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]+)<\/word>/gu,
    ),
  ].map(([, xMin, yMin, xMax, yMax, text]) => ({
    left: Number(xMin),
    top: Number(yMin),
    right: Number(xMax),
    bottom: Number(yMax),
    text: text!,
  }));
  expect(words).toHaveLength(10);
  const columns = [55, 360, 600, 885]; // Authored rules in the crop box.
  const rows = [100, 220, 340, 460];
  const cells = Array.from({ length: 3 }, () =>
    Array.from({ length: 3 }, () => [] as typeof words),
  );
  for (const word of words) {
    const x = (word.left + word.right) / 2;
    const y = (word.top + word.bottom) / 2;
    const row = rows
      .slice(0, -1)
      .findIndex((start, i) => y >= start && y < rows[i + 1]!);
    let column = columns
      .slice(0, -1)
      .findIndex((start, i) => x >= start && x < columns[i + 1]!);
    expect(row).toBeGreaterThanOrEqual(0);
    expect(column).toBeGreaterThanOrEqual(0);
    if (row === 0 && column === 1) column = 0;
    const endColumn = row === 0 && column === 0 ? 2 : column + 1;
    expect(word.left).toBeGreaterThanOrEqual(columns[column]!);
    expect(word.right).toBeLessThanOrEqual(columns[endColumn]!);
    expect(word.top).toBeGreaterThanOrEqual(rows[row]!);
    expect(word.bottom).toBeLessThanOrEqual(rows[row + 1]!);
    cells[row]![column]!.push(word);
  }
  expect(
    cells.map((row) =>
      row.map((cell) =>
        fold(
          cell
            .sort((a, b) =>
              Math.abs(a.top - b.top) < 10 ? a.left - b.left : a.top - b.top,
            )
            .map((word) => word.text)
            .join(''),
        ),
      ),
    ),
  ).toEqual(layoutTruth.merged.map((row) => row.map(fold)));
  expect([...fold(extract(output))].sort().join('')).toBe(
    [...expected].sort().join(''),
  );
});

for (const locale of [
  { id: 'ja', advanced: '高度なOCR', analyze: '文書構造を分析' },
  { id: 'ko', advanced: '고급 OCR', analyze: '문서 구조 분석' },
]) {
  test(`advanced layout controls remain accessible in ${locale.id} on a narrow screen`, async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/${locale.id}/`);
    await expect(tool(page, 'open')).toBeEnabled();
    await tool(page, 'open').press('Enter');
    await expect(tool(page, 'layout.advanced')).toHaveAccessibleName(
      locale.advanced,
    );
    await tool(page, 'layout.advanced').press('Enter');
    await expect(tool(page, 'layout.enable')).toHaveAccessibleName(
      locale.analyze,
    );
    await tool(page, 'layout.enable').press('Space');
    await expect(tool(page, 'layout.enable')).toBeChecked();
    const fixture = await layoutImage(page, 'columns');
    await selectLocalFiles(
      page.locator('input[accept="image/png,image/jpeg,image/webp"]'),
      {
        name: 'scan.png',
        mimeType: 'image/png',
        buffer: fixture.png,
      },
    );
    await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
      timeout: 45_000,
    });
    await expect(tool(page, 'layout.region')).toBeVisible();
    await tool(page, 'layout.region').selectOption('1');
    await tool(page, 'layout.geometry').press('Enter');
    await tool(page, 'layout.split').press('Enter');
    await expect(tool(page, 'layout.apply')).toBeDisabled();
    await tool(page, 'layout.recognize').press('Enter');
    await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
      timeout: 35_000,
    });
    await tool(page, 'layout.cancel').press('Enter');
    await expect(tool(page, 'layout.apply')).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
  });
}

test('cancels a pending local layout Worker and retries the same page', async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.goto('/en/');
  const fixture = await layoutImage(page, 'columns');
  const pdf = await scannedOcrPdf(fixture.png, 1, false, fixture);
  await selectLocalFiles(page.locator('input[accept=".pdf,application/pdf"]'), {
    name: 'cancel.pdf',
    mimeType: 'application/pdf',
    buffer: pdf,
  });
  await expect(
    page.locator(
      '.pdf-page[data-page="1"] .canvas-surface[data-render-state=ready]',
    ),
  ).toBeVisible();
  await tool(page, 'open').click();
  await tool(page, 'layout.advanced').click();
  await tool(page, 'layout.enable').check();
  let intercepted = false,
    release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const pattern = /ocr-layout-worker-[^/]+\.js$/u;
  await page.route(pattern, async (route) => {
    intercepted = true;
    await pending;
    await route.continue().catch(() => undefined);
  });
  try {
    await tool(page, 'start').click();
    await expect.poll(() => intercepted).toBe(true);
    await tool(page, 'cancel').click();
    await expect(page.locator('[data-ocr-stage="cancelled"]')).toBeVisible();
  } finally {
    release();
    await page.unroute(pattern);
  }
  await tool(page, 'retry').click();
  await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
    timeout: 45000,
  });
  await expect(tool(page, 'preview')).toHaveValue(/Alpha evidence/u);
});

test('cancels an individual queued PDF and retries it without overwriting the first output', async ({
  page,
}, info) => {
  test.setTimeout(90000);
  await page.goto('/en/');
  await expect(tool(page, 'open')).toBeEnabled();
  await tool(page, 'open').click();
  await tool(page, 'batch.open').click();
  const scan = await scannedOcrPdf(await ocrImage(page), 1);
  await selectLocalFiles(page.locator('input[accept="application/pdf,.pdf"]'), [
    { name: 'a.pdf', mimeType: 'application/pdf', buffer: scan },
    { name: 'b.pdf', mimeType: 'application/pdf', buffer: scan },
  ]);
  await tool(page, 'batch.cancel-1').click();
  await expect(page.locator('[data-batch-status="cancelled"]')).toHaveCount(1);
  const download = page.waitForEvent('download');
  await tool(page, 'batch.start').click();
  const first = info.outputPath('a-searchable.pdf');
  await (await download).saveAs(first);
  await expect(page.locator('[data-batch-status="saved"]')).toHaveCount(1);
  const before = await readFile(first);
  const retry = page.waitForEvent('download');
  await tool(page, 'batch.retry').click();
  const second = info.outputPath('b-searchable.pdf');
  await (await retry).saveAs(second);
  await expect(page.locator('[data-batch-status="saved"]')).toHaveCount(2);
  expect(await readFile(first)).toEqual(before);
  for (const output of [first, second]) {
    execFileSync('qpdf', ['--check', output]);
    expect(extract(output)).toContain('Invoice 2048');
  }
});

test.describe('touch and high DPI layout review', () => {
  test.use({
    hasTouch: true,
    deviceScaleFactor: 2,
    viewport: { width: 1024, height: 768 },
  });
  test('touch controls and IME input preserve the draft and can exclude a region', async ({
    page,
  }) => {
    await openLayout(page, 'columns');
    await tool(page, 'layout.region').selectOption('1');
    await tool(page, 'layout.exclude').tap();
    await expect(tool(page, 'save-searchable')).toBeDisabled();
    await tool(page, 'layout.apply').tap();
    await expect(tool(page, 'preview')).not.toHaveValue(/Alpha evidence/u);
    await tool(page, 'layout.exclude').tap();
    await tool(page, 'layout.apply').tap();
    await expect(tool(page, 'preview')).toHaveValue(/Alpha evidence/u);
    await tool(page, 'layout.correct').tap();
    const input = tool(page, 'layout.correct-value');
    await input.focus();
    await input.dispatchEvent('compositionstart');
    await input.dispatchEvent('keydown', { key: 'Escape', isComposing: true });
    await input.dispatchEvent('compositionend');
    await expect(tool(page, 'layout.review')).toBeVisible();
  });
});

test('reviews region identity, coordinates, recognition model and split/merge without losing the scan', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openLayout(page, 'columns');
  const initial = await tool(page, 'preview').inputValue();
  const options = tool(page, 'layout.region').locator('option');
  const count = await options.count();
  await tool(page, 'layout.region').selectOption('1');
  await tool(page, 'layout.kind').selectOption('text');
  await tool(page, 'layout.reviewed').check();
  await tool(page, 'layout.copy-region').click();
  expect(await clipboard(page)).toContain('Alpha evidence');
  await tool(page, 'layout.down').click();
  await tool(page, 'layout.up').click();
  await tool(page, 'layout.geometry').click();
  const left = tool(page, 'layout.edge-0');
  await left.fill(String(Math.max(0, Number(await left.inputValue()) - 0.1)));
  for (const edge of [1, 2, 3]) {
    const input = tool(page, `layout.edge-${edge}`);
    await input.fill(await input.inputValue());
  }
  await tool(page, 'layout.set-area').click();
  await expect(tool(page, 'layout.apply')).toBeDisabled();
  await tool(page, 'layout.split-direction').selectOption('vertical');
  await tool(page, 'layout.split').click();
  await expect(options).toHaveCount(count + 1);
  await tool(page, 'layout.merge').click();
  await expect(options).toHaveCount(count);
  await tool(page, 'layout.language').selectOption('jpn+eng');
  await tool(page, 'layout.language').selectOption('eng');
  await tool(page, 'layout.recognize').click();
  await expect(tool(page, 'layout.apply')).toBeEnabled({ timeout: 35000 });
  await tool(page, 'layout.cancel').click();
  await expect(tool(page, 'preview')).toHaveValue(initial);
  await expect(tool(page, 'save-searchable')).toBeEnabled();
});

test('edits table boundaries, then cancels a ranged batch and retries without publishing a cancelled file', async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openLayout(page, 'merged');
  await expect(tool(page, 'layout.cell-0-0').locator('..')).toHaveAttribute(
    'colspan',
    '2',
  );
  for (const id of ['grid-rows', 'grid-columns', 'grid-spans']) {
    const input = tool(page, `layout.${id}`);
    const value = await input.inputValue();
    await input.fill(value + ' ');
  }
  await tool(page, 'layout.set-grid').click();
  await expect(tool(page, 'layout.apply')).toBeDisabled();
  await tool(page, 'layout.recognize').click();
  await expect(tool(page, 'layout.apply')).toBeEnabled({ timeout: 35000 });
  await tool(page, 'layout.apply').click();
  await expect(tool(page, 'layout.cell-0-0').locator('..')).toHaveAttribute(
    'colspan',
    '2',
  );
  await page.goto('/en/');
  await expect(tool(page, 'open')).toBeEnabled();
  await tool(page, 'open').click();
  await tool(page, 'batch.open').click();
  const scan = await scannedOcrPdf(await ocrImage(page), 2);
  await selectLocalFiles(page.locator('input[accept="application/pdf,.pdf"]'), [
    { name: 'first.pdf', mimeType: 'application/pdf', buffer: scan },
    { name: 'second.pdf', mimeType: 'application/pdf', buffer: scan },
  ]);
  await tool(page, 'batch.scope').selectOption('range');
  await tool(page, 'batch.first').fill('2');
  await tool(page, 'batch.last').fill('2');
  await tool(page, 'batch.skip').uncheck();
  await tool(page, 'batch.skip').check();
  await tool(page, 'batch.start').click();
  await tool(page, 'batch.cancel-file').click();
  await expect(page.locator('[data-batch-status="cancelled"]')).toHaveCount(1);
  await tool(page, 'batch.cancel').click();
  await expect(page.locator('[data-batch-status="cancelled"]')).toHaveCount(2);
  await expect(tool(page, 'batch.retry')).toBeEnabled();
  const download = page.waitForEvent('download');
  const outputs: string[] = [];
  page.on('download', (item) => outputs.push(item.suggestedFilename()));
  await tool(page, 'batch.retry').click();
  const output = info.outputPath('range.pdf');
  await (await download).saveAs(output);
  execFileSync('qpdf', ['--check', output]);
  expect(extract(output)).toContain('Invoice 2048');
  await expect(page.locator('[data-batch-status="saved"]')).toHaveCount(2);
  expect(outputs).toEqual(['first-searchable.pdf', 'second-searchable.pdf']);
  await expect(tool(page, 'batch.clear')).toBeEnabled();
  await tool(page, 'batch.clear').click();
  await expect(page.locator('[data-batch-status]')).toHaveCount(0);
});
