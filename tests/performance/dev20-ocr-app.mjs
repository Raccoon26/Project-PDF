import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { chromium, expect } from '@playwright/test';
import { ocrTruth, scannedOcrPdf } from '../fixtures/ocr-fixture.ts';
import { multilingualSamples } from '../fixtures/multilingual-ocr-fixture.ts';

const {
  PDFNEKO_DEV_ROOT: dev,
  PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH: executablePath,
} = process.env;
assert.ok(dev);
const preprocessing = process.argv.includes('--preprocessing');
const multilingual = preprocessing || process.argv.includes('--multilingual');
const directory = join(
  dev,
  'benchmarks',
  multilingual ? 'dev21-ocr' : 'dev20-ocr',
);
const reportDirectory = preprocessing
  ? join(dev, 'benchmarks', 'dev22-ocr')
  : directory;
await mkdir(reportDirectory, { recursive: true });
const origin = process.env.PDFNEKO_OCR_BENCH_ORIGIN ?? 'http://127.0.0.1:4430';
const execute = promisify(execFile);
const now = () => globalThis.performance.now();
const select = (page, id) => page.locator(`[data-control="${id}"]`);
const profile = { viewport: { width: 1366, height: 768 }, executablePath };
const external = new Set();
const batches = [];
const feedback = [];
let browserVersion;

async function linePositionAccuracy(page) {
  return page.locator('[data-ocr-overlay="pdf"]').evaluate((overlay, lines) => {
    const { width, height } = overlay.viewBox.baseVal;
    const pixels = globalThis.document.createElement('canvas').getContext('2d');
    const fonts = [
      '36px Arial',
      '34px monospace',
      '31px Georgia',
      '21px Arial',
    ];
    return Array.from(overlay.querySelectorAll('rect'), (rect, index) => {
      if (index >= lines.length) return { unexpectedRegion: true };
      pixels.font = fonts[index];
      const metrics = pixels.measureText(lines[index]);
      const y = 90 + index * 75;
      const [x0, y0, x1, y1] = [
        55 - metrics.actualBoundingBoxLeft,
        y - metrics.actualBoundingBoxAscent,
        55 + metrics.actualBoundingBoxRight,
        y + metrics.actualBoundingBoxDescent,
      ];
      const x = (rect.x.baseVal.value * 940) / width;
      const top = (rect.y.baseVal.value * 450) / height;
      const w = (rect.width.baseVal.value * 940) / width;
      const h = (rect.height.baseVal.value * 450) / height;
      const intersection =
        Math.max(0, Math.min(x + w, x1) - Math.max(x, x0)) *
        Math.max(0, Math.min(top + h, y1) - Math.max(top, y0));
      return {
        line: index + 1,
        intersectionOverUnion:
          intersection / (w * h + (x1 - x0) * (y1 - y0) - intersection),
      };
    });
  }, ocrTruth);
}

async function resources(cdp) {
  const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
  const cpuMs = processInfo.reduce((sum, item) => sum + item.cpuTime * 1000, 0);
  let workingSetBytes;
  if (process.platform === 'win32') {
    const ids = processInfo.map(({ id }) => id).filter(Number.isSafeInteger);
    const { stdout } = await execute(
      'pwsh.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `(Get-Process -Id ${ids.join(',')} -ErrorAction SilentlyContinue | Measure-Object -Property WorkingSet64 -Sum).Sum`,
      ],
      { windowsHide: true },
    );
    workingSetBytes = Number(stdout.trim());
  }
  return { cpuMs, workingSetBytes };
}

async function toolbarFeedback(page, count) {
  const toggle = select(page, 'view.thumbnails');
  const samples = [];
  for (let index = 0; index < count; index++) {
    await toggle.evaluate((button) => {
      globalThis.dev20Feedback = new Promise((resolve) =>
        button.addEventListener(
          'click',
          () => {
            const started = globalThis.performance.now();
            const previous = button.getAttribute('aria-pressed');
            let selected;
            let twoFrames;
            let frames = 0;
            const next = () => {
              const elapsed = globalThis.performance.now() - started;
              if (
                selected === undefined &&
                button.getAttribute('aria-pressed') !== previous
              )
                selected = elapsed;
              if (++frames === 2) twoFrames = elapsed;
              if (twoFrames !== undefined && selected !== undefined)
                resolve({ selected, twoFrames });
              else if (elapsed > 3000)
                resolve({ selected: elapsed, twoFrames });
              else globalThis.requestAnimationFrame(next);
            };
            globalThis.requestAnimationFrame(next);
          },
          { once: true },
        ),
      );
    });
    await toggle.click();
    samples.push(await page.evaluate(() => globalThis.dev20Feedback));
  }
  return samples;
}

const englishBatches = [
  { total: 1, first: 1, last: 1 },
  { total: 10, first: 1, last: 10 },
  { total: 100, first: 1, last: 100 },
  { total: 1000, first: 991, last: 1000 },
];
const multilingualBatches = [1, 4].flatMap((cpuRate) =>
  multilingualSamples
    .filter(({ split }) => split === 'selection')
    .flatMap(({ id, models }) =>
      (preprocessing && cpuRate === 4
        ? ['eng', 'jpn', 'jpn_vert'].includes(models)
          ? [10, 100]
          : [10]
        : [1, 10, 100]
      ).map((total) => ({
        total,
        first: 1,
        last: total,
        input:
          models === 'eng'
            ? `../dev20-ocr/pages-${total}.pdf`
            : `${id}-${total}.pdf`,
        models,
        cpuRate,
      })),
    ),
);
if (preprocessing) {
  const shadow = await readFile(join(reportDirectory, 'ja-shadow.png'));
  for (const total of [1, 10, 100]) {
    const input = `../dev22-ocr/shadow-${total}.pdf`;
    await writeFile(
      join(directory, input),
      await scannedOcrPdf(shadow, total, false, { width: 940, height: 600 }),
    );
    multilingualBatches.push({
      total,
      first: 1,
      last: total,
      input,
      models: 'jpn',
      cpuRate: 1,
    });
  }
}
for (const {
  total,
  first,
  last,
  input = `pages-${total}.pdf`,
  models = 'eng',
  cpuRate = 1,
} of multilingual ? multilingualBatches : englishBatches) {
  const browser = await chromium.launch({
    executablePath: profile.executablePath,
  });
  browserVersion = browser.version();
  const cdp = await browser.newBrowserCDPSession();
  const page = await browser.newPage({ viewport: profile.viewport });
  if (cpuRate !== 1) {
    const renderer = await page.context().newCDPSession(page);
    await renderer.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
  }
  page.on('request', (request) => {
    if (!request.url().startsWith(origin + '/') || request.method() !== 'GET')
      external.add(request.url());
  });
  try {
    await page.goto(`${origin}/en/`);
    const beforeOpen = now();
    await page
      .locator('input[accept=".pdf,application/pdf"]')
      .setInputFiles(join(directory, input));
    await expect(
      page.locator(
        '.pdf-page[data-page="1"] .canvas-surface[data-render-state=ready]',
      ),
    ).toBeVisible({ timeout: 45_000 });
    const openMs = now() - beforeOpen;
    if (total === 100)
      feedback.push({
        models,
        cpuRate,
        stage: 'idle',
        values: await toolbarFeedback(page, 14),
      });
    await select(page, 'ocr.open').click();
    if (models === 'jpn_vert')
      await select(page, 'ocr.writing-direction').selectOption('vertical');
    else if (models !== 'eng')
      await select(page, 'ocr.language').selectOption(models);
    if (first !== last) {
      await select(page, 'ocr.scope').selectOption('range');
      await select(page, 'ocr.range-start').fill(String(first));
      await select(page, 'ocr.range-end').fill(String(last));
    }
    const transitions = await page.evaluateHandle(() => {
      const values = [];
      const observer = new globalThis.MutationObserver(() => {
        const phase = globalThis.document
          .querySelector('[data-ocr-stage]')
          ?.getAttribute('data-ocr-stage');
        if (phase && values.at(-1)?.phase !== phase)
          values.push({ phase, clock: globalThis.performance.now() });
      });
      observer.observe(globalThis.document.querySelector('.ocr-panel'), {
        attributes: true,
        childList: true,
        subtree: true,
      });
      return { values, observer };
    });
    const samples = [await resources(cdp)];
    let active = true;
    const sample = async () => {
      while (active) {
        await new Promise((resolve) => globalThis.setTimeout(resolve, 1000));
        if (active) samples.push(await resources(cdp));
      }
    };
    const sampling = sample();
    const start = now();
    let elapsedMs;
    let startFeedbackMs;
    try {
      const button = select(page, 'ocr.start');
      await button.evaluate((element) => {
        globalThis.dev20StartFeedback = new Promise((resolve) =>
          element.addEventListener(
            'click',
            () => {
              const started = globalThis.performance.now();
              const frame = () => {
                const elapsed = globalThis.performance.now() - started;
                if (
                  globalThis.document.querySelector(
                    '[data-control="ocr.cancel"]',
                  ) ||
                  elapsed >= 3000
                )
                  resolve(elapsed);
                else globalThis.requestAnimationFrame(frame);
              };
              globalThis.requestAnimationFrame(frame);
            },
            { once: true },
          ),
        );
      });
      await button.click();
      startFeedbackMs = await page.evaluate(
        () => globalThis.dev20StartFeedback,
      );
      if (total === 100) {
        await expect(
          page.locator('[data-ocr-stage="recognizing"]'),
        ).toBeVisible();
        feedback.push({
          stage: 'recognizing',
          models,
          cpuRate,
          values: await toolbarFeedback(page, 14),
        });
      }
      await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
        timeout: multilingual ? (cpuRate === 1 ? 480_000 : 840_000) : 240_000,
      });
      elapsedMs = now() - start;
    } finally {
      active = false;
      await sampling;
    }
    samples.push(await resources(cdp));
    const phases = await transitions.evaluate(({ values, observer }) => {
      observer.disconnect();
      return values;
    });
    const adjustmentMs = phases.reduce(
      (sum, entry, index) =>
        sum +
        (entry.phase === 'optimizing' && phases[index + 1]
          ? phases[index + 1].clock - entry.clock
          : 0),
      0,
    );
    const recognitionMs = phases.reduce(
      (sum, entry, index) =>
        sum +
        (entry.phase === 'recognizing' && phases[index + 1]
          ? phases[index + 1].clock - entry.clock
          : 0),
      0,
    );
    const adjustedImages = await page
      .locator('[data-control="ocr.result"] option[data-ocr-adjusted="true"]')
      .count();
    if (input.startsWith('../dev22-ocr/shadow-'))
      assert.equal(adjustedImages, total);
    await expect(select(page, 'ocr.result').locator('option')).toHaveCount(
      last - first + 1,
    );
    await expect(
      select(page, 'ocr.result').locator('option').filter({ hasText: / · / }),
    ).toHaveCount(0);
    if (models !== 'eng')
      await expect(select(page, 'ocr.preview')).not.toHaveValue('');
    else
      await expect(select(page, 'ocr.preview')).toHaveValue(
        /Local recognition/,
      );
    const workerCountAfterJob = page
      .workers()
      .filter((worker) => worker.url().includes('/ocr/')).length;
    const regionAccuracy =
      total === 1 && !multilingual
        ? await linePositionAccuracy(page)
        : undefined;
    let cancelMs;
    if (total === 10) {
      await select(page, 'ocr.start').click();
      const cancel = select(page, 'ocr.cancel');
      await expect(cancel).toBeVisible();
      const beforeCancel = now();
      await cancel.click();
      await expect(page.locator('[data-ocr-stage="cancelled"]')).toBeVisible();
      await expect
        .poll(
          () =>
            page.workers().filter((worker) => worker.url().includes('/ocr/'))
              .length,
        )
        .toBe(0);
      cancelMs = now() - beforeCancel;
    }
    await select(page, 'document.close').click();
    await expect(select(page, 'ocr.preview')).toHaveCount(0);
    await expect.poll(() => page.workers().length).toBe(0);
    const afterClose = await resources(cdp);
    batches.push({
      models,
      input,
      cpuRate,
      total,
      first,
      last,
      openMs,
      elapsedMs,
      adjustmentMs,
      recognitionMs,
      adjustedImages,
      startFeedbackMs,
      cancelMs,
      regionAccuracy,
      phases,
      workerCountAfterJob,
      workersAfterClose: page.workers().length,
      canvasesAfterClose: await page.locator('.pdf-page canvas').count(),
      before: samples[0],
      afterJob: samples.at(-1),
      afterClose,
      peakSampledWorkingSetBytes: Math.max(
        ...samples.map((item) => item.workingSetBytes ?? 0),
      ),
      samples: samples.length,
      inputBytes: (await readFile(join(directory, input))).length,
    });
    console.log(
      `${models} x${cpuRate} ${total} pages: ${Math.round(elapsedMs)} ms`,
    );
    await writeFile(
      join(reportDirectory, 'app-performance.json'),
      JSON.stringify(
        {
          viewport: profile.viewport,
          browserVersion,
          batches,
          feedback,
          externalRequests: [...external],
        },
        null,
        2,
      ),
    );
  } finally {
    await browser.close();
  }
}
assert.equal(external.size, 0);
console.log('Production OCR performance written');
