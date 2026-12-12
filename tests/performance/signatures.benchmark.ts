import { execFileSync } from 'node:child_process';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { cpus, totalmem } from 'node:os';
import { expect, test, type Worker } from '@playwright/test';
import { PDFDict, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';

test('visual signatures and offline digital inspection at sustained page counts', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(180_000);
  const workers = new Set<Worker>();
  let peak = 0;
  page.on('worker', (worker) => {
    workers.add(worker);
    peak = Math.max(peak, workers.size);
    worker.on('close', () => workers.delete(worker));
  });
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
    Reflect.set(window, 'signatureUrls', urls);
  });
  const cdp = await page.context().newCDPSession(page);
  const system = await browser.newBrowserCDPSession();
  await cdp.send('Performance.enable');
  async function sample() {
    const { processInfo } = await system.send('SystemInfo.getProcessInfo');
    const ids = processInfo.map((p) => p.id).filter(Number.isInteger);
    const workingSet =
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
    const { metrics } = await cdp.send('Performance.getMetrics');
    return {
      workingSet,
      heap: metrics.find(({ name }) => name === 'JSHeapUsedSize')?.value,
      cpu: processInfo.reduce((sum, item) => sum + item.cpuTime, 0),
      canvases: await page.locator('canvas').count(),
    };
  }
  await page.goto('/en/');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  const input = page.locator('input[type="file"]').first();
  const panel = page.getByRole('complementary', { name: 'Visual signatures' });
  const selector = panel.getByRole('combobox', {
    name: 'Visual signatures',
    exact: true,
  });
  const add = () =>
    panel.getByRole('button', { name: 'Add signature', exact: true }).click();
  const apply = () =>
    panel.getByRole('button', { name: 'Apply signature', exact: true }).click();
  const cleanup = async () => {
    await button('Close document').click();
    await expect.poll(() => workers.size).toBe(0);
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(
          () => (Reflect.get(window, 'signatureUrls') as Set<string>).size,
        ),
      )
      .toBe(0);
  };
  const sourceImage = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 2500;
    canvas.height = 1600;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#da4865';
    context.globalAlpha = 0.65;
    context.beginPath();
    context.ellipse(1250, 800, 850, 580, 0, 0, 2 * Math.PI);
    context.strokeStyle = '#da4865';
    context.lineWidth = 60;
    context.stroke();
    context.fillRect(800, 680, 900, 150);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((value) =>
        value ? resolve(value) : reject(new Error('PNG encoding')),
      ),
    );
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  });
  const results = [];
  for (const count of [1, 100, 1000]) {
    const source = `tests/fixtures/generated/pages-${count}.pdf`;
    peak = 0;
    const idle = await sample();
    const opening = performance.now();
    await expect(input).toBeEnabled();
    await input.setInputFiles(source);
    await expect(button('Visual signatures')).toBeEnabled({ timeout: 20000 });
    await expect(
      page.locator('.pdf-page[data-page="1"] [data-render-state="ready"]'),
    ).toBeVisible();
    const openMs = performance.now() - opening;
    await button('Visual signatures').click();
    await selector.selectOption('handwriting');
    await add();
    const pad = panel.getByRole('img', { name: 'Signature drawing area' });
    await pad.scrollIntoViewIfNeeded();
    const bounds = (await pad.boundingBox())!;
    const drawing = performance.now();
    await page.mouse.move(bounds.x + 24, bounds.y + 20);
    await page.mouse.down();
    await page.mouse.move(bounds.x + 68, bounds.y + 57, { steps: 5 });
    await page.mouse.move(bounds.x + 127, bounds.y + 28, { steps: 5 });
    await page.mouse.up();
    await expect(
      page.locator('.pdf-page[data-page="1"] .decoration-drag'),
    ).toBeVisible();
    const strokeMs = performance.now() - drawing;
    const confirmation = performance.now();
    await apply();
    const list = panel.getByRole('list', { name: 'Signatures in this PDF' });
    await expect(list.getByRole('listitem')).toHaveCount(1);
    const confirmMs = performance.now() - confirmation;
    await selector.selectOption('stamp');
    await add();
    const importing = performance.now();
    await panel
      .getByLabel('Choose a signature image', { exact: true })
      .setInputFiles({
        name: 'synthetic-seal.png',
        mimeType: 'image/png',
        buffer: Buffer.from(sourceImage),
      });
    await expect(
      panel.getByLabel('Image crop (%) · Left', { exact: true }),
    ).toBeVisible();
    const imageMs = performance.now() - importing;
    await panel.getByText('Local signature library', { exact: true }).click();
    await panel.getByLabel('Name in library').fill('Benchmark seal');
    await panel
      .getByRole('button', {
        name: 'Save signature to this device',
        exact: true,
      })
      .click();
    const library = panel.getByRole('list', {
      name: 'Local signature library',
    });
    await expect(library.getByRole('listitem')).toHaveCount(1);
    await panel.getByRole('button', { name: 'Cancel', exact: true }).click();
    await library
      .getByRole('button', { name: 'Reuse signature', exact: true })
      .click();
    await panel.getByRole('button', { name: 'Apply to', exact: true }).click();
    await panel.getByLabel('Apply to', { exact: true }).selectOption('all');
    const batch = performance.now();
    await apply();
    await expect(list.getByRole('listitem')).toHaveCount(2);
    const batchMs = performance.now() - batch;
    await library
      .getByRole('button', { name: 'Delete saved signature', exact: true })
      .click();
    await expect(library).toHaveCount(0);
    await panel.getByRole('button', { name: 'Close decorations' }).click();
    if (count === 1000) {
      await button('Save a copy').click();
      await button('Cancel export').click();
      await expect(button('Save a copy')).toBeEnabled();
    }
    const active = await sample();
    const started = performance.now();
    const download = page.waitForEvent('download');
    await button('Save a copy').click();
    const output = info.outputPath(`visual-signatures-${count}.pdf`);
    await (await download).saveAs(output);
    const saveMs = performance.now() - started;
    execFileSync('qpdf', ['--check', output]);
    const pdf = await PDFDocument.load(await readFile(output));
    expect(pdf.getPageCount()).toBe(count);
    const objects = pdf.context
      .enumerateIndirectObjects()
      .map(([, o]) => (o instanceof PDFRawStream ? o.dict : o));
    expect(
      objects.filter(
        (o) =>
          o instanceof PDFDict &&
          o.get(PDFName.of('Subtype')) === PDFName.of('Image'),
      ),
    ).toHaveLength(2);
    const reopening = performance.now();
    await input.setInputFiles(output);
    await expect(button('Visual signatures')).toBeEnabled();
    const reopenMs = performance.now() - reopening;
    await cleanup();
    results.push({
      pages: count,
      openMs,
      strokeMs,
      confirmMs,
      imageMs,
      batchMs,
      saveMs,
      reopenMs,
      idle,
      active,
      closed: await sample(),
      inputBytes: (await stat(source)).size,
      outputBytes: (await stat(output)).size,
      peakWorkers: peak,
    });
  }
  const verification = [];
  const fixtures = [
    { file: 'tests/fixtures/source/signatures/multiple.pdf', count: 2 },
    ...(process.env.PDFNEKO_LARGE_SIGNED_SAMPLE
      ? [{ file: process.env.PDFNEKO_LARGE_SIGNED_SAMPLE, count: 1 }]
      : []),
  ];
  for (const fixture of fixtures) {
    const start = performance.now();
    await input.setInputFiles(fixture.file);
    await page.getByText('Digital signature details', { exact: false }).click();
    await expect(
      page.getByText('The signature matches the covered bytes.', {
        exact: false,
      }),
    ).toHaveCount(fixture.count);
    verification.push({
      bytes: (await stat(fixture.file)).size,
      signatures: fixture.count,
      inspectionMs: performance.now() - start,
    });
    await cleanup();
  }
  await writeFile(
    info.outputPath('signature-benchmark.json'),
    JSON.stringify(
      { cpu: cpus()[0]?.model, ram: totalmem(), results, verification },
      null,
      2,
    ),
  );
});
