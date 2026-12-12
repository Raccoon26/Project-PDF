import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { readFile, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { execFileSync } from 'node:child_process';

function workingSet(pids: readonly number[]) {
  if (process.platform !== 'win32' || !pids.length) return null;
  const ids = pids.filter((id) => Number.isSafeInteger(id) && id > 0);
  if (!ids.length) return null;
  const output = execFileSync(
    'pwsh.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `(Get-Process -Id ${ids.join(',')} -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum`,
    ],
    { encoding: 'utf8', windowsHide: true },
  );
  return Number(output.trim());
}

async function fixture(pages: number, fields: number) {
  const document = await PDFDocument.create();
  const form = document.getForm();
  for (let i = 0; i < pages; i++) document.addPage([420, 595]);
  for (let i = 0; i < fields; i++) {
    const page = document.getPage(i % pages);
    const slot = Math.floor(i / pages);
    form.createTextField(`request.field${i + 1}`).addToPage(page, {
      x: 20 + (slot % 5) * 75,
      y: 550 - Math.floor(slot / 5) * 25,
      width: 72,
      height: 18,
      borderWidth: 0.5,
    });
  }
  return Buffer.from(await document.save({ updateFieldAppearances: false }));
}

test('measure local AcroForm virtual rendering, editing and saved output', async ({
  page,
  browser,
}, info) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.addInitScript(() => {
    const urls = new Set<string>();
    const create = URL.createObjectURL;
    const revoke = URL.revokeObjectURL;
    URL.createObjectURL = (blob) => {
      const url = create(blob);
      urls.add(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      urls.delete(url);
      revoke(url);
    };
    document.addEventListener('DOMContentLoaded', () => {
      Object.defineProperty(document.documentElement, 'formBenchmarkLiveUrls', {
        get: () => urls.size,
      });
    });
  });
  const cdp = await page.context().newCDPSession(page);
  const devtools = await browser.newBrowserCDPSession();
  await cdp.send('Performance.enable');
  const control = (id: string) => page.locator(`[data-control="${id}"]`);
  const input = page.locator('.viewer input[type=file]').first();
  const external = new Set<string>();
  page.on('request', (request) => {
    const resource = new URL(request.url());
    if (
      resource.protocol.startsWith('http') &&
      resource.host !== '127.0.0.1:4321'
    )
      external.add(resource.origin);
  });
  const samples = [];
  const processes = () => devtools.send('SystemInfo.getProcessInfo');
  const heap = async () => {
    const result = await cdp.send('Performance.getMetrics');
    return Object.fromEntries(
      result.metrics
        .filter(({ name }) =>
          [
            'JSHeapUsedSize',
            'JSHeapTotalSize',
            'TaskDuration',
            'LayoutCount',
          ].includes(name),
        )
        .map(({ name, value }) => [name, value]),
    );
  };
  for (const [pages, fields] of [
    [1, 100],
    [100, 100],
    [1000, 1000],
  ] as const) {
    const source = await fixture(pages, fields);
    for (const rate of [1, 4]) {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      await page.goto('/en/');
      await cdp.send('Emulation.setCPUThrottlingRate', { rate });
      const before = await processes();
      const start = performance.now();
      await input.setInputFiles({
        name: 'forms-benchmark.pdf',
        mimeType: 'application/pdf',
        buffer: source,
      });
      await expect(control('forms.open')).toBeEnabled({ timeout: 40_000 });
      const ready = performance.now();
      const feedback = await control('forms.open').evaluate(async (button) => {
        const element = button as HTMLButtonElement;
        const durations = [];
        for (let i = 0; i < 12; i++) {
          const expanded =
            element.getAttribute('aria-expanded') === 'true' ? 'false' : 'true';
          const start = window.performance.now();
          element.click();
          do {
            await new Promise<void>((done) =>
              requestAnimationFrame(() => done()),
            );
          } while (
            element.getAttribute('aria-expanded') !== expanded &&
            window.performance.now() - start < 1000
          );
          if (element.getAttribute('aria-expanded') !== expanded)
            throw new Error('Form disclosure did not respond.');
          durations.push(window.performance.now() - start);
        }
        return durations;
      });
      await expect(page.locator('.form-tools')).toHaveCount(0);
      const formStart = performance.now();
      await control('forms.open').click();
      await expect(control('forms.fill.text').first()).toBeVisible();
      const opened = performance.now();
      const mounted = await control('forms.fill.text').count();
      if (pages > 1) expect(mounted).toBeLessThan(fields);
      const area = await page.locator('.pdf-viewport').boundingBox();
      const canvases = await page.locator('.pdf-page canvas').count();
      const editing = control('forms.fill.text').first();
      const editStart = performance.now();
      await editing.fill('CJK 東京 서울');
      await editing.press('Enter');
      await expect(editing).toHaveValue('CJK 東京 서울');
      const edited = performance.now();
      const pending = page.waitForEvent('download', { timeout: 40_000 });
      await control('document.save').click();
      const result = await pending;
      const output = info.outputPath(`forms-${pages}-${fields}-cpu${rate}.pdf`);
      await result.saveAs(output);
      const saved = performance.now();
      const bytes = await readFile(output);
      const renderer = await heap();
      const after = await processes();
      const workingSetBytes = workingSet(after.processInfo.map(({ id }) => id));
      const workersBeforeClose = page.workers().length;
      await page
        .getByRole('button', { name: 'Close document', exact: true })
        .click();
      await expect(page.locator('.pdf-page canvas')).toHaveCount(0);
      await expect.poll(() => page.workers().length).toBe(0);
      await expect
        .poll(() =>
          page
            .locator('html')
            .evaluate(
              (element) =>
                Reflect.get(element, 'formBenchmarkLiveUrls') as number,
            ),
        )
        .toBe(0);
      const reopenStart = performance.now();
      await input.setInputFiles({
        name: 'form-reopen.pdf',
        mimeType: 'application/pdf',
        buffer: bytes,
      });
      await expect(control('forms.open')).toBeEnabled({ timeout: 40_000 });
      await control('forms.open').click();
      await expect(control('forms.fill.text').first()).toHaveValue(
        'CJK 東京 서울',
      );
      const reopened = performance.now();
      await page
        .getByRole('button', { name: 'Close document', exact: true })
        .click();
      await expect.poll(() => page.workers().length).toBe(0);
      samples.push({
        pages,
        fields,
        cpuThrottle: rate,
        sourceBytes: source.length,
        outputBytes: bytes.length,
        openMs: ready - start,
        formOpenMs: opened - formStart,
        inputActionMs: edited - editStart,
        saveMs: saved - edited,
        reopenMs: reopened - reopenStart,
        feedbackMs: feedback,
        mounted,
        canvases,
        documentHeightPx: area?.height,
        renderer,
        workingSetBytes,
        workersBeforeClose,
        workersAfterClose: page.workers().length,
        browserCpuSeconds: after.processInfo.reduce(
          (sum, proc) =>
            sum +
            Math.max(
              0,
              proc.cpuTime -
                (before.processInfo.find(({ id }) => id === proc.id)?.cpuTime ??
                  0),
            ),
          0,
        ),
      });
    }
  }
  expect([...external]).toEqual([]);
  await writeFile(
    info.outputPath('acroforms.json'),
    JSON.stringify({ samples, externalRequests: external.size }, null, 2),
  );
});

test('import, reset and flatten 1000 fields as bounded transactions', async ({
  page,
}, info) => {
  const buffer = await fixture(1000, 1000);
  const control = (id: string) => page.locator(`[data-control="${id}"]`);
  await page.goto('/en/');
  await page.locator('.viewer input[type=file]').first().setInputFiles({
    name: 'bulk-form.pdf',
    mimeType: 'application/pdf',
    buffer,
  });
  await control('forms.open').click();
  await control('forms.actions').click();
  const fields = Array.from({ length: 1000 }, (_, index) => ({
    name: `request.field${index + 1}`,
    kind: 'text',
    value: `Value ${index + 1}`,
  }));
  const file = page.waitForEvent('filechooser');
  await control('forms.data.import').click();
  const start = performance.now();
  await (
    await file
  ).setFiles({
    name: 'bulk-values.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({ format: 'pdfneko.form-values.v1', fields }),
    ),
  });
  await expect(page.getByRole('dialog')).toContainText('Fields affected 1000');
  await control('forms.confirm.apply').click();
  await expect(control('forms.fill.text').first()).toHaveValue('Value 1');
  const imported = performance.now();
  await control('forms.reset.all').click();
  await control('forms.confirm.apply').click();
  await expect(control('forms.fill.text').first()).toHaveValue('');
  const reset = performance.now();
  await control('history.undo').click();
  await expect(control('forms.fill.text').first()).toHaveValue('Value 1');
  await control('forms.mode.design').click();
  const flatten = performance.now();
  await control('forms.flatten.all').click();
  await expect(page.getByRole('dialog')).toContainText('Fields affected 1000');
  await control('forms.confirm.apply').click();
  await expect(control('forms.field.select')).toHaveCount(0);
  const pending = page.waitForEvent('download', { timeout: 45_000 });
  await control('document.save').click();
  const output = info.outputPath('bulk-flattened.pdf');
  await (await pending).saveAs(output);
  const saved = performance.now();
  const bytes = await readFile(output);
  execFileSync('qpdf', ['--check', output]);
  const document = await PDFDocument.load(bytes);
  expect(document.getPageCount()).toBe(1000);
  expect(document.getForm().getFields()).toHaveLength(0);
  await writeFile(
    info.outputPath('bulk-forms.json'),
    JSON.stringify(
      {
        inputFields: 1000,
        pages: 1000,
        inputBytes: buffer.length,
        outputBytes: bytes.length,
        importMs: imported - start,
        resetMs: reset - imported,
        flattenAndSaveMs: saved - flatten,
      },
      null,
      2,
    ),
  );
});
