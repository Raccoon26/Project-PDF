import { expect, test } from '@playwright/test';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { cpus, totalmem, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { PDFDocument } from 'pdf-lib';
test('image conversion: real 3MP inputs, conservative device hints, CPU throttle, repeated cleanup and cancellation', async ({
  browser,
}) => {
  test.setTimeout(300000);
  const browserSession = await browser.newBrowserCDPSession();
  const results = [];
  for (const conservative of [false, true]) {
    const context = await browser.newContext();
    await context.addInitScript(
      ({ conservative }) => {
        Object.defineProperty(navigator, 'deviceMemory', {
          value: conservative ? 2 : 8,
        });
        Object.defineProperty(navigator, 'hardwareConcurrency', {
          value: conservative ? 2 : 8,
        });
      },
      { conservative },
    );
    const page = await context.newPage(),
      session = await context.newCDPSession(page);
    await session.send('Emulation.setCPUThrottlingRate', {
      rate: conservative ? 4 : 1,
    });
    const fixtureDirectory = await mkdtemp(
      join(tmpdir(), 'pdfneko-benchmark-'),
    );
    let sampling = true,
      readyToSample = false,
      peakRss = 0,
      peakWorkers = 0,
      baselineRss = 0,
      processCpuSeconds = 0;
    const previousCpu = new Map<number, number>();
    let measurementStarted = 0;
    const sample = (async () => {
      while (sampling) {
        const info = await browserSession.send('SystemInfo.getProcessInfo');
        const rss = await Promise.all(
          info.processInfo.map(async (p) => {
            try {
              return (
                Number(
                  /VmRSS:\s+(\d+)/.exec(
                    await readFile(`/proc/${p.id}/status`, 'utf8'),
                  )?.[1] ?? 0,
                ) * 1024
              );
            } catch {
              return 0;
            }
          }),
        );
        if (readyToSample) {
          const totalRss = rss.reduce((a, b) => a + b, 0);
          if (!measurementStarted) {
            measurementStarted = performance.now();
            baselineRss = totalRss;
            for (const p of info.processInfo) previousCpu.set(p.id, p.cpuTime);
          }
          peakRss = Math.max(peakRss, totalRss);
          for (const p of info.processInfo) {
            processCpuSeconds += Math.max(
              0,
              p.cpuTime - (previousCpu.get(p.id) ?? 0),
            );
            previousCpu.set(p.id, p.cpuTime);
          }
        }
        peakWorkers = Math.max(peakWorkers, page.workers().length);
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    })();
    const button = (name: string) =>
      page.getByRole('button', { name, exact: true });
    try {
      await page.goto('/en/');
      const encoded = await page.evaluate(async () => {
        const canvas = document.createElement('canvas');
        canvas.width = 2048;
        canvas.height = 1536;
        const ctx = canvas.getContext('2d')!,
          pixels = ctx.createImageData(canvas.width, canvas.height);
        let seed = 12345;
        for (let i = 0; i < pixels.data.length; i += 4) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          pixels.data[i] = seed & 255;
          pixels.data[i + 1] = (seed >>> 8) & 255;
          pixels.data[i + 2] = (seed >>> 16) & 255;
          pixels.data[i + 3] = 255;
        }
        ctx.putImageData(pixels, 0, 0);
        const encoded = canvas.toDataURL('image/jpeg', 0.92).split(',')[1]!;
        canvas.width = canvas.height = 1;
        return encoded;
      });
      const input = Buffer.from(encoded, 'base64'),
        hash = createHash('sha256').update(input).digest('hex');
      const inputs = await Promise.all(
        Array.from({ length: 10 }, async (_, n) => {
          const path = join(fixtureDirectory, `input-${n}.jpg`);
          await writeFile(path, input);
          return path;
        }),
      );
      await session.send('HeapProfiler.collectGarbage');
      readyToSample = true;
      await page.evaluate(() => {
        const gaps: number[] = [];
        let last = performance.now();
        Object.assign(window, { conversionGaps: gaps });
        setInterval(() => {
          const now = performance.now();
          gaps.push(now - last);
          last = now;
          if (gaps.length > 10000) gaps.shift();
        }, 16);
      });
      const cycles = [];
      for (let i = 0; i < 3; i++) {
        await button('Images to PDF').click();
        const start = performance.now();
        await page
          .locator('input[type=file]')
          .setInputFiles(inputs.slice(0, 3));
        await expect(page.locator('.conversion-preview img')).toBeVisible();
        const firstPreviewMs = performance.now() - start;
        await expect(button('Create PDF')).toBeEnabled();
        const intakeMs = performance.now() - start;
        const pending = page.waitForEvent('download'),
          saving = performance.now();
        await button('Create PDF').click();
        const output = await pending;
        const path = (await output.path())!;
        expect(
          (await PDFDocument.load(await readFile(path))).getPageCount(),
        ).toBe(3);
        await expect(
          page.getByRole('status').filter({ hasText: 'Download started' }),
        ).toBeVisible();
        const toPdfMs = performance.now() - saving;
        await button('PDF to images').click();
        await page.locator('input[type=file]').setInputFiles(path);
        await expect(button('Export images')).toBeEnabled();
        await page
          .getByRole('combobox', { name: 'Pages to export', exact: true })
          .selectOption('all');
        const imageStart = performance.now(),
          zipReady = page.waitForEvent('download');
        await button('Export images').click();
        const zip = await zipReady;
        expect((await readFile((await zip.path())!)).length).toBeGreaterThan(
          1000,
        );
        await expect(
          page.getByRole('status').filter({ hasText: 'Download started' }),
        ).toBeVisible();
        const toImagesMs = performance.now() - imageStart;
        await button('Close document').click();
        await expect.poll(() => page.workers().length).toBe(0);
        await session.send('HeapProfiler.collectGarbage');
        cycles.push({
          firstPreviewMs,
          intakeMs,
          toPdfMs,
          toImagesMs,
          closedHeapBytes: (await session.send('Runtime.getHeapUsage'))
            .usedSize,
        });
      }
      await button('Images to PDF').click();
      await page.locator('input[type=file]').setInputFiles(inputs);
      const cancelStart = performance.now();
      await button('Cancel').click();
      await expect.poll(() => page.workers().length).toBe(0);
      const cancellationMs = performance.now() - cancelStart;
      const gaps = await page.evaluate(
        () => Reflect.get(window, 'conversionGaps') as number[],
      );
      gaps.sort((a, b) => a - b);
      expect(
        cycles.at(-1)!.closedHeapBytes - cycles[0]!.closedHeapBytes,
      ).toBeLessThan(12 * 1024 * 1024);
      expect(cancellationMs).toBeLessThan(2000);
      results.push({
        conservative,
        hints: { memoryGiB: conservative ? 2 : 8, cores: conservative ? 2 : 8 },
        cpuThrottle: conservative ? 4 : 1,
        inputSha256: hash,
        inputBytes: input.length,
        inputPixels: 2048 * 1536,
        cycles,
        cancellationMs,
        peakRss,
        baselineRss,
        rssGrowthBytes: peakRss - baselineRss,
        sampledProcessCpuSeconds: processCpuSeconds,
        sampledCpuCoreEquivalents:
          processCpuSeconds / ((performance.now() - measurementStarted) / 1000),
        peakWorkers,
        heartbeat: {
          p95: gaps[Math.floor(gaps.length * 0.95)],
          max: gaps.at(-1),
        },
      });
    } finally {
      sampling = false;
      await sample;
      await context.close();
      await rm(fixtureDirectory, { recursive: true, force: true });
    }
  }
  await writeFile(
    'test-results/conversion-benchmark.json',
    JSON.stringify(
      {
        date: new Date().toISOString(),
        browser: browser.version(),
        cpu: cpus()[0]?.model,
        cores: cpus().length,
        hostMemoryBytes: totalmem(),
        results,
        limits:
          'Linux Chromium, 3MP synthetic images. CPU throttling is real; memory/CPU hints exercise conservative policy, not a physical RAM cap or actual low-spec Windows. Fixture preparation is excluded; local file paths avoid CDP base64 upload overhead. RSS aggregates browser processes; sampled peaks can miss short spikes; process CPU deltas omit processes shorter than the 100ms sampling interval. Automation/download handoff included in timings.',
      },
      null,
      2,
    ) + '\n',
  );
});
