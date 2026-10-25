import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { cpus, totalmem } from 'node:os';
test('real text/search 100/500/1000 pages, interaction and released resources', async ({
  page,
  browser,
}) => {
  const session = await page.context().newCDPSession(page);
  await page.addInitScript(() => {
    // Gate one real search task only during the cancellation measurement. A warm
    // cached search can finish before automation clicks its transient Cancel UI.
    const gate = { armed: false, blocked: false, release: () => {} };
    Reflect.set(window, 'readingCancelGate', gate);
    const Channel = MessageChannel;
    Reflect.set(
      window,
      'MessageChannel',
      class extends Channel {
        constructor() {
          super();
          // Leave already-created React/Worker scheduling channels untouched.
          if (!gate.armed) return;
          gate.armed = false;
          const post = this.port2.postMessage.bind(this.port2);
          Object.defineProperty(this.port2, 'postMessage', {
            value: (...args: unknown[]) => {
              const send = () => Reflect.apply(post, this.port2, args);
              gate.blocked = true;
              gate.release = send;
            },
          });
        }
      },
    );
  });
  await page.goto('/en/');
  await page.waitForFunction(
    () => !document.querySelector('astro-island[ssr]'),
  );
  await page.evaluate(() => {
    const gaps: number[] = [];
    let before = performance.now();
    Object.assign(window, { readingGaps: gaps });
    setInterval(() => {
      const now = performance.now();
      gaps.push(now - before);
      before = now;
      if (gaps.length > 20000) gaps.shift();
    }, 16);
  });
  const results = [];
  for (const pages of [100, 500, 1000]) {
    const started = performance.now();
    await page
      .locator('input[type=file]')
      .setInputFiles(resolve(`tests/fixtures/generated/pages-${pages}.pdf`));
    await expect(
      page.locator('.pdf-page[data-page="1"] [data-render-state=ready]'),
    ).toBeVisible();
    const firstPageMs = performance.now() - started;
    await expect(
      page.locator('.pdf-page[data-page="1"] [data-text-state=ready]'),
    ).toBeVisible();
    const textReadyMs = performance.now() - started;
    await page
      .getByRole('button', { name: 'Search document', exact: true })
      .click();
    const searchStarted = performance.now();
    await page.getByRole('searchbox', { name: 'Find text' }).fill('fixture');
    await expect(page.locator('.text-match.active').first()).toBeVisible();
    const firstResultMs = performance.now() - searchStarted;
    await expect(
      page.getByRole('status', { name: 'Search results' }),
    ).toContainText('Search complete');
    const completeMs = performance.now() - searchStarted;
    await expect(
      page.getByRole('status', { name: 'Search results' }),
    ).toContainText(`1 / ${pages}`);
    const navigationStarted = performance.now();
    await page
      .getByRole('button', { name: 'Previous result', exact: true })
      .click();
    await expect(
      page.locator(`.pdf-page[data-page="${pages}"] .text-match.active`),
    ).toBeInViewport();
    const navigationMs = performance.now() - navigationStarted;
    const zoomStarted = performance.now();
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await expect(
      page.locator(`.pdf-page[data-page="${pages}"] [data-render-state=ready]`),
    ).toBeVisible();
    const zoomMs = performance.now() - zoomStarted;
    const retained = await page.evaluate(() => ({
      dom: document.querySelectorAll('*').length,
      textLayers: document.querySelectorAll('.textLayer').length,
      textSpans: document.querySelectorAll('.textLayer span').length,
      canvases: document.querySelectorAll('canvas').length,
      canvasPixels: [...document.querySelectorAll('canvas')].reduce(
        (n, c) => n + c.width * c.height,
        0,
      ),
    }));
    expect(retained.textLayers).toBeLessThanOrEqual(10);
    expect(retained.canvases).toBeLessThanOrEqual(26);
    await session.send('HeapProfiler.collectGarbage');
    const heap = (await session.send('Runtime.getHeapUsage')).usedSize;
    await page.evaluate(() => {
      const gate = Reflect.get(window, 'readingCancelGate');
      gate.blocked = false;
      gate.armed = true;
    });
    await page
      .getByRole('searchbox', { name: 'Find text' })
      .fill('nonexistent');
    await page.waitForFunction(
      () => Reflect.get(window, 'readingCancelGate').blocked,
    );
    const cancelStarted = performance.now();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(
      page.getByRole('status', { name: 'Search results' }),
    ).toContainText('Search stopped');
    const cancelMs = performance.now() - cancelStarted;
    await page.evaluate(() =>
      Reflect.get(window, 'readingCancelGate').release(),
    );
    await page.getByRole('button', { name: 'Close document' }).click();
    await expect(page.locator('.textLayer,canvas')).toHaveCount(0);
    await expect.poll(() => page.workers().length).toBe(0);
    await session.send('HeapProfiler.collectGarbage');
    const closedHeap = (await session.send('Runtime.getHeapUsage')).usedSize;
    results.push({
      pages,
      firstPageMs,
      textReadyMs,
      firstResultMs,
      completeMs,
      navigationMs,
      zoomMs,
      cancelMs,
      retained,
      heap,
      closedHeap,
    });
  }
  const gaps = await page.evaluate(
    () => Reflect.get(window, 'readingGaps') as number[],
  );
  gaps.sort((a, b) => a - b);
  await writeFile(
    'test-results/reading-benchmark.json',
    JSON.stringify(
      {
        date: new Date().toISOString(),
        browser: browser.version(),
        cpu: cpus()[0]?.model,
        cpuCount: cpus().length,
        hostMemoryBytes: totalmem(),
        results,
        heartbeat: {
          p95: gaps[Math.floor(gaps.length * 0.95)],
          max: gaps.at(-1),
        },
        limits:
          'Synthetic local PDFs on Windows Chromium; automation/debounce included. Only cancellation holds one real search task to guarantee in-flight work. Heap excludes Worker/native/GPU memory; not WebView2 or a long-term leak guarantee.',
      },
      null,
      2,
    ) + '\n',
  );
});
