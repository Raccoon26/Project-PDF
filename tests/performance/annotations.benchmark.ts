import { expect, test, type Worker } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { cpus, totalmem } from 'node:os';
import { PDFDocument, PDFHexString } from 'pdf-lib';

test('DEV-09 annotation latency, local PDF output and resource release', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(180_000);
  const cdp = await page.context().newCDPSession(page);
  const system = await browser.newBrowserCDPSession();
  await cdp.send('Performance.enable');
  const workers = new Set<Worker>();
  page.on('worker', (worker) => {
    workers.add(worker);
    worker.on('close', () => workers.delete(worker));
  });
  await page.addInitScript(() => {
    const urls = new Set<string>();
    const create = URL.createObjectURL.bind(URL);
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      const url = create(blob);
      urls.add(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      urls.delete(url);
      revoke(url);
    };
    Object.assign(window, { annotationBenchmarkUrls: urls });
  });
  const sample = async () => {
    const metrics = (await cdp.send('Performance.getMetrics')).metrics;
    const processes = (await system.send('SystemInfo.getProcessInfo'))
      .processInfo;
    const ids = processes.map((p) => p.id).filter(Number.isInteger);
    const memory =
      process.platform === 'win32' && ids.length
        ? Number(
            execFileSync(
              'powershell.exe',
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
    return {
      heapBytes: metrics.find((m) => m.name === 'JSHeapUsedSize')?.value,
      rendererTaskSeconds: metrics.find((m) => m.name === 'TaskDuration')
        ?.value,
      browserCpuSeconds: processes.reduce((sum, p) => sum + p.cpuTime, 0),
      summedWorkingSetBytes: memory,
      workers: workers.size,
      canvases: await page.locator('canvas').count(),
    };
  };
  const tool = (name: string) =>
    page.getByRole('button', { name, exact: true });
  const results = [];
  await page.goto('/en/');
  const input = page.locator('input[type=file]');
  for (const scenario of [
    { pages: 1, notes: 0, concentrated: false },
    { pages: 100, notes: 350, concentrated: true },
    { pages: 1000, notes: 1200, concentrated: false },
  ]) {
    const pdf = await PDFDocument.create();
    for (let i = 0; i < scenario.pages; i++) {
      const p = pdf.addPage([595, 842]);
      p.drawText(`Synthetic annotation benchmark page ${i + 1}`, {
        x: 72,
        y: 760,
      });
    }
    for (let i = 0; i < scenario.notes; i++) {
      const p = pdf.getPage(scenario.concentrated ? 0 : i % scenario.pages);
      const x = 50 + (i % 24) * 14,
        y = 420 + (i % 12) * 12;
      p.node.addAnnot(
        pdf.context.register(
          pdf.context.obj({
            Type: 'Annot',
            Subtype: 'Text',
            Rect: [x, y, x + 13, y + 13],
            P: p.ref,
            Contents: PDFHexString.fromText(`Synthetic ${i}`),
          }),
        ),
      );
    }
    const original = Buffer.from(await pdf.save());
    const before = await sample();
    const started = performance.now();
    await input.setInputFiles({
      name: 'synthetic.pdf',
      mimeType: 'application/pdf',
      buffer: original,
    });
    await expect(tool('Save a copy')).toBeEnabled({ timeout: 20_000 });
    await expect(
      page.locator('.pdf-page[data-page="1"] [data-render-state=ready]'),
    ).toBeVisible();
    const readyMs = performance.now() - started;
    await tool('Annotations').click();
    await tool('Freehand ink').click();
    const surface = page.locator(
      '.pdf-page[data-page="1"] .annotation-surface',
    );
    const bounds = (await surface.boundingBox())!;
    const latency = [];
    for (let i = 0; i < 8; i++) {
      const y = bounds.y + 85 + i * 5;
      await page.mouse.move(bounds.x + 70, y);
      await page.mouse.down();
      await page.mouse.move(bounds.x + 150, y + 10, { steps: 4 });
      const committed = performance.now();
      await page.mouse.up();
      await expect(surface.locator('.annotation-mark')).toHaveCount(
        (scenario.concentrated
          ? scenario.notes
          : Math.ceil(scenario.notes / scenario.pages)) +
          i +
          1,
      );
      latency.push(performance.now() - committed);
    }
    await tool('Undo').click();
    await tool('Redo').click();
    await tool('Zoom in').click();
    if (scenario.pages > 1) await tool('Last page').click();
    await expect(
      page.locator(
        `.pdf-page[data-page="${scenario.pages}"] [data-render-state=ready]`,
      ),
    ).toBeVisible();
    const loaded = await sample();
    const exportStarted = performance.now();
    const pending = page.waitForEvent('download');
    await tool('Save a copy').click();
    const path = (await (await pending).path())!;
    const saveMs = performance.now() - exportStarted;
    const output = await readFile(path);
    execFileSync('qpdf', ['--check', path]);
    const reopenStarted = performance.now();
    await input.setInputFiles({
      name: 'annotated.pdf',
      mimeType: 'application/pdf',
      buffer: output,
    });
    await expect(tool('Save a copy')).toBeEnabled({ timeout: 20_000 });
    const reopenMs = performance.now() - reopenStarted;
    await tool('Close document').click();
    await expect.poll(() => workers.size).toBe(0);
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (window as Window & { annotationBenchmarkUrls?: Set<string> })
              .annotationBenchmarkUrls?.size,
        ),
      )
      .toBe(0);
    results.push({
      ...scenario,
      readyMs,
      saveMs,
      reopenMs,
      inkCommitMs: latency,
      originalBytes: original.length,
      outputBytes: output.length,
      before,
      loaded,
      closed: await sample(),
    });
    expect(readyMs).toBeLessThan(20_000);
    expect(saveMs).toBeLessThan(20_000);
    expect(Math.max(...latency)).toBeLessThan(1000);
  }
  const report = {
    platform: process.platform,
    cpu: cpus()[0]?.model,
    ramBytes: totalmem(),
    results,
  };
  await writeFile(
    info.outputPath('annotations-benchmark.json'),
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report));
});
