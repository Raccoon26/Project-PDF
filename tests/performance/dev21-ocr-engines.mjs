import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from '@playwright/test';
import {
  multilingualOcrImage,
  multilingualSamples,
} from '../fixtures/multilingual-ocr-fixture.ts';
import { scannedOcrPdf } from '../fixtures/ocr-fixture.ts';

const dev = process.env.PDFNEKO_DEV_ROOT;
if (!dev) throw new Error('Use the scoped development environment.');
const origin = process.env.PDFNEKO_OCR_BENCH_ORIGIN ?? 'http://127.0.0.1:4430';
const workerPath =
  process.env.PDFNEKO_OCR_BENCH_ASSETS ??
  '/pdf-assets/ocr/tesseract-7.0.0-multilingual-4.1.0/';
const output = resolve(dev, 'benchmarks/dev21-ocr');
const models = resolve(dev, 'downloads/dev21-ocr');
const segmentation = process.argv.includes('--segmentation');
await mkdir(output, { recursive: true });
const modelPath = (variant, name) =>
  variant === 'fast'
    ? resolve('assets', 'ocr', `${name}.traineddata`)
    : name === 'eng'
      ? resolve(dev, 'downloads/dev20-ocr/tessdata_best.eng.traineddata')
      : resolve(models, variant, `${name}.traineddata`);

// Width folding is for the score only. Keep original recognized text in the report.
function normalize(text) {
  return text
    .normalize('NFKC')
    .trim()
    .replace(/\s+/gu, ' ')
    .replace(
      /(?<=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}、。]) +(?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}、。])/gu,
      '',
    );
}

function edits(expected, actual) {
  const grid = [Array.from({ length: actual.length + 1 }, (_, index) => index)];
  for (const [row, value] of expected.entries()) {
    const next = [row + 1];
    for (const [column, received] of actual.entries()) {
      next.push(
        Math.min(
          grid[row][column] + Number(value !== received),
          grid[row][column + 1] + 1,
          next[column] + 1,
        ),
      );
    }
    grid.push(next);
  }
  const result = {
    substitutions: 0,
    deletions: 0,
    insertions: 0,
    total: grid[expected.length][actual.length],
    referenceCount: expected.length,
  };
  let row = expected.length;
  let column = actual.length;
  while (row || column) {
    if (
      row &&
      column &&
      grid[row][column] ===
        grid[row - 1][column - 1] +
          Number(expected[row - 1] !== actual[column - 1])
    ) {
      result.substitutions += Number(expected[--row] !== actual[--column]);
    } else if (row && grid[row][column] === grid[row - 1][column] + 1) {
      result.deletions++;
      row--;
    } else {
      result.insertions++;
      column--;
    }
  }
  return result;
}

function accuracy(sample, text) {
  const expected = normalize(sample.lines.join(' '));
  const observed = normalize(text);
  const locale = sample.models.includes('jpn')
    ? 'ja'
    : sample.models.includes('kor')
      ? 'ko'
      : 'en';
  const segmenter = new Intl.Segmenter(locale, { granularity: 'word' });
  const tokens = (value) =>
    Array.from(segmenter.segment(value))
      .filter((entry) => entry.isWordLike)
      .map((entry) => entry.segment);
  const symbols = (value) =>
    [...value.matchAll(/[\p{N}\p{P}\p{Sc}]/gu)].map(([character]) => character);
  return {
    characters: edits([...expected], [...observed]),
    tokens: edits(tokens(expected), tokens(observed)),
    symbols: edits(symbols(expected), symbols(observed)),
  };
}

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});
const session = await browser.newBrowserCDPSession();
const command = promisify(execFile);
async function resources() {
  const { processInfo } = await session.send('SystemInfo.getProcessInfo');
  const cpuMs = processInfo.reduce((sum, info) => sum + info.cpuTime * 1000, 0);
  let rssBytes;
  if (process.platform === 'win32') {
    const ids = processInfo.map(({ id }) => id).filter(Number.isSafeInteger);
    const { stdout } = await command(
      'pwsh.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `(Get-Process -Id ${ids.join(',')} -ErrorAction SilentlyContinue | Measure-Object -Property WorkingSet64 -Sum).Sum`,
      ],
      { windowsHide: true },
    );
    rssBytes = Number(stdout.trim());
  }
  return { cpuMs, rssBytes };
}

try {
  const fixtures = new Map();
  if (segmentation) {
    const { cases } = JSON.parse(
      await readFile(resolve(output, 'engine-comparison.json'), 'utf8'),
    );
    for (const { sample, boxes } of cases)
      if (!fixtures.has(sample))
        fixtures.set(sample, {
          boxes,
          png: await readFile(resolve(output, `${sample}.png`)),
        });
  } else {
    const fixturePage = await browser.newPage();
    await fixturePage.goto(`${origin}/en/`);
    for (const sample of multilingualSamples) {
      const { png, boxes } = await multilingualOcrImage(fixturePage, sample);
      fixtures.set(sample.id, { png, boxes });
      await writeFile(resolve(output, `${sample.id}.png`), png);
      if (sample.split === 'selection') {
        for (const pages of [1, 10, 100]) {
          await writeFile(
            resolve(output, `${sample.id}-${pages}.pdf`),
            await scannedOcrPdf(png, pages, false, { width: 940, height: 600 }),
          );
        }
      }
    }
    await writeFile(
      resolve(output, 'vertical-rotated.pdf'),
      await scannedOcrPdf(fixtures.get('vertical-book').png, 2, true, {
        width: 940,
        height: 600,
      }),
    );
    await fixturePage.close();
  }

  const cases = [];
  for (const variant of ['fast', 'best']) {
    const plans = segmentation
      ? [
          ['jpn'],
          ['kor'],
          ['jpn', 'eng'],
          ['kor', 'eng'],
          ['jpn', 'kor', 'eng'],
        ]
      : [
          ['eng'],
          ['jpn'],
          ['kor'],
          ['jpn_vert'],
          ['jpn', 'eng'],
          ['eng', 'jpn'],
          ['kor', 'eng'],
          ['eng', 'kor'],
          ['jpn', 'kor', 'eng'],
          ['kor', 'jpn', 'eng'],
          ['eng', 'jpn', 'kor'],
        ];
    for (const languages of plans) {
      const tab = await browser.newPage();
      const comparable = languages.toSorted().join('+');
      const names = Object.fromEntries(
        await Promise.all(
          languages.map(async (name) => {
            const path = modelPath(variant, name);
            const bytes = await readFile(path);
            return [
              name,
              {
                path,
                bytes: bytes.length,
                sha256: createHash('sha256').update(bytes).digest('hex'),
              },
            ];
          }),
        ),
      );
      await tab.route('**/*', (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        const name = basename(url.pathname, '.traineddata');
        if (url.pathname.endsWith('.traineddata') && names[name])
          return route.fulfill({ path: names[name].path });
        return route.continue();
      });
      await tab.goto(`${origin}/en/`);
      const before = await resources();
      const initialization = await tab.evaluate(
        async ({ workerPath, languages }) => {
          const base = new globalThis.URL(workerPath, globalThis.location.href);
          const worker = new globalThis.Worker(
            new globalThis.URL('worker.min.js', base),
          );
          let sequence = 0;
          const send = (action, payload, transfer = []) =>
            new Promise((resolve, reject) => {
              const jobId = String(++sequence);
              const timer = globalThis.setTimeout(() => {
                worker.terminate();
                reject(new Error(`Worker timed out at ${action}`));
              }, 90_000);
              const receive = ({ data }) => {
                if (data.jobId !== jobId || data.status === 'progress') return;
                globalThis.clearTimeout(timer);
                worker.removeEventListener('message', receive);
                if (data.status === 'resolve') resolve(data.data);
                else reject(new Error(`Worker rejected ${action}`));
              };
              worker.addEventListener('message', receive);
              worker.postMessage(
                { jobId, workerId: 'dev21-benchmark', action, payload },
                transfer,
              );
            });
          globalThis.dev21Recognize = async (encoded, psm) => {
            const image = Uint8Array.fromBase64(encoded);
            const started = globalThis.performance.now();
            const result = await send(
              'recognize',
              {
                image,
                options: {
                  tessedit_pageseg_mode: psm,
                  user_defined_dpi: '180',
                },
                output: { text: true, tsv: true },
              },
              [image.buffer],
            );
            return {
              text: result.text,
              tsv: result.tsv,
              confidence: result.confidence,
              elapsedMs: globalThis.performance.now() - started,
            };
          };
          const timed = async (action, payload) => {
            const start = globalThis.performance.now();
            await send(action, payload);
            return globalThis.performance.now() - start;
          };
          const coreMs = await timed('load', {
            options: {
              corePath: new globalThis.URL('tesseract-core-lstm.js', base).href,
              lstmOnly: true,
            },
          });
          const modelMs = await timed('loadLanguage', {
            langs: languages,
            options: {
              langPath: base.href,
              cacheMethod: 'none',
              gzip: false,
              lstmOnly: true,
            },
          });
          const setupMs = await timed('initialize', {
            langs: languages,
            oem: 1,
            config: {},
          });
          return { coreMs, modelMs, setupMs };
        },
        { workerPath, languages },
      );
      const initialized = await resources();
      for (const sample of multilingualSamples.filter(
        (entry) => entry.models.split('+').toSorted().join('+') === comparable,
      )) {
        const { png, boxes } = fixtures.get(sample.id);
        for (const psm of segmentation
          ? ['6', '11']
          : sample.models === 'jpn_vert'
            ? ['3', '5']
            : ['3']) {
          const start = await resources();
          const recognized = await tab.evaluate(
            ({ encoded, psm }) => globalThis.dev21Recognize(encoded, psm),
            { encoded: png.toString('base64'), psm },
          );
          const end = await resources();
          cases.push({
            variant,
            languages,
            psm,
            sample: sample.id,
            split: sample.split,
            expected: sample.lines,
            boxes,
            ...recognized,
            ...accuracy(sample, recognized.text),
            cpuMs: end.cpuMs - start.cpuMs,
            workingSetSampleBytes: end.rssBytes,
            initialization: {
              ...initialization,
              workingSetBeforeBytes: before.rssBytes,
              workingSetInitializedBytes: initialized.rssBytes,
              cpuMs: initialized.cpuMs - before.cpuMs,
            },
            models: Object.values(names).map(({ bytes, sha256 }) => ({
              bytes,
              sha256,
            })),
          });
        }
      }
      console.log(
        `${variant} ${languages.join('+')}: ${cases.length} observations`,
      );
      await writeFile(
        resolve(
          output,
          segmentation
            ? 'segmentation-comparison.json'
            : 'engine-comparison.json',
        ),
        JSON.stringify({ browser: browser.version(), cases }, null, 2),
      );
      await tab.close();
    }
  }
} finally {
  await browser.close();
}
