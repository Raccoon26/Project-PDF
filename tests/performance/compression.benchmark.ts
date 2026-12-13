import { execFileSync } from 'node:child_process';
import { stat, writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { compressionFixture } from '../fixtures/compression-fixture';

test('measure PDF compression presets and work budgets', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  const devtools = await browser.newBrowserCDPSession();
  const processes = () => devtools.send('SystemInfo.getProcessInfo');
  await page.addInitScript(() => {
    const probe = { phases: [] as { name: string; ms: number }[], workers: 0 };
    Object.assign(window, { compressionProbe: probe });
    const NativeWorker = Worker;
    window.Worker = class extends NativeWorker {
      private readonly tracked: boolean;
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        this.tracked = String(url).includes('compression-worker');
        if (!this.tracked) return;
        probe.workers++;
        this.addEventListener('message', ({ data }) => {
          if (
            data.kind === 'ready' ||
            data.kind === 'done' ||
            data.kind === 'progress'
          )
            probe.phases.push({
              name: data.progress?.phase ?? data.kind,
              ms: performance.now(),
            });
        });
      }
      override terminate() {
        if (this.tracked) probe.workers--;
        super.terminate();
      }
    };
  });
  const resources = async () => {
    const { processInfo } = await processes();
    const ids = processInfo
      .map(({ id }) => id)
      .filter((id) => Number.isSafeInteger(id) && id > 0);
    const cpu = processInfo.reduce((sum, proc) => sum + proc.cpuTime, 0);
    const workingSetBytes =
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
        : null;
    return { cpu, workingSetBytes };
  };
  const external = new Set<string>();
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.host !== '127.0.0.1:4321')
      external.add(url.origin);
  });
  const control = (id: string) => page.locator(`[data-control="${id}"]`);
  const samples = [];
  for (const [pages, variant] of [
    [1, 'shared'],
    [10, 'shared'],
    [100, 'shared'],
    [500, 'shared'],
    [1000, 'shared'],
    [5, 'unique'],
    [22, 'unique'],
  ] as const) {
    const source = Buffer.from(
      await compressionFixture(1000, 800, pages, variant),
    );
    const input = info.outputPath('input.pdf');
    await writeFile(input, source);
    for (const preset of variant === 'unique'
      ? ['balanced']
      : ['lossless', 'high', 'balanced', 'maximum']) {
      await page.goto('/en/pdf/compress/');
      await expect(control('compression.open')).toBeEnabled();
      const before = await resources();
      const start = performance.now();
      await control('compression.file').setInputFiles(input);
      await expect(control('compression.analysis')).toBeVisible({
        timeout: 40_000,
      });
      const analyzed = performance.now();
      await control('compression.preset').selectOption(preset);
      await control('compression.start').click();
      await expect(control('compression.result')).toContainText(
        'Verified compressed PDF',
        { timeout: 50_000 },
      );
      const completed = performance.now();
      const after = await resources();
      const pending = page.waitForEvent('download');
      const save = performance.now();
      await control('compression.save').click();
      const output = info.outputPath('result.pdf');
      await (await pending).saveAs(output);
      const saved = performance.now();
      const outputSize = (await stat(output)).size;
      const { phases, workers } = await page.evaluate(() => {
        const probe = Reflect.get(window, 'compressionProbe');
        return {
          workers: Number(probe.workers),
          phases: probe.phases as { name: string; ms: number }[],
        };
      });
      const validation = phases.find(({ name }) => name === 'validation');
      expect(workers).toBe(0);
      expect(validation).toBeDefined();
      samples.push({
        pages,
        variant,
        preset,
        inputBytes: source.length,
        outputBytes: outputSize,
        analysisMs: analyzed - start,
        compressMs: completed - analyzed,
        saveMs: saved - save,
        validationMs: phases.at(-1)!.ms - validation!.ms,
        cpuSeconds: after.cpu - before.cpu,
        workingSetBytes: after.workingSetBytes,
        workers,
      });
    }
  }
  expect([...external]).toEqual([]);
  await writeFile(
    info.outputPath('compression-metrics.json'),
    JSON.stringify(samples, null, 2),
  );
});
