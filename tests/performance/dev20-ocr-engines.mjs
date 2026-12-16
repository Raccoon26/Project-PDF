import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from '@playwright/test';
import { ocrImage, ocrTruth, scannedOcrPdf } from '../fixtures/ocr-fixture.ts';

const dev = process.env.PDFNEKO_DEV_ROOT;
if (!dev)
  throw new Error('Run from the scoped PDFNeko development environment.');
const data = resolve(dev, 'downloads', 'dev20-ocr');
const evidence = resolve(dev, 'benchmarks', 'dev20-ocr');
const reuseFixtures = process.argv.includes('--reuse-fixtures');
await mkdir(evidence, { recursive: true });
const require = createRequire(import.meta.url);
const truth = ocrTruth.join(' ');
const normalized = (text) => text.trim().replace(/\s+/gu, ' ');
function distance(expected, observed) {
  let previous = Array.from(
    { length: observed.length + 1 },
    (_, index) => index,
  );
  for (const [row, token] of expected.entries()) {
    const next = [row + 1];
    for (const [column, actual] of observed.entries()) {
      next.push(
        Math.min(
          next[column] + 1,
          previous[column + 1] + 1,
          previous[column] + Number(token !== actual),
        ),
      );
    }
    previous = next;
  }
  return previous[observed.length];
}
const quality = (text) => ({
  cer: distance([...truth], [...normalized(text)]) / truth.length,
  wer:
    distance(truth.split(' '), normalized(text).split(' ').filter(Boolean)) /
    truth.split(' ').length,
});
const origin = process.env.PDFNEKO_OCR_BENCH_ORIGIN ?? 'http://127.0.0.1:4430';
const workerPath = '/pdf-assets/ocr/tesseract-7.0.0-eng-4.1.0/';
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});
const images = new Map();
const engines = {};
try {
  const page = await browser.newPage();
  for (const kind of ['clean', 'low-resolution', 'skew', 'noise']) {
    const png = reuseFixtures
      ? await readFile(join(evidence, `${kind}.png`))
      : await ocrImage(page, kind);
    const gray = await page.evaluate(
      async (bytes) => {
        const bitmap = await globalThis.createImageBitmap(
          new globalThis.Blob([new Uint8Array(bytes)], { type: 'image/png' }),
        );
        const canvas = globalThis.document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const drawing = canvas.getContext('2d');
        drawing.drawImage(bitmap, 0, 0);
        bitmap.close();
        const rgba = drawing.getImageData(
          0,
          0,
          canvas.width,
          canvas.height,
        ).data;
        const output = new Uint8Array(rgba.length / 4);
        for (let index = 0; index < output.length; index++)
          output[index] =
            (4899 * rgba[4 * index] +
              9617 * rgba[4 * index + 1] +
              1868 * rgba[4 * index + 2] +
              8192) >>
            14;
        return {
          width: canvas.width,
          height: canvas.height,
          pixels: output.toBase64(),
        };
      },
      [...png],
    );
    const pgm = Buffer.concat([
      Buffer.from(`P5\n${gray.width} ${gray.height}\n255\n`),
      Buffer.from(gray.pixels, 'base64'),
    ]);
    images.set(kind, { png, pgm });
    if (!reuseFixtures) await writeFile(join(evidence, `${kind}.png`), png);
  }
  if (!reuseFixtures) {
    for (const count of [1, 10, 100, 1000]) {
      await writeFile(
        join(evidence, `pages-${count}.pdf`),
        await scannedOcrPdf(images.get('clean').png, count),
      );
    }
    await writeFile(
      join(evidence, 'rotated-crop.pdf'),
      await scannedOcrPdf(images.get('clean').png, 2, true),
    );
  }
  const cdp = await browser.newBrowserCDPSession();
  async function browserCpu() {
    const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
    return processInfo.reduce(
      (total, process) => total + 1000 * process.cpuTime,
      0,
    );
  }
  async function workingSet() {
    if (process.platform !== 'win32') return undefined;
    const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
    const ids = processInfo.map(({ id }) => id).filter(Number.isSafeInteger);
    const { stdout } = await promisify(execFile)(
      'pwsh.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `(Get-Process -Id ${ids.join(',')} -ErrorAction SilentlyContinue | Measure-Object -Property WorkingSet64 -Sum).Sum`,
      ],
      { windowsHide: true },
    );
    return Number(stdout.trim());
  }
  for (const variant of ['tessdata_fast', 'tessdata_best']) {
    const tab = await browser.newPage();
    const model =
      variant === 'tessdata_fast'
        ? resolve(dev, '../assets/ocr/eng.traineddata')
        : join(data, 'tessdata_best.eng.traineddata');
    await tab.route('**/eng.traineddata', (route) =>
      route.fulfill({ path: model }),
    );
    await tab.goto(`${origin}/en/`);
    const workingSetBeforeBytes = await workingSet();
    const cpu = await browserCpu(),
      started = globalThis.performance.now();
    const phases = await tab.evaluate(async (workerPath) => {
      const base = new globalThis.URL(workerPath, globalThis.location.href);
      const worker = new globalThis.Worker(
        new globalThis.URL('worker.min.js', base),
      );
      let sequence = 0;
      globalThis.dev20OcrSend = (action, payload, transfer = []) =>
        new Promise((resolve, reject) => {
          const jobId = String(++sequence);
          const timer = globalThis.setTimeout(() => {
            worker.terminate();
            reject(new Error('Benchmark worker timeout'));
          }, 30_000);
          const onMessage = ({ data }) => {
            if (data.jobId !== jobId || data.status === 'progress') return;
            worker.removeEventListener('message', onMessage);
            globalThis.clearTimeout(timer);
            if (data.status === 'resolve') resolve(data.data);
            else reject(new Error('Benchmark worker rejected the job'));
          };
          worker.addEventListener('message', onMessage);
          worker.postMessage(
            { jobId, workerId: 'benchmark', action, payload },
            transfer,
          );
        });
      let start = globalThis.performance.now();
      await globalThis.dev20OcrSend('load', {
        options: {
          corePath: new globalThis.URL('tesseract-core-lstm.js', base).href,
          lstmOnly: true,
        },
      });
      const coreMs = globalThis.performance.now() - start;
      start = globalThis.performance.now();
      await globalThis.dev20OcrSend('loadLanguage', {
        langs: ['eng'],
        options: {
          langPath: base.href,
          cacheMethod: 'none',
          gzip: false,
          lstmOnly: true,
        },
      });
      const modelMs = globalThis.performance.now() - start;
      start = globalThis.performance.now();
      await globalThis.dev20OcrSend('initialize', {
        langs: ['eng'],
        oem: 1,
        config: {},
      });
      return { coreMs, modelMs, setupMs: globalThis.performance.now() - start };
    }, workerPath);
    const initialization = {
      elapsedMs: globalThis.performance.now() - started,
      cpuMs: (await browserCpu()) - cpu,
      ...phases,
    };
    const workingSetInitializedBytes = await workingSet();
    const cases = [];
    for (let repetition = 0; repetition < 3; repetition++) {
      for (const [kind, { png }] of images) {
        const before = await browserCpu();
        const { text, elapsedMs } = await tab.evaluate(async (encoded) => {
          const image = Uint8Array.fromBase64(encoded);
          const started = globalThis.performance.now();
          const { text } = await globalThis.dev20OcrSend(
            'recognize',
            {
              image,
              options: { tessedit_pageseg_mode: '3', user_defined_dpi: '180' },
              output: { text: true, tsv: true },
            },
            [image.buffer],
          );
          return { text, elapsedMs: globalThis.performance.now() - started };
        }, png.toString('base64'));
        cases.push({
          kind,
          repetition,
          elapsedMs,
          cpuMs: (await browserCpu()) - before,
          ...quality(text),
          text,
        });
      }
    }
    engines[variant] = {
      assetBytes: (await stat(model)).size,
      initialization,
      workingSetBeforeBytes,
      workingSetInitializedBytes,
      workingSetAfterSamplesBytes: await workingSet(),
      cases,
    };
    await tab.close();
  }
} finally {
  await browser.close();
}
const startOcrad = globalThis.performance.now();
const ocrad = require(join(data, 'ocrad', 'package', 'ocrad.js'));
engines.ocrad = {
  assetBytes: 1_154_934,
  initialization: { elapsedMs: globalThis.performance.now() - startOcrad },
  cases: [],
};
for (let repetition = 0; repetition < 3; repetition++) {
  for (const [kind, { pgm }] of images) {
    const from = globalThis.performance.now(),
      cpu = process.cpuUsage();
    const text = ocrad(new Uint8Array(pgm));
    const used = process.cpuUsage(cpu);
    engines.ocrad.cases.push({
      kind,
      repetition,
      elapsedMs: globalThis.performance.now() - from,
      cpuMs: (used.user + used.system) / 1000,
      rssBytes: process.memoryUsage.rss(),
      ...quality(text),
      text,
    });
  }
}
await writeFile(
  join(
    evidence,
    reuseFixtures
      ? 'engine-comparison-repeated.json'
      : 'engine-comparison.json',
  ),
  JSON.stringify({ truth, engines }, null, 2),
);
console.log('DEV-20 candidate comparison written');
