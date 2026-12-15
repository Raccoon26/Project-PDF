import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, expect, test } from '@playwright/test';

test('measures cold launch, warm reload and local readiness', async ({
  baseURL,
}, info) => {
  test.setTimeout(120_000);
  const samples = [];
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  for (let sample = 0; sample < 5; sample++) {
    const start = performance.now();
    const browser = await chromium.launch(
      executablePath ? { executablePath } : {},
    );
    const processReady = performance.now();
    try {
      const page = await browser.newPage({
        viewport: { width: 1366, height: 768 },
      });
      const file = page.locator('.viewer input[type=file]');
      const navigate = performance.now();
      await page.goto(`${baseURL}/en/`);
      await expect(file).toBeEnabled();
      const coldReady = performance.now();
      const initialAssets = await page.evaluate(() =>
        (
          performance.getEntriesByType(
            'resource',
          ) as PerformanceResourceTiming[]
        ).map(({ name, encodedBodySize }) => ({
          path: new URL(name).pathname,
          encodedBodySize,
        })),
      );
      const warmStart = performance.now();
      await page.reload();
      await expect(file).toBeEnabled();
      samples.push({
        browser: browser.version(),
        processMs: processReady - start,
        coldPageMs: coldReady - navigate,
        coldEndToEndMs: coldReady - start,
        warmPageMs: performance.now() - warmStart,
        initialAssets,
      });
    } finally {
      await browser.close();
    }
  }
  await writeFile(
    info.outputPath('startup.json'),
    JSON.stringify(samples, null, 2),
  );
});

test('observes real resources across 100 local opens and closes and 100 replacements', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(900_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  const session = await browser.newBrowserCDPSession();
  const external = new Set<string>();
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.hostname !== '127.0.0.1')
      external.add(url.origin);
  });
  await page.addInitScript(() => {
    const resources = { workers: 0, peakWorkers: 0, blobs: new Set<string>() };
    Reflect.set(window, 'pdfLifecycleResources', resources);
    const NativeWorker = window.Worker;
    window.Worker = class extends NativeWorker {
      private live = true;
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        resources.peakWorkers = Math.max(
          ++resources.workers,
          resources.peakWorkers,
        );
      }
      override terminate() {
        if (this.live) {
          this.live = false;
          resources.workers--;
        }
        super.terminate();
      }
    };
    const create = URL.createObjectURL.bind(URL);
    const remove = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      const url = create(blob);
      resources.blobs.add(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      resources.blobs.delete(url);
      remove(url);
    };
  });
  const snapshot = async (cycle: number) => {
    const { processInfo } = await session.send('SystemInfo.getProcessInfo');
    const ids = processInfo
      .map(({ id }) => id)
      .filter((id) => Number.isSafeInteger(id) && id > 0);
    return {
      cycle,
      ...(await page.evaluate(() => {
        const value = Reflect.get(window, 'pdfLifecycleResources');
        return {
          workers: Number(value.workers),
          peakWorkers: Number(value.peakWorkers),
          blobs: Number(value.blobs.size),
          canvases: document.querySelectorAll('canvas').length,
        };
      })),
      cpu: processInfo.reduce((total, proc) => total + proc.cpuTime, 0),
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
                { encoding: 'utf8', windowsHide: true },
              ).trim(),
            )
          : null,
    };
  };
  await page.goto('/en/');
  const input = page.locator('.viewer input[type=file]');
  const close = page.locator('[data-control="document.close"]');
  const rendered = page
    .locator('.pdf-page[data-page="1"] [data-render-state=ready]')
    .first();
  const clean = () =>
    page.waitForFunction(() => {
      const value = Reflect.get(window, 'pdfLifecycleResources');
      return (
        value.workers === 0 &&
        value.blobs.size === 0 &&
        !document.querySelector('canvas')
      );
    });
  const timelines = [];
  const samples = [await snapshot(0)];
  const start = performance.now();
  for (let cycle = 1; cycle <= 201; cycle++) {
    const name = cycle % 2 ? 'pages-1.pdf' : 'mixed.pdf';
    await expect(input).toBeEnabled();
    const opened = performance.now();
    await input.setInputFiles(resolve('tests/fixtures/generated', name));
    await expect(page.locator('.document-name')).toHaveText(name);
    await expect(rendered).toBeVisible();
    const openMs = performance.now() - opened;
    let closeMs: number | undefined;
    if (cycle <= 100) {
      const closing = performance.now();
      await close.click();
      await clean();
      closeMs = performance.now() - closing;
    }
    timelines.push({ cycle, openMs, closeMs });
    if (cycle % 20 === 0 || cycle === 201) samples.push(await snapshot(cycle));
  }
  await close.click();
  await clean();
  samples.push(await snapshot(202));
  expect([...external]).toEqual([]);
  await writeFile(
    info.outputPath('lifecycle.json'),
    JSON.stringify(
      {
        durationMs: performance.now() - start,
        browser: browser.version(),
        timelines,
        samples,
      },
      null,
      2,
    ),
  );
});
