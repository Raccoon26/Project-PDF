import { expect, test, type Worker } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { resolve } from 'node:path';
import { selectLocalFiles } from './file-selection';

declare global {
  interface Window {
    pdfStreamProbe: {
      blocked: boolean;
      cancelled: boolean[];
      release(): void;
    };
  }
}

test('late text stream cancellation, zoom, replacement and close release every document Worker under CPU load', async ({
  page,
  context,
}) => {
  test.setTimeout(90000); // Eight real opens plus deliberate 4x CPU throttling.
  const errors: string[] = [],
    workers = new Set<Worker>();
  page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
    if (message.type() === 'warning')
      console.warn(`browser: ${message.text()}`);
  });
  page.on('worker', (worker) => {
    workers.add(worker);
    worker.on('close', () => workers.delete(worker));
  });
  const cdp = await context.newCDPSession(page);
  await page.addInitScript(() => {
    // Make navigation actually unmount the previous page (zero prefetch).
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 });
    Object.defineProperty(navigator, 'deviceMemory', { get: () => 2 });
    // Hold one actual PDF.js text read after delivery, making cancellation during
    // extraction deterministic. The Worker and its native stream remain real.
    const probe = {
      blocked: false,
      cancelled: [] as boolean[],
      release: () => {},
    };
    window.pdfStreamProbe = probe;
    const originalRead = ReadableStreamDefaultReader.prototype.read;
    const originalCancel = ReadableStreamDefaultReader.prototype.cancel;
    let held = false;
    ReadableStreamDefaultReader.prototype.read = async function () {
      const result = await originalRead.call(this);
      if (
        !held &&
        !result.done &&
        result.value &&
        typeof result.value === 'object' &&
        'items' in result.value
      ) {
        held = true;
        probe.blocked = true;
        await new Promise<void>((resolve) => {
          probe.release = resolve;
        });
      }
      return result;
    };
    ReadableStreamDefaultReader.prototype.cancel = function (reason: unknown) {
      probe.cancelled.push(reason instanceof Error);
      return originalCancel.call(this, reason);
    };
  });
  const pdf = await PDFDocument.create();
  for (let i = 0; i < 4; i++) {
    const sheet = pdf.addPage();
    // Multiple text chunks on the gated page; destination pages stay small so
    // this checks cancellation ordering rather than overlapping-glyph throughput.
    for (let row = 0; row < (i === 0 ? 200 : 1); row++)
      sheet.drawText(`Stream ${row}`, {
        x: 20,
        y: 20 + (row % 60) * 12,
        size: 8,
      });
  }
  const bytes = Buffer.from(await pdf.save());
  await page.goto('/en/');
  const input = page.locator('input[type=file]');
  await expect(input).toBeEnabled();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await selectLocalFiles(input, {
    name: 'stream.pdf',
    mimeType: 'application/pdf',
    buffer: bytes,
  });
  await page.waitForFunction(() => window.pdfStreamProbe.blocked);
  await page.getByRole('textbox', { name: 'Page', exact: true }).fill('4');
  await page.getByRole('textbox', { name: 'Page', exact: true }).press('Enter');
  await expect
    .poll(() => page.evaluate(() => window.pdfStreamProbe.cancelled.length))
    .toBeGreaterThan(0);
  await page.evaluate(() => window.pdfStreamProbe.release());
  await expect(
    page.locator('.pdf-page[data-page="4"] [data-text-state=ready]'),
  ).toBeVisible();
  for (const name of ['pages-12.pdf', 'mixed.pdf', 'pages-100.pdf']) {
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await selectLocalFiles(input, resolve('tests/fixtures/generated', name));
    await expect(page.locator('.document-name')).toHaveText(name);
    await expect(
      page.locator('.pdf-page[data-page="1"] [data-text-state=ready]'),
    ).toBeVisible();
    await page
      .getByRole('button', { name: 'Close document', exact: true })
      .click();
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect.poll(() => workers.size).toBe(0);
    await expect(input).toBeEnabled();
    await selectLocalFiles(
      input,
      resolve('tests/fixtures/generated/pages-12.pdf'),
    );
    await expect(
      page.locator('.pdf-page[data-page="1"] [data-text-state=ready]'),
    ).toBeVisible();
  }
  await page
    .getByRole('button', { name: 'Close document', exact: true })
    .click();
  await expect.poll(() => workers.size).toBe(0);
  expect(
    await page.evaluate(() => window.pdfStreamProbe.cancelled.every(Boolean)),
  ).toBe(true);
  expect(errors).toEqual([]);
});
