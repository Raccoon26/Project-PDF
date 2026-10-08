import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { cpus, totalmem } from 'node:os';
import { PDFDocument } from 'pdf-lib';
test('page management: 100/500/1000 pages, interaction, export, process memory and cleanup', async ({
  page,
  browser,
}) => {
  test.setTimeout(180000);
  const browserSession = await browser.newBrowserCDPSession();
  const session = await page.context().newCDPSession(page);
  let peakRss = 0,
    sampling = true;
  async function sampleMemory() {
    while (sampling) {
      const info = await browserSession.send('SystemInfo.getProcessInfo');
      const values = await Promise.all(
        info.processInfo.map(async (process) => {
          try {
            const status = await readFile(`/proc/${process.id}/status`, 'utf8');
            return Number(/VmRSS:\s+(\d+)/.exec(status)?.[1] ?? 0) * 1024;
          } catch {
            return 0;
          }
        }),
      );
      peakRss = Math.max(
        peakRss,
        values.reduce((a, b) => a + b, 0),
      );
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  const memory = sampleMemory();
  const results = [];
  try {
    await page.goto('/en/');
    await page.waitForFunction(
      () => !document.querySelector('astro-island[ssr]'),
    );
    await page.evaluate(() => {
      const gaps: number[] = [];
      let previous = performance.now();
      Object.assign(window, { managementGaps: gaps });
      setInterval(() => {
        const now = performance.now();
        gaps.push(now - previous);
        previous = now;
      }, 16);
    });
    for (const count of [100, 500, 1000]) {
      const start = performance.now();
      await page
        .locator('input[type=file]')
        .setInputFiles(resolve(`tests/fixtures/generated/pages-${count}.pdf`));
      await expect(
        page.locator('.pdf-page [data-render-state=ready]').first(),
      ).toBeVisible();
      const firstDisplayMs = performance.now() - start;
      await expect(
        page.getByRole('button', { name: 'Save a copy', exact: true }),
      ).toBeEnabled();
      const editingReadyMs = performance.now() - start;
      const interactions = [];
      for (const label of [
        'Select all',
        'Rotate right',
        'Undo',
        'Redo',
        'Clear selection',
      ]) {
        interactions.push({
          label,
          ms: await page.evaluate(async (label) => {
            const button = [...document.querySelectorAll('button')].find((b) =>
              b.textContent?.trim().endsWith(label),
            )!;
            const start = performance.now();
            button.click();
            await new Promise(requestAnimationFrame);
            return performance.now() - start;
          }, label),
        });
      }
      expect(await page.locator('.pdf-page').count()).toBeLessThanOrEqual(10);
      expect(await page.locator('.thumbnail').count()).toBeLessThanOrEqual(14);
      const exportStart = performance.now(),
        next = page.waitForEvent('download');
      await page
        .getByRole('button', { name: 'Save a copy', exact: true })
        .click();
      const download = await next;
      const path = (await download.path())!,
        bytes = new Uint8Array(await readFile(path));
      const exportMs = performance.now() - exportStart;
      const output = await PDFDocument.load(bytes);
      expect(output.getPageCount()).toBe(count);
      expect(output.getPage(0).getRotation().angle).toBe(90);
      await expect(
        page.getByRole('button', { name: 'Save a copy', exact: true }),
      ).toBeEnabled();
      await session.send('HeapProfiler.collectGarbage');
      const activeHeap = (await session.send('Runtime.getHeapUsage')).usedSize;
      await page
        .getByRole('button', { name: 'Close document', exact: true })
        .click();
      await expect(page.locator('canvas')).toHaveCount(0);
      await expect.poll(() => page.workers().length).toBe(0);
      await session.send('HeapProfiler.collectGarbage');
      const closedHeap = (await session.send('Runtime.getHeapUsage')).usedSize;
      results.push({
        pages: count,
        firstDisplayMs,
        editingReadyMs,
        interactions,
        exportMs,
        outputBytes: bytes.length,
        activeMainHeapBytes: activeHeap,
        closedMainHeapBytes: closedHeap,
      });
    }
    const gaps = await page.evaluate(
      () => Reflect.get(window, 'managementGaps') as number[],
    );
    gaps.sort((a, b) => a - b);
    const report = {
      date: new Date().toISOString(),
      browser: browser.version(),
      cpu: cpus()[0]?.model,
      cpuCount: cpus().length,
      hostMemoryBytes: totalmem(),
      results,
      peakBrowserProcessRssSumBytes: peakRss,
      heartbeat: {
        p95Ms: gaps[Math.floor(gaps.length * 0.95)],
        maxMs: gaps.at(-1),
      },
      limits:
        'Synthetic lightweight PDFs. Process RSS sum includes renderer/Worker/GPU/browser and double-counts shared mappings; not a precise private-memory or per-document allocation figure. JS heap excludes Worker/native/GPU. One local run, not cross-platform or scan-heavy capacity.',
    };
    await writeFile(
      'test-results/page-management-benchmark.json',
      JSON.stringify(report, null, 2) + '\n',
    );
  } finally {
    sampling = false;
    await memory;
    await browserSession.detach();
  }
});
