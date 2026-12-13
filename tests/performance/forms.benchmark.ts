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
  const cpuOrder =
    process.env.PDFNEKO_BENCHMARK_FORM_CPU_ORDER === '4,1' ? [4, 1] : [1, 4];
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
    for (const rate of cpuOrder) {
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
        const renderedOnReady = document.querySelectorAll(
          '.pdf-page [data-render-state=ready]',
        ).length;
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
        return { durations, renderedOnReady };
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
        renderedOnReady: feedback.renderedOnReady,
        formOpenMs: opened - formStart,
        inputActionMs: edited - editStart,
        saveMs: saved - edited,
        reopenMs: reopened - reopenStart,
        feedbackMs: feedback.durations,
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

test('reorders and reparses a 1000-page form with a pending CJK edit', async ({
  page,
  browser,
}, info) => {
  const source = await fixture(1000, 1000);
  await page.setViewportSize({ width: 1366, height: 768 });
  const cdp = await page.context().newCDPSession(page);
  const devtools = await browser.newBrowserCDPSession();
  const processes = () => devtools.send('SystemInfo.getProcessInfo');
  const control = (id: string) => page.locator(`[data-control="${id}"]`);
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  const samples = [];
  for (const rate of [1, 4]) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.goto('/en/');
    const input = page.locator('.viewer input[type=file]').first();
    const before = await processes();
    const openStart = performance.now();
    await input.setInputFiles({
      name: 'structure.pdf',
      mimeType: 'application/pdf',
      buffer: source,
    });
    await expect(control('document.save')).toBeEnabled();
    await expect(
      page.locator('.pdf-page [data-render-state=ready]').first(),
    ).toBeVisible();
    const ready = performance.now();
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    const formStart = performance.now();
    await control('forms.open').click();
    const firstField = page.getByRole('textbox', {
      name: 'request.field1',
      exact: true,
    });
    await expect(firstField).toBeVisible();
    const filledMode = performance.now();
    await firstField.fill('構造 변경');
    await firstField.press('Enter');
    const filled = performance.now();
    await control('forms.mode.design').click();
    const widget = page
      .getByRole('button', { name: 'request.field1', exact: true })
      .first();
    await expect(widget).toBeVisible();
    const designMode = performance.now();
    await widget.click();
    await expect(widget).toHaveAttribute('aria-pressed', 'true');
    const selected = performance.now();
    await control('forms.open').click();
    await button('Page 1').click();
    const more = page.locator('.page-more summary');
    await more.click();
    await control('pages.move-before-input').fill('1001');
    const moveStart = performance.now();
    await control('pages.move-before').click();
    await expect(page.getByText('Pages moved.', { exact: true })).toBeVisible();
    const moved = performance.now();
    const pending = page.waitForEvent('download', { timeout: 45_000 });
    await control('document.save').click();
    const output = info.outputPath(`structure-${rate}.pdf`);
    await (await pending).saveAs(output);
    const saved = performance.now();
    const after = await processes();
    const bytes = await readFile(output);
    execFileSync('qpdf', ['--check', output]);
    const pdf = await PDFDocument.load(bytes);
    const savedPage = pdf.getPage(999);
    const nameField = pdf.getForm().getTextField('request.field1');
    expect(nameField.getText()).toBe('構造 변경');
    expect(nameField.acroField.getWidgets()[0]!.P()).toBe(savedPage.ref);
    expect(pdf.getForm().getFields()).toHaveLength(1000);
    await expect(control('document.save')).toBeEnabled({ timeout: 40_000 });
    await button('Close document').click();
    await expect.poll(() => page.workers().length).toBe(0);
    const reopenStart = performance.now();
    await input.setInputFiles({
      name: 'structured-result.pdf',
      mimeType: 'application/pdf',
      buffer: bytes,
    });
    await expect(control('document.save')).toBeEnabled({ timeout: 40_000 });
    await expect(
      page.locator('.pdf-page [data-render-state=ready]').first(),
    ).toBeVisible();
    const reopened = performance.now();
    await button('Close document').click();
    await expect.poll(() => page.workers().length).toBe(0);
    await expect(page.locator('.pdf-page canvas')).toHaveCount(0);
    samples.push({
      rate,
      openMs: ready - openStart,
      fillModeMs: filledMode - formStart,
      editMs: filled - filledMode,
      designModeMs: designMode - filled,
      fieldSelectionMs: selected - designMode,
      reorderMs: moved - moveStart,
      saveMs: saved - moved,
      reopenMs: reopened - reopenStart,
      sourceBytes: source.length,
      outputBytes: bytes.length,
      workingSetBytes: workingSet(after.processInfo.map(({ id }) => id)),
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
  await writeFile(
    info.outputPath('form-structure.json'),
    JSON.stringify({ browser: browser.version(), samples }, null, 2),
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

test('repeated copies are immediately editable in a 1000-page form', async ({
  page,
  browser,
}, info) => {
  const source = await fixture(1000, 1000);
  await page.setViewportSize({ width: 1366, height: 768 });
  const cdp = await browser.newBrowserCDPSession();
  const before = await cdp.send('SystemInfo.getProcessInfo');
  const control = (id: string) => page.locator(`[data-control="${id}"]`);
  await page.goto('/en/');
  await page.locator('.viewer input[type=file]').first().setInputFiles({
    name: 'large-copy-source.pdf',
    mimeType: 'application/pdf',
    buffer: source,
  });
  await expect(control('document.save')).toBeEnabled({ timeout: 40_000 });
  await control('forms.open').click();
  const original = page.locator(
    '.pdf-page[data-page="1"] [data-control="forms.fill.text"]',
  );
  const copy = page.locator(
    '.pdf-page[data-page="2"] [data-control="forms.fill.text"]',
  );
  const values = ['複製 One', '복제 Two', 'Third 日本語'];
  const copies = [];
  for (const value of values) {
    await page.getByRole('button', { name: 'Page 1', exact: true }).click();
    const start = performance.now();
    await control('pages.duplicate').click();
    await expect(copy).toHaveValue('');
    const visible = performance.now();
    await copy.fill(value);
    await copy.press('Enter');
    const edited = performance.now();
    await expect(original).toHaveValue('');
    copies.push({ visibleMs: visible - start, editMs: edited - visible });
  }
  const start = performance.now();
  const pending = page.waitForEvent('download', { timeout: 45_000 });
  await control('document.save').click();
  const output = info.outputPath('large-form-copies.pdf');
  await (await pending).saveAs(output);
  const saveMs = performance.now() - start;
  const after = await cdp.send('SystemInfo.getProcessInfo');
  const bytes = await readFile(output);
  execFileSync('qpdf', ['--check', output]);
  const document = await PDFDocument.load(bytes);
  expect(document.getPageCount()).toBe(1003);
  const fields = document.getForm().getFields();
  expect(fields).toHaveLength(1003);
  const cloned = fields.filter((field) =>
    /^PDFNekoCopy\d+\.request\.field1$/u.test(field.getName()),
  );
  expect(
    cloned
      .map((field) =>
        document.getForm().getTextField(field.getName()).getText(),
      )
      .sort(),
  ).toEqual([...values].sort());
  await page
    .getByRole('button', { name: 'Close document', exact: true })
    .click();
  await expect.poll(() => page.workers().length).toBe(0);
  await expect(page.locator('.pdf-page canvas')).toHaveCount(0);
  await writeFile(
    info.outputPath('form-copy-timings.json'),
    JSON.stringify(
      {
        copies,
        saveMs,
        pages: 1003,
        fields: 1003,
        outputBytes: bytes.length,
        workingSetBytes: workingSet(after.processInfo.map(({ id }) => id)),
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
      },
      null,
      2,
    ),
  );
});
