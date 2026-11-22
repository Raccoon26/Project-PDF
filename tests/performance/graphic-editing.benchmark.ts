import { test, expect, type Worker } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { cpus, totalmem } from 'node:os';
import { execFileSync } from 'node:child_process';
import { PDFDocument, PDFDict, PDFName } from 'pdf-lib';

test('DEV08 mixed objects, real PDF output and bounded cleanup', async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  const cdp = await page.context().newCDPSession(page);
  const system = await browser.newBrowserCDPSession();
  await cdp.send('Performance.enable');
  const conservative = process.env.PDFNEKO_GRAPHIC_CONSERVATIVE === '1';
  if (conservative) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 });
      Object.defineProperty(navigator, 'deviceMemory', { get: () => 2 });
    });
  }
  const workers = new Set<Worker>();
  page.on('worker', (worker) => {
    workers.add(worker);
    worker.on('close', () => workers.delete(worker));
  });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const urls = new Set<string>();
    const create = URL.createObjectURL.bind(URL),
      revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      const url = create(blob);
      urls.add(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      urls.delete(url);
      revoke(url);
    };
    const gaps: number[] = [];
    Object.assign(window, {
      graphicBenchmarkUrls: urls,
      graphicBenchmarkGaps: gaps,
    });
    let last = performance.now();
    setInterval(() => {
      const now = performance.now();
      gaps.push(now - last);
      last = now;
      if (gaps.length > 10000) gaps.shift();
    }, 16);
  });
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  const rss = async () => {
    if (process.platform === 'win32') {
      const { processInfo } = await system.send('SystemInfo.getProcessInfo');
      const ids = processInfo.map(({ id }) => id).join(',');
      if (!ids) return null;
      const workingSet = execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          `(Get-Process -Id ${ids} -ErrorAction SilentlyContinue | Measure-Object -Property WorkingSet64 -Sum).Sum`,
        ],
        { encoding: 'utf8', windowsHide: true },
      ).trim();
      return Number(workingSet) || null;
    }
    if (process.platform !== 'linux') return null;
    const processes = await system.send('SystemInfo.getProcessInfo');
    const values = await Promise.all(
      processes.processInfo.map(async ({ id }) => {
        try {
          return (
            Number(
              /VmRSS:\s+(\d+)/.exec(
                await readFile(`/proc/${id}/status`, 'utf8'),
              )?.[1] ?? 0,
            ) * 1024
          );
        } catch {
          return 0;
        }
      }),
    );
    return values.reduce((a, b) => a + b, 0);
  };
  await page.goto('/en/');
  await expect(page.locator('input[type=file]')).toBeEnabled();
  const cases: readonly (readonly [number, number])[] = conservative
    ? Array.from({ length: 5 }, () => [100, 10] as const)
    : [
        [1, 1],
        [100, 10],
        [500, 25],
        [1000, 100],
      ];
  const results = [];
  for (const [pages, objects] of cases) {
    const before = new Map(
      (await cdp.send('Performance.getMetrics')).metrics.map(
        ({ name, value }) => [name, value],
      ),
    );
    const started = performance.now();
    await page
      .locator('input[type=file]')
      .setInputFiles(resolve(`tests/fixtures/generated/pages-${pages}.pdf`));
    await expect(
      page.locator('.pdf-page[data-page="1"] [data-render-state=ready]'),
    ).toBeVisible();
    await expect(button('Save a copy')).toBeEnabled();
    const firstPageMs = performance.now() - started;
    const imageStart = performance.now();
    const chooser = page.waitForEvent('filechooser');
    await button('Add image').click();
    await (
      await chooser
    ).setFiles(resolve('tests/fixtures/source/images/alpha.png'));
    await expect(button('Add image')).toBeEnabled();
    await page
      .locator('.text-placement')
      .first()
      .click({ position: { x: 60, y: 100 } });
    await expect(page.locator('[data-kind=image] image')).toHaveAttribute(
      'href',
      /^blob:/,
    );
    const imageMs = performance.now() - imageStart;
    await page
      .getByRole('combobox', { name: 'Add shape', exact: true })
      .selectOption('rectangle');
    await page
      .locator('.text-placement')
      .first()
      .click({ position: { x: 90, y: 120 } });
    for (let n = 1; n < objects; n++) await button('Duplicate object').click();
    await expect(page.locator('[data-kind=shape]')).toHaveCount(objects);
    const selected = page.locator('[data-selected=true]');
    await selected.focus();
    const style = await selected.getAttribute('style'),
      moveStart = performance.now();
    await page.keyboard.press('ArrowRight');
    await expect(selected).not.toHaveAttribute('style', style!);
    const moveMs = performance.now() - moveStart;
    for (let n = 0; n < 5; n++) {
      await button('Undo').click();
      await button('Redo').click();
    }
    await button('Select PDF text').click();
    await button('Add text').click();
    await page
      .locator('.text-placement')
      .first()
      .click({ position: { x: 80, y: 180 } });
    await page
      .getByRole('textbox', { name: 'Text content', exact: true })
      .fill('Mixed 日本語 한국어');
    await expect(button('Apply text')).toBeEnabled();
    await button('Apply text').click();
    const saveStart = performance.now(),
      pending = page.waitForEvent('download');
    await button('Save a copy').click();
    const output = await pending;
    await expect(button('Save a copy')).toBeEnabled();
    const saveMs = performance.now() - saveStart,
      outputPath = (await output.path())!;
    const bytes = new Uint8Array(await readFile(outputPath));
    execFileSync('qpdf', ['--check', outputPath]);
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(pages);
    expect(
      pdf
        .getPage(0)
        .node.Resources()!
        .lookup(PDFName.of('XObject'), PDFDict)
        .entries(),
    ).toHaveLength(1);
    await cdp.send('HeapProfiler.collectGarbage');
    const heapBytes = (await cdp.send('Runtime.getHeapUsage')).usedSize;
    const cpu = (await cdp.send('Performance.getMetrics')).metrics
      .filter(({ name }) => ['TaskDuration', 'ThreadTime'].includes(name))
      .map(({ name, value }) => ({
        name,
        seconds: value - (before.get(name) ?? 0),
      }));
    const retained = {
      workers: workers.size,
      canvases: await page.locator('canvas').count(),
      dom: await page.locator('*').count(),
      urls: await page.evaluate(
        () => (Reflect.get(window, 'graphicBenchmarkUrls') as Set<string>).size,
      ),
      rssBytes: await rss(),
    };
    await button('Close document').click();
    await expect(page.locator('canvas,.text-object,.textLayer')).toHaveCount(0);
    await expect.poll(() => workers.size).toBe(0);
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (Reflect.get(window, 'graphicBenchmarkUrls') as Set<string>).size,
        ),
      )
      .toBe(0);
    await cdp.send('HeapProfiler.collectGarbage');
    const closedHeapBytes = (await cdp.send('Runtime.getHeapUsage')).usedSize;
    results.push({
      pages,
      objects,
      firstPageMs,
      imageMs,
      moveMs,
      saveMs,
      outputBytes: bytes.length,
      heapBytes,
      closedHeapBytes,
      cpu,
      retained,
    });
  }
  const gaps = await page.evaluate(
    () => Reflect.get(window, 'graphicBenchmarkGaps') as number[],
  );
  gaps.sort((a, b) => a - b);
  expect(errors).toEqual([]);
  if (conservative) {
    const warmed = results.slice(2).map((r) => r.closedHeapBytes);
    expect(Math.max(...warmed) - Math.min(...warmed)).toBeLessThan(
      2 * 1024 * 1024,
    );
  }
  await writeFile(
    `test-results/graphic-editing-${conservative ? 'conservative' : 'benchmark'}.json`,
    JSON.stringify(
      {
        date: new Date().toISOString(),
        browser: browser.version(),
        cpu: cpus()[0]?.model,
        logicalCpus: cpus().length,
        totalMemory: totalmem(),
        hints: conservative
          ? { logicalCpus: 2, deviceMemoryGiB: 2, cpuThrottle: 4 }
          : null,
        results,
        heartbeat: {
          p95Ms: gaps[Math.floor(gaps.length * 0.95)],
          maxMs: gaps.at(-1),
        },
        limits:
          'RSS or Windows working set sampled after save, with shared pages potentially counted more than once. Main heap excludes Worker/GPU/native. Short Chromium sessions do not measure long-term leaks or WebView2.',
      },
      null,
      2,
    ) + '\n',
  );
});
