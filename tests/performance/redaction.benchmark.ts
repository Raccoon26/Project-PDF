import { execFileSync } from 'node:child_process';
import { stat, writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

test('measures redaction, verification and disposal up to 1,000 pages', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(300_000);
  const cdp = await browser.newBrowserCDPSession();
  async function resources() {
    const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
    const ids = processInfo
      .map(({ id }) => id)
      .filter((id) => Number.isSafeInteger(id) && id > 0);
    return {
      cpuSeconds: processInfo.reduce(
        (sum, process) => sum + process.cpuTime,
        0,
      ),
      workingSetBytes:
        process.platform === 'win32' && ids.length
          ? Number(
              execFileSync(
                'pwsh.exe',
                [
                  '-NoProfile',
                  '-NonInteractive',
                  '-Command',
                  `(Get-Process -Id ${ids.join(',')} -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum`,
                ],
                { windowsHide: true, encoding: 'utf8' },
              ).trim(),
            )
          : null,
    };
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.addInitScript(() => {
    const probe = { workers: 0, peak: 0, blobs: new Set<string>() };
    Reflect.set(window, 'redactionProbe', probe);
    const NativeWorker = window.Worker;
    window.Worker = class extends NativeWorker {
      private live = true;
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        probe.workers++;
        probe.peak = Math.max(probe.peak, probe.workers);
      }
      override terminate() {
        if (this.live) {
          this.live = false;
          probe.workers--;
        }
        super.terminate();
      }
    };
    const create = URL.createObjectURL.bind(URL);
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      const url = create(blob);
      probe.blobs.add(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      revoke(url);
      probe.blobs.delete(url);
    };
  });
  const control = (id: string) =>
    page.locator(`[data-control="redaction.${id}"]`);
  const external = new Set<string>();
  page.context().on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.hostname !== '127.0.0.1')
      external.add(url.origin);
  });
  const measurements = [];
  for (const pages of [1, 10, 100, 1000]) {
    const source = await PDFDocument.create();
    for (let i = 0; i < pages; i++) {
      const sheet = source.addPage([440, 400]);
      sheet.drawText('PRIVATE', { x: 40, y: 260, size: 14 });
      sheet.drawText('Retained text', { x: 40, y: 200, size: 14 });
    }
    const bytes = Buffer.from(await source.save());
    await page.goto('/en/');
    await page.locator('[data-control="workspace.redact"]').click();
    await expect(control('open')).toBeEnabled();
    const rssBefore = await resources();
    let start = performance.now();
    await page.locator('.redaction-workspace input[type=file]').setInputFiles({
      name: 'benchmark.pdf',
      mimeType: 'application/pdf',
      buffer: bytes,
    });
    await expect(control('surface')).toHaveAttribute(
      'data-render-state',
      'ready',
    );
    const openMs = performance.now() - start;
    await page.getByText('Find redaction targets', { exact: true }).click();
    await control('search-query').fill('PRIVATE');
    start = performance.now();
    await control('search-run').click();
    await expect(control('search-add-all')).toBeEnabled();
    const searchMs = performance.now() - start;
    start = performance.now();
    await control('search-add-all').click();
    await expect(control('mark-select').locator('option')).toHaveCount(pages);
    const markMs = performance.now() - start;
    await control('verify-terms').check();
    await control('apply').click();
    start = performance.now();
    await control('confirm').click();
    await expect(control('save')).toBeEnabled({ timeout: 120_000 });
    const applyAndVerifyMs = performance.now() - start;
    const outputResources = await resources();
    const downloaded = page.waitForEvent('download');
    start = performance.now();
    await control('save').click();
    const completed = await downloaded;
    const file = info.outputPath(`redacted-${pages}.pdf`);
    await completed.saveAs(file);
    const saveMs = performance.now() - start;
    const outputBytes = (await stat(file)).size;
    const output = execFileSync('pdftotext', [file, '-'], { encoding: 'utf8' });
    expect(output).not.toContain('PRIVATE');
    expect(output.match(/Retained text/gu)).toHaveLength(pages);
    start = performance.now();
    await control('file').setInputFiles(file);
    await expect(page.locator('.redaction-name')).toHaveText(
      `redacted-${pages}.pdf`,
    );
    await expect(control('surface')).toHaveAttribute(
      'data-render-state',
      'ready',
    );
    const reopenMs = performance.now() - start;
    const peakWorkers = await page.evaluate(
      () => Reflect.get(window, 'redactionProbe').peak as number,
    );
    await page.locator('[data-control="workspace.viewer"]').click();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const probe = Reflect.get(window, 'redactionProbe');
          return {
            workers: probe.workers,
            blobs: probe.blobs.size,
            canvases: document.querySelectorAll('.redaction-surface canvas')
              .length,
          };
        }),
      )
      .toEqual({ workers: 0, blobs: 0, canvases: 0 });
    measurements.push({
      pages,
      inputBytes: bytes.length,
      outputBytes,
      openMs,
      searchMs,
      markMs,
      applyAndVerifyMs,
      saveMs,
      reopenMs,
      peakWorkers,
      rssBefore,
      outputResources,
      closedResources: await resources(),
    });
  }
  expect([...external]).toEqual([]);
  await cdp.detach();
  await writeFile(
    info.outputPath('redaction-performance.json'),
    JSON.stringify(measurements, null, 2),
  );
  console.log(JSON.stringify(measurements));
});
