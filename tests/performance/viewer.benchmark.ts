import { expect, test } from '@playwright/test';
import { dirname, resolve } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { cpus, totalmem } from 'node:os';
// Opt-in measurements of real local PDFs, not policy microbenchmarks. No user data.
test('viewer baseline: first paint, navigation, zoom, thumbnails, cleanup and UI heartbeat', async ({
  page,
  browser,
}, info) => {
  const session = await page.context().newCDPSession(page);
  const workers = new Set<string>();
  let peakWorkers = 0;
  page.on('worker', (worker) => {
    workers.add(worker.url());
    peakWorkers = Math.max(peakWorkers, workers.size);
    worker.on('close', () => workers.delete(worker.url()));
  });
  await page.goto('/en/');
  await page.waitForFunction(
    () => !document.querySelector('astro-island[ssr]'),
  );
  await page.evaluate(() => {
    const gaps: number[] = [];
    let previous = performance.now();
    Object.assign(window, { benchmarkGaps: gaps });
    setInterval(() => {
      const now = performance.now();
      gaps.push(now - previous);
      previous = now;
      if (gaps.length > 10000) gaps.shift();
    }, 16);
  });
  const results = [];
  for (const count of [1, 100, 500, 1000]) {
    const start = performance.now();
    await page
      .locator('input[type=file]')
      .setInputFiles(resolve(`tests/fixtures/generated/pages-${count}.pdf`));
    await expect(
      page.getByRole('button', { name: 'Next page', exact: true }),
    ).toBeVisible();
    const loadReadyMs = performance.now() - start;
    await expect(
      page.locator('.pdf-page[data-page="1"] [data-render-state=ready]'),
    ).toBeVisible();
    const firstPageMs = performance.now() - start;
    const thumbStart = performance.now();
    await expect(
      page.locator('.thumbnail [data-render-state=ready]').first(),
    ).toBeVisible();
    const thumbnailWaitMs = performance.now() - thumbStart;
    let nextPageMs: number | null = null;
    if (count > 1) {
      const nextStart = performance.now();
      await page
        .getByRole('button', { name: 'Next page', exact: true })
        .click();
      await expect(
        page.locator('.pdf-page[data-page="2"] [data-render-state=ready]'),
      ).toBeVisible();
      nextPageMs = performance.now() - nextStart;
    }
    const navStart = performance.now();
    const input = page.getByRole('textbox', { name: 'Page', exact: true });
    await input.fill(String(count));
    await input.press('Enter');
    await expect(
      page.locator(`.pdf-page[data-page="${count}"] [data-render-state=ready]`),
    ).toBeVisible();
    const navigationMs = performance.now() - navStart;
    const zoomStart = performance.now();
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await expect(
      page.locator(`.pdf-page[data-page="${count}"] [data-render-state=ready]`),
    ).toBeVisible();
    const zoomMs = performance.now() - zoomStart;
    const canvas = await page.locator('canvas').evaluateAll((items) => ({
      count: items.length,
      pixels: items.reduce(
        (n, c) =>
          n + (c as HTMLCanvasElement).width * (c as HTMLCanvasElement).height,
        0,
      ),
    }));
    await session.send('HeapProfiler.collectGarbage');
    const heap = await session.send('Runtime.getHeapUsage');
    await page.getByRole('button', { name: 'Close document' }).click();
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect.poll(() => page.workers().length).toBe(0);
    await session.send('HeapProfiler.collectGarbage');
    const closed = await session.send('Runtime.getHeapUsage');
    results.push({
      pages: count,
      loadReadyMs,
      firstPageMs,
      firstPageAfterReadyMs: firstPageMs - loadReadyMs,
      nextPageMs,
      thumbnailWaitMs,
      navigationMs,
      zoomMs,
      canvas,
      mainJsHeapBytes: heap.usedSize,
      closedMainJsHeapBytes: closed.usedSize,
    });
  }
  const closedHeaps = [];
  for (let i = 0; i < 12; i++) {
    await page
      .locator('input[type=file]')
      .setInputFiles(
        resolve(`tests/fixtures/generated/pages-${i % 2 ? 12 : 1}.pdf`),
      );
    await expect(
      page.locator('.pdf-page [data-render-state=ready]').first(),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Close document' }).click();
    await expect.poll(() => page.workers().length).toBe(0);
    await session.send('HeapProfiler.collectGarbage');
    closedHeaps.push((await session.send('Runtime.getHeapUsage')).usedSize);
  }
  expect(await page.locator('canvas').count()).toBe(0);
  // Allows V8/JIT warmup; catches retained document-sized buffers across short cycles.
  expect(closedHeaps.at(-1)! - closedHeaps[0]!).toBeLessThan(8 * 1024 * 1024);
  const gaps = await page.evaluate(
    () => Reflect.get(window, 'benchmarkGaps') as number[],
  );
  gaps.sort((a, b) => a - b);
  const reportPath = process.env.PDFNEKO_DEV_ROOT
    ? info.outputPath('viewer-benchmark.json')
    : 'test-results/viewer-benchmark.json';
  await mkdir(dirname(reportPath), { recursive: true });
  await writeFile(
    reportPath,
    JSON.stringify(
      {
        date: new Date().toISOString(),
        browser: browser.version(),
        cpu: cpus()[0]?.model,
        cpuCount: cpus().length,
        hostMemoryBytes: totalmem(),
        viewport: page.viewportSize(),
        results,
        closedHeaps,
        peakWorkers,
        heartbeat: {
          p95Ms: gaps[Math.floor(gaps.length * 0.95)],
          maxMs: gaps.at(-1),
        },
        limits:
          'Synthetic lightweight PDFs; main heap excludes Worker/native/GPU memory. Timings include browser automation overhead; not a GB-scale or cross-platform guarantee.',
      },
      null,
      2,
    ) + '\n',
  );
});
