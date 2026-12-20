import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';

const {
  PDFNEKO_DEV_ROOT: dev,
  PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH: executablePath,
} = process.env;
assert.ok(dev);
const preflight = process.argv.includes('--preflight');
const shadowOnly = process.argv.includes('--shadow-only');
assert.ok(!(preflight && shadowOnly));
const name = process.env.PDFNEKO_OCR_BENCHMARK_NAME;
if (name)
  assert.match(name, /^(dev24|beta04)-ocr-(baseline|candidate)(-repeat)?$/u);
const directory = join(
  dev,
  'benchmarks',
  name ?? (preflight ? 'dev23-ocr-preflight' : 'dev23-ocr'),
);
await mkdir(directory, { recursive: true });
const origin = 'http://127.0.0.1:4430';
const run = promisify(execFile);
const cases = [
  ...[1, 10, 100, 1000].map((total) => ({
    total,
    first: total === 1000 ? 991 : 1,
    last: total,
    source: join(dev, 'benchmarks', 'dev20-ocr', `pages-${total}.pdf`),
    model: 'eng',
    query: 'Invoice 2048',
  })),
  {
    total: 100,
    first: 1,
    last: 100,
    source: join(dev, 'benchmarks', 'dev22-ocr', 'shadow-100.pdf'),
    model: 'jpn',
    query: '合計金額',
    referenceQuery: '書',
  },
];
const prior = shadowOnly
  ? JSON.parse(await readFile(join(directory, 'performance.json'), 'utf8'))
  : { results: [], externalRequests: [] };
const results = prior.results.filter(
  (result) => !shadowOnly || result.model !== 'jpn',
);
if (shadowOnly) assert.equal(results.length, 4);
const external = new Set(prior.externalRequests);
const tool = (page, id) => page.locator(`[data-control="${id}"]`);
async function resources(browserCdp, renderer) {
  const { processInfo } = await browserCdp.send('SystemInfo.getProcessInfo');
  const ids = processInfo.map((p) => p.id).filter(Number.isSafeInteger);
  const { stdout } = await run(
    'pwsh.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `@(Get-Process -Id ${ids.join(',')} -ErrorAction SilentlyContinue | Select-Object Id,WorkingSet64,PrivateMemorySize64) | ConvertTo-Json -Compress`,
    ],
    { windowsHide: true },
  );
  const rows = [JSON.parse(stdout)].flat();
  const heap = await renderer.send('Runtime.getHeapUsage');
  return {
    cpuMs: processInfo.reduce((sum, p) => sum + p.cpuTime * 1000, 0),
    workingSet: rows.reduce((sum, p) => sum + p.WorkingSet64, 0),
    privateBytes: rows.reduce((sum, p) => sum + p.PrivateMemorySize64, 0),
    heap: heap.usedSize,
    backingStorage: heap.backingStorageSize ?? null,
    embedderHeap: heap.embedderHeapUsedSize ?? null,
  };
}
async function observeFeedback(page, controlId, stateSelector) {
  await tool(page, controlId).evaluate((button, selector) => {
    globalThis.dev23ActionFeedback = new Promise((resolve) =>
      button.addEventListener(
        'click',
        () => {
          const start = globalThis.performance.now();
          const frame = () => {
            const elapsed = globalThis.performance.now() - start;
            if (globalThis.document.querySelector(selector) || elapsed > 3000)
              resolve(elapsed);
            else globalThis.requestAnimationFrame(frame);
          };
          globalThis.requestAnimationFrame(frame);
        },
        { once: true },
      ),
    );
  }, stateSelector);
}
async function feedback(page) {
  const toggle = tool(page, 'view.thumbnails');
  const times = [];
  for (let i = 0; i < 14; i++) {
    await toggle.evaluate((button) => {
      globalThis.dev23Feedback = new Promise((resolve) =>
        button.addEventListener(
          'click',
          () => {
            const before = button.getAttribute('aria-pressed'),
              t = globalThis.performance.now();
            function frame() {
              const elapsed = globalThis.performance.now() - t;
              if (
                button.getAttribute('aria-pressed') !== before ||
                elapsed > 3000
              )
                resolve(elapsed);
              else globalThis.requestAnimationFrame(frame);
            }
            globalThis.requestAnimationFrame(frame);
          },
          { once: true },
        ),
      );
    });
    await toggle.click();
    times.push(await page.evaluate(() => globalThis.dev23Feedback));
  }
  return times;
}
for (const entry of preflight
  ? cases.slice(0, 1)
  : shadowOnly
    ? cases.slice(-1)
    : cases) {
  const browser = await chromium.launch({ executablePath });
  try {
    const page = await browser.newPage({
      viewport: { width: 1366, height: 768 },
    });
    const browserCdp = await browser.newBrowserCDPSession();
    const renderer = await page.context().newCDPSession(page);
    page.on('request', (request) => {
      if (
        !request.url().startsWith(origin + '/') &&
        /^https?:/.test(request.url())
      )
        external.add(new URL(request.url()).origin);
    });
    await page.addInitScript(() => {
      const create = URL.createObjectURL.bind(URL),
        revoke = URL.revokeObjectURL.bind(URL);
      globalThis.dev23Urls = new Set();
      URL.createObjectURL = (blob) => {
        const url = create(blob);
        globalThis.dev23Urls.add(url);
        return url;
      };
      URL.revokeObjectURL = (url) => {
        globalThis.dev23Urls.delete(url);
        revoke(url);
      };
    });
    await page.goto(origin + '/en/');
    const open = async (path) => {
      await page
        .locator('input[accept=".pdf,application/pdf"]')
        .setInputFiles(path);
      await expect(
        page.locator(
          '.pdf-page[data-page="1"] .canvas-surface[data-render-state=ready]',
        ),
      ).toBeVisible({ timeout: 45000 });
    };
    await open(entry.source);
    const idle = entry.total === 100 ? await feedback(page) : [];
    await tool(page, 'ocr.open').click();
    await tool(page, 'ocr.language').selectOption(entry.model);
    await tool(page, 'ocr.scope').selectOption('range');
    await tool(page, 'ocr.range-start').fill(String(entry.first));
    await tool(page, 'ocr.range-end').fill(String(entry.last));
    let cancelMs;
    if (entry.total === 10) {
      await tool(page, 'ocr.start').click();
      const t = globalThis.performance.now();
      await tool(page, 'ocr.cancel').click();
      await expect(page.locator('[data-ocr-stage="cancelled"]')).toBeVisible();
      cancelMs = globalThis.performance.now() - t;
    }
    const before = await resources(browserCdp, renderer);
    const samples = [];
    let active = true;
    const sampler = (async () => {
      while (active) {
        await new Promise((resolve) => globalThis.setTimeout(resolve, 1200));
        if (active)
          samples.push({
            ...(await resources(browserCdp, renderer)),
            workers: page.workers().length,
            canvases: await page.locator('canvas').count(),
            urls: await page.evaluate(() => globalThis.dev23Urls.size),
            canvasPixels: await page.evaluate(() =>
              [...globalThis.document.querySelectorAll('canvas')].reduce(
                (sum, canvas) => sum + canvas.width * canvas.height,
                0,
              ),
            ),
            fontFaces: await page.evaluate(
              () => globalThis.document.fonts.size,
            ),
          });
      }
    })();
    let ocrMs,
      saveMs,
      savePhases,
      during,
      startFeedbackMs,
      saveFeedbackMs,
      reviewedPreview;
    const destination = join(
      directory,
      `${entry.model}-${entry.total}-${entry.first}-${entry.last}.pdf`,
    );
    try {
      await observeFeedback(
        page,
        'ocr.start',
        '[data-ocr-stage="preparing"], [data-ocr-stage="optimizing"], [data-ocr-stage="initializing"], [data-ocr-stage="recognizing"]',
      );
      const start = globalThis.performance.now();
      await tool(page, 'ocr.start').click();
      startFeedbackMs = await page.evaluate(
        () => globalThis.dev23ActionFeedback,
      );
      during = entry.total === 100 ? await feedback(page) : [];
      await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
        timeout: 480_000,
      });
      ocrMs = globalThis.performance.now() - start;
      await expect(
        page.getByText(
          `Pages ready for searchable output: ${entry.last - entry.first + 1}. Excluded or incomplete: 0.`,
          { exact: true },
        ),
      ).toBeVisible();
      await expect(tool(page, 'ocr.save-searchable')).toBeEnabled();
      reviewedPreview = await tool(page, 'ocr.preview').inputValue();
      await page.evaluate(() => {
        globalThis.dev23Save = [];
        const panel = globalThis.document.querySelector('.ocr-panel');
        new globalThis.MutationObserver(() => {
          const progress = panel.querySelector(
            '[data-control="ocr.save-progress"]',
          );
          const value = progress?.value;
          if (
            value !== undefined &&
            globalThis.dev23Save.at(-1)?.value !== value
          )
            globalThis.dev23Save.push({
              value,
              time: globalThis.performance.now(),
            });
        }).observe(panel, { attributes: true, subtree: true, childList: true });
      });
      await observeFeedback(
        page,
        'ocr.save-searchable',
        '[data-control="ocr.save-progress"]',
      );
      const startSave = globalThis.performance.now(),
        download = page.waitForEvent('download', { timeout: 180_000 });
      await tool(page, 'ocr.save-searchable').click();
      saveFeedbackMs = await page.evaluate(
        () => globalThis.dev23ActionFeedback,
      );
      await (await download).saveAs(destination);
      saveMs = globalThis.performance.now() - startSave;
      const phases = await page.evaluate(() => globalThis.dev23Save);
      const first = phases[0]?.time ?? 0;
      savePhases = phases.map((p) => ({ value: p.value, ms: p.time - first }));
    } finally {
      active = false;
      await sampler;
    }
    const verification = globalThis.performance.now();
    await run('qpdf', ['--check', destination], { windowsHide: true });
    const { stdout } = await run(
      'pdftotext',
      ['-f', String(entry.first), '-l', String(entry.last), destination, '-'],
      { encoding: 'utf8', windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
    );
    assert.ok(stdout.trim());
    if (entry.referenceQuery) {
      const first = await run(
        'pdftotext',
        [
          '-f',
          String(entry.first),
          '-l',
          String(entry.first),
          '-enc',
          'UTF-8',
          destination,
          '-',
        ],
        { encoding: 'utf8', windowsHide: true },
      );
      assert.equal(
        first.stdout.replace(/\s/gu, ''),
        reviewedPreview.replace(/\s/gu, ''),
      );
    }
    const verificationMs = globalThis.performance.now() - verification;
    const closeStart = globalThis.performance.now();
    await tool(page, 'document.close').click();
    await expect.poll(() => page.workers().length).toBe(0);
    await expect
      .poll(() => page.evaluate(() => globalThis.dev23Urls.size))
      .toBe(0);
    const cleanupMs = globalThis.performance.now() - closeStart;
    const afterClose = await resources(browserCdp, renderer);
    const cleanup = {
      workers: page.workers().length,
      canvases: await page.locator('.pdf-page canvas').count(),
      urls: await page.evaluate(() => globalThis.dev23Urls.size),
    };
    assert.deepEqual(cleanup, { workers: 0, canvases: 0, urls: 0 });
    await open(destination);
    const searchStart = globalThis.performance.now();
    await page
      .getByRole('button', { name: 'Search document', exact: true })
      .click();
    let referenceFound, referenceSearchMs;
    if (entry.referenceQuery) {
      referenceFound = stdout.includes(entry.referenceQuery);
      await page
        .getByRole('searchbox', { name: 'Find text' })
        .fill(entry.referenceQuery);
      await expect(
        page.getByRole('status', { name: 'Search results' }),
      ).toContainText(referenceFound ? 'Search complete' : 'No matches.', {
        timeout: 90_000,
      });
      referenceSearchMs = globalThis.performance.now() - searchStart;
    }
    const positiveSearchStart = entry.referenceQuery
      ? globalThis.performance.now()
      : searchStart;
    await page.getByRole('searchbox', { name: 'Find text' }).fill(entry.query);
    await expect(
      page.getByRole('status', { name: 'Search results' }),
    ).toContainText('Search complete', { timeout: 90_000 });
    const searchMs = globalThis.performance.now() - positiveSearchStart;
    await expect(page.locator('.text-match.active').first()).toBeVisible({
      timeout: 30000,
    });
    const result = {
      ...entry,
      browser: browser.version(),
      ocrMs,
      saveMs,
      startFeedbackMs,
      saveFeedbackMs,
      savePhases,
      verificationMs,
      searchMs,
      referenceFound,
      referenceSearchMs,
      cancelMs,
      idle,
      during,
      before,
      afterClose,
      cleanup,
      cleanupMs,
      samples,
      sourceBytes: (await stat(entry.source)).size,
      outputBytes: (await stat(destination)).size,
    };
    results.push(result);
    console.log(
      `${entry.model} ${entry.total} pages / ${entry.last - entry.first + 1} recognized: OCR ${Math.round(ocrMs)} ms, save ${Math.round(saveMs)} ms`,
    );
    await writeFile(
      join(directory, 'performance.json'),
      JSON.stringify({ results, externalRequests: [...external] }, null, 2),
    );
  } finally {
    await browser.close();
  }
}
assert.equal(external.size, 0);
