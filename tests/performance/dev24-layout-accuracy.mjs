import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { execFile } from 'node:child_process';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { setInterval, clearInterval } from 'node:timers';
import { promisify } from 'node:util';
import { chromium, expect } from '@playwright/test';
import { accuracy } from './ocr-metrics.mjs';
import { layoutImage, layoutTruth } from '../fixtures/ocr-layout-fixture.ts';
import {
  multilingualOcrImage,
  multilingualSamples,
} from '../fixtures/multilingual-ocr-fixture.ts';
import { scannedOcrPdf } from '../fixtures/ocr-fixture.ts';

const dev = process.env.PDFNEKO_DEV_ROOT;
assert.ok(dev);
const name = process.env.PDFNEKO_LAYOUT_BENCHMARK_NAME ?? 'dev24-layout';
assert.ok(['dev24-layout', 'beta04-layout'].includes(name));
const directory = join(dev, 'benchmarks', name);
await mkdir(directory, { recursive: true });
const origin = 'http://127.0.0.1:4430';
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});
const context = await browser.newContext({
  viewport: { width: 1366, height: 768 },
});
await context.addInitScript(() => {
  const urls = new Set();
  const create = globalThis.URL.createObjectURL.bind(globalThis.URL),
    revoke = globalThis.URL.revokeObjectURL.bind(globalThis.URL);
  globalThis.URL.createObjectURL = (value) => {
    const url = create(value);
    urls.add(url);
    return url;
  };
  globalThis.URL.revokeObjectURL = (url) => {
    urls.delete(url);
    revoke(url);
  };
  globalThis.dev24BlobCount = () => urls.size;
});
const run = promisify(execFile);
const browserCdp = await browser.newBrowserCDPSession();
async function sampleResources(page, renderer) {
  const { processInfo } = await browserCdp.send('SystemInfo.getProcessInfo');
  const ids = processInfo.map((item) => item.id).filter(Number.isSafeInteger);
  const { stdout } = await run(
    'pwsh.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `@(Get-Process -Id ${ids.join(',')} -ErrorAction SilentlyContinue | Select-Object WorkingSet64,PrivateMemorySize64) | ConvertTo-Json -Compress`,
    ],
    { windowsHide: true },
  );
  const processes = [JSON.parse(stdout)].flat().filter(Boolean);
  const heap = await renderer.send('Runtime.getHeapUsage');
  const dom = await page.evaluate(() => ({
    canvases: globalThis.document.querySelectorAll('canvas').length,
    canvasPixels: Array.from(
      globalThis.document.querySelectorAll('canvas'),
    ).reduce((sum, canvas) => sum + canvas.width * canvas.height, 0),
    urls: globalThis.dev24BlobCount(),
  }));
  return {
    cpuMs: processInfo.reduce((sum, item) => sum + item.cpuTime * 1000, 0),
    workingSet: processes.reduce((sum, item) => sum + item.WorkingSet64, 0),
    privateBytes: processes.reduce(
      (sum, item) => sum + item.PrivateMemorySize64,
      0,
    ),
    heap: heap.usedSize,
    backingStorage: heap.backingStorageSize ?? null,
    workers: page.workers().length,
    ...dom,
  };
}
const external = new Set();
await context.route('**/*', (route) => {
  if (
    route
      .request()
      .url()
      .startsWith(origin + '/') &&
    route.request().method() === 'GET'
  )
    return route.continue();
  external.add(new URL(route.request().url()).origin);
  return route.abort();
});
const tool = (page, id) => page.locator(`[data-control="ocr.${id}"]`);
const fold = (text) => text.replace(/\s/gu, '');
const region = (kind, area, lines) => ({ kind, area, lines });
const tuning = [
  {
    id: 'columns',
    model: 'eng',
    regions: [
      region('title', [55, 40, 350, 90], layoutTruth.columns.slice(0, 1)),
      region('paragraph', [55, 215, 300, 345], layoutTruth.columns.slice(1, 4)),
      region('paragraph', [535, 215, 780, 345], layoutTruth.columns.slice(4)),
    ],
  },
  {
    id: 'table',
    model: 'eng',
    regions: [region('table', [55, 100, 885, 580], layoutTruth.table.flat())],
    table: layoutTruth.table,
  },
  {
    id: 'borderless',
    model: 'eng',
    regions: [
      region('table', [65, 140, 755, 330], layoutTruth.borderless.flat()),
    ],
    table: layoutTruth.borderless,
  },
  {
    id: 'merged',
    model: 'eng',
    regions: [region('table', [55, 100, 885, 460], layoutTruth.merged.flat())],
    table: layoutTruth.merged,
  },
  {
    id: 'mixed',
    model: 'jpn+eng',
    regions: [
      region('paragraph', [425, 80, 780, 400], layoutTruth.mixed.slice(0, 3)),
      region('footer', [60, 610, 420, 660], layoutTruth.mixed.slice(3)),
    ],
  },
];
const holdout = [
  {
    id: 'research-three-columns',
    model: 'eng',
    regions: [
      region('title', [38, 36, 500, 90], ['Research summary']),
      region(
        'paragraph',
        [38, 180, 280, 335],
        [
          'Method review',
          'Local samples',
          'Result accepted',
          'Next experiment',
        ],
      ),
      region(
        'paragraph',
        [345, 180, 590, 335],
        ['Data quality', 'Sample count 24', 'Valid readings', 'Recheck values'],
      ),
      region(
        'paragraph',
        [650, 180, 910, 335],
        ['Discussion', 'Review findings', 'Further research', 'Final notes'],
      ),
    ],
  },
  {
    id: 'ko-statement',
    model: 'kor+eng',
    regions: [
      region(
        'table',
        [55, 150, 885, 600],
        [
          '품목',
          '수량',
          '금액',
          '용지',
          '5',
          '₩12,500',
          '합계',
          '5',
          '₩12,500',
        ],
      ),
    ],
    table: [
      ['품목', '수량', '금액'],
      ['용지', '5', '₩12,500'],
      ['합계', '5', '₩12,500'],
    ],
  },
  {
    id: 'financial-summary',
    model: 'eng',
    regions: [
      region(
        'table',
        [40, 90, 900, 650],
        [
          'Account',
          'Units',
          'Rate',
          'Amount',
          'North',
          '2',
          '$15.00',
          '$30.00',
          'South',
          '',
          '$20.00',
          '$20.00',
          'Total',
          '2',
          '',
          '$50.00',
        ],
      ),
    ],
    table: [
      ['Account', 'Units', 'Rate', 'Amount'],
      ['North', '2', '$15.00', '$30.00'],
      ['South', '', '$20.00', '$20.00'],
      ['Total', '2', '', '$50.00'],
    ],
  },
  {
    id: 'illustrated-report',
    model: 'eng',
    regions: [
      region('title', [55, 35, 550, 90], ['Field observation']),
      region(
        'paragraph',
        [55, 160, 450, 245],
        ['Recorded near the station.', 'The sample is synthetic.'],
      ),
      region('image', [555, 155, 870, 405], []),
      region('caption', [555, 425, 865, 465], ['Figure 1. Color sample']),
      region(
        'footnote',
        [55, 590, 625, 615],
        ['1. All observations are synthetic.'],
      ),
      region('page-number', [450, 665, 495, 692], ['7']),
    ],
  },
  {
    id: 'japanese-receipt',
    model: 'jpn+eng',
    regions: [
      region('title', [55, 40, 500, 95], ['領収書']),
      region(
        'paragraph',
        [55, 170, 750, 315],
        ['発行日 2026年12月20日', '商品 合計 ¥12,500', '受領金額 ¥12,500'],
      ),
      region('footer', [55, 620, 720, 665], ['ご利用ありがとうございます。']),
    ],
    lowResolution: true,
  },
];

async function authoredImage(page, fixture) {
  const result = await page.evaluate(async (fixture) => {
    if (
      !Array.from(globalThis.document.fonts).some(
        (face) => face.family === 'Holdout CJK',
      )
    )
      globalThis.document.fonts.add(
        await new globalThis.FontFace(
          'Holdout CJK',
          'url(/pdf-assets/editor-fonts/NotoSansCJKjp-Regular.ttf)',
        ).load(),
      );
    const canvas = globalThis.document.createElement('canvas');
    const scale = fixture.lowResolution ? 0.53 : 1;
    canvas.width = Math.round(940 * scale);
    canvas.height = Math.round(700 * scale);
    const draw = canvas.getContext('2d');
    draw.fillStyle = 'white';
    draw.fillRect(0, 0, canvas.width, canvas.height);
    draw.scale(scale, scale);
    draw.fillStyle = '#151515';
    for (const block of fixture.regions) {
      const [l, t, r, b] = block.area;
      if (block.kind === 'table') {
        const columns = fixture.table[0].length,
          rows = fixture.table.length;
        const cw = (r - l) / columns,
          rh = (b - t) / rows;
        draw.strokeStyle = '#141414';
        draw.lineWidth = 4;
        for (let c = 0; c <= columns; c++) {
          draw.beginPath();
          draw.moveTo(l + c * cw, t);
          draw.lineTo(l + c * cw, b);
          draw.stroke();
        }
        for (let i = 0; i <= rows; i++) {
          draw.beginPath();
          draw.moveTo(l, t + i * rh);
          draw.lineTo(r, t + i * rh);
          draw.stroke();
        }
        draw.font = `${columns === 4 ? 28 : 34}px "Holdout CJK"`;
        fixture.table.forEach((row, i) =>
          row.forEach((value, c) =>
            draw.fillText(value, l + c * cw + 18, t + i * rh + rh * 0.65),
          ),
        );
      } else if (block.kind === 'image') {
        for (let i = 0; i < 5; i++) {
          draw.fillStyle = [
            '#279b80',
            '#da7934',
            '#0f548e',
            '#d9939e',
            '#ae7133',
          ][i];
          draw.fillRect(l + (i * (r - l)) / 5, t, (r - l) / 5 + 1, b - t);
        }
        draw.fillStyle = '#151515';
      } else {
        const size =
          block.kind === 'title'
            ? 43
            : ['footnote', 'caption', 'page-number'].includes(block.kind)
              ? 24
              : fixture.id === 'research-three-columns'
                ? 26
                : 33;
        draw.font = `${size}px "Holdout CJK"`;
        block.lines.forEach((line, index) =>
          draw.fillText(line, l, t + size + index * (size + 12)),
        );
      }
    }
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    );
    return {
      bytes: [...new Uint8Array(await blob.arrayBuffer())],
      width: 940,
      height: 700,
    };
  }, fixture);
  return {
    png: Buffer.from(result.bytes),
    width: result.width,
    height: result.height,
  };
}
function iou(a, b) {
  const area = (box) =>
    Math.max(0, box[2] - box[0]) * Math.max(0, box[3] - box[1]);
  const intersection = area([
    Math.max(a[0], b[0]),
    Math.max(a[1], b[1]),
    Math.min(a[2], b[2]),
    Math.min(a[3], b[3]),
  ]);
  return intersection / Math.max(1e-10, area(a) + area(b) - intersection);
}
function scoreRegions(expected, observed) {
  const matches = [],
    used = new Set();
  for (const [index, item] of expected.entries()) {
    const candidates = observed
      .map((found, order) => ({ order, overlap: iou(item.area, found.area) }))
      .filter((candidate) => !used.has(candidate.order))
      .sort((a, b) => b.overlap - a.overlap);
    const found = candidates[0];
    if (found && found.overlap >= 0.3) {
      used.add(found.order);
      matches.push({
        expected: index,
        observed: found.order,
        iou: found.overlap,
        typeMatch: item.kind === observed[found.order].kind,
      });
    }
  }
  let pairCount = 0,
    correctPairs = 0;
  for (const [i, first] of matches.entries())
    for (const next of matches.slice(i + 1)) {
      pairCount++;
      if (first.observed < next.observed) correctPairs++;
    }
  return {
    expected: expected.length,
    observed: observed.length,
    matched: matches.length,
    typeMatches: matches.filter((entry) => entry.typeMatch).length,
    meanIou: matches.length
      ? matches.reduce((sum, match) => sum + match.iou, 0) / matches.length
      : 0,
    correctPairs,
    pairCount,
    matches,
  };
}
const report = [];
try {
  const page = await context.newPage();
  const renderer = await context.newCDPSession(page);
  for (const [split, fixtures] of [
    ['tuning', tuning],
    ['holdout', holdout],
  ]) {
    for (const fixture of fixtures) {
      await page.goto(origin + '/en/');
      const image =
        split === 'tuning'
          ? await layoutImage(page, fixture.id)
          : await authoredImage(page, fixture);
      const input = join(directory, `${fixture.id}.pdf`);
      await writeFile(input, await scannedOcrPdf(image.png, 1, false, image));
      await page
        .locator('input[accept=".pdf,application/pdf"]')
        .setInputFiles(input);
      await expect(
        page.locator(
          '.pdf-page[data-page="1"] .canvas-surface[data-render-state=ready]',
        ),
      ).toBeVisible();
      await tool(page, 'open').click();
      await tool(page, 'language').selectOption(fixture.model);
      const modes = [];
      for (const advanced of [false, true]) {
        if (advanced) {
          await tool(page, 'layout.advanced').click();
          await tool(page, 'layout.enable').check();
        }
        const samples = [await sampleResources(page, renderer)];
        let sampling, samplingError;
        const timer = setInterval(() => {
          if (!sampling)
            sampling = sampleResources(page, renderer)
              .then((value) => samples.push(value))
              .catch((error) => {
                samplingError = error;
              })
              .finally(() => {
                sampling = undefined;
              });
        }, 1000);
        const start = performance.now();
        try {
          await tool(page, 'start').click();
          await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible(
            { timeout: 90000 },
          );
        } finally {
          clearInterval(timer);
        }
        const ms = performance.now() - start;
        await sampling;
        if (samplingError) throw samplingError;
        samples.push(await sampleResources(page, renderer));
        const text = await tool(page, 'preview')
          .inputValue()
          .catch(() => '');
        const row = {
          advanced,
          ms,
          samples,
          text,
          metrics: accuracy(
            {
              models: fixture.model,
              lines: fixture.regions.flatMap((r) => r.lines),
            },
            text,
          ),
        };
        if (advanced) {
          const observed = await page
            .locator('.ocr-layout-region')
            .evaluateAll((nodes) =>
              nodes.map((node) => {
                const rect = node.querySelector('rect'),
                  svg = node.closest('svg');
                const [, , width, height] = svg
                  .getAttribute('viewBox')
                  .split(' ')
                  .map(Number);
                const x = Number(rect.getAttribute('x')),
                  y = Number(rect.getAttribute('y')),
                  w = Number(rect.getAttribute('width')),
                  h = Number(rect.getAttribute('height'));
                return {
                  kind: node.getAttribute('data-ocr-layout-kind'),
                  language: node.getAttribute('data-ocr-layout-language'),
                  area: [
                    x / width,
                    y / height,
                    (x + w) / width,
                    (y + h) / height,
                  ],
                };
              }),
            );
          row.regions = scoreRegions(
            fixture.regions.map((r) => ({
              ...r,
              area: r.area.map(
                (value, index) =>
                  value / (index % 2 ? image.height : image.width),
              ),
            })),
            observed,
          );
          row.observed = observed;
          if (fixture.table) {
            const tableIndex = observed.findIndex(
              (entry) => entry.kind === 'table',
            );
            if (tableIndex >= 0) {
              await tool(page, 'layout.region').selectOption(
                String(tableIndex),
              );
              const cells = await page
                .locator('[data-control^="ocr.layout.cell-"]')
                .evaluateAll((buttons) =>
                  buttons.map((button) => ({
                    id: button
                      .getAttribute('data-control')
                      .split('-')
                      .slice(-2)
                      .map(Number),
                    text: button.textContent === '—' ? '' : button.textContent,
                    span: button.closest('td').colSpan,
                  })),
                );
              const values = new Map(
                cells.flatMap((cell) =>
                  Array.from({ length: cell.span }, (_, index) => [
                    `${cell.id[0]}:${cell.id[1] + index}`,
                    index ? '' : cell.text,
                  ]),
                ),
              );
              row.table = {
                detected: true,
                cells,
                rows: new Set(cells.map((cell) => cell.id[0])).size,
                columns: Math.max(...cells.map((cell) => cell.id[1])) + 1,
                correctCells: fixture.table.reduce(
                  (sum, valuesRow, r) =>
                    sum +
                    valuesRow.filter(
                      (value, c) =>
                        values.has(`${r}:${c}`) &&
                        fold(values.get(`${r}:${c}`)) === fold(value),
                    ).length,
                  0,
                ),
                expectedCells: fixture.table.flat().length,
              };
            } else
              row.table = {
                detected: false,
                expectedCells: fixture.table.flat().length,
              };
          }
          await tool(page, 'layout.review')
            .scrollIntoViewIfNeeded()
            .catch(() => undefined);
          await page.screenshot({
            path: join(directory, `${fixture.id}-review.png`),
          });
          if (await tool(page, 'save-searchable').isEnabled()) {
            const output = join(directory, `${fixture.id}-searchable.pdf`);
            const download = page
              .waitForEvent('download', { timeout: 25000 })
              .catch(() => undefined);
            const saveStarted = performance.now();
            await tool(page, 'save-searchable').click();
            const saved = await download;
            if (saved) {
              await saved.saveAs(output);
              const saveMs = performance.now() - saveStarted;
              const verificationStarted = performance.now();
              execFileSync('qpdf', ['--check', output], { windowsHide: true });
              const raw = execFileSync(
                'pdftotext',
                ['-enc', 'UTF-8', '-raw', output, '-'],
                { encoding: 'utf8', windowsHide: true },
              );
              const normal = execFileSync(
                'pdftotext',
                ['-enc', 'UTF-8', output, '-'],
                { encoding: 'utf8', windowsHide: true },
              );
              const render = (file) =>
                execFileSync(
                  'pdftoppm',
                  ['-f', '1', '-l', '1', '-r', '72', '-png', file],
                  { windowsHide: true, maxBuffer: 8 * 1024 * 1024 },
                );
              const pixelIdentical = render(input).equals(render(output));
              row.output = {
                bytes: (await stat(output)).size,
                saveMs,
                verificationMs: performance.now() - verificationStarted,
                exactOrder: fold(raw) === fold(text),
                defaultOrder: fold(normal) === fold(text),
                exactCharacters:
                  [...fold(raw)].sort().join('') ===
                  [...fold(text)].sort().join(''),
                pixelIdentical,
              };
            } else row.output = { failed: true };
          } else row.output = { excluded: true };
        }
        modes.push(row);
      }
      await tool(page, 'close').click();
      await page.locator('[data-control="document.close"]').click();
      await expect.poll(() => page.workers().length).toBe(0);
      const cleanup = await sampleResources(page, renderer);
      report.push({
        id: fixture.id,
        split,
        model: fixture.model,
        truth: fixture.regions,
        modes,
        cleanup,
      });
      console.log(
        `${split} ${fixture.id}: basic ${modes[0].metrics.characters.total}/${modes[0].metrics.characters.referenceCount}, layout ${modes[1].metrics.characters.total}/${modes[1].metrics.characters.referenceCount}, regions ${modes[1].regions.matched}/${modes[1].regions.expected}`,
      );
      await writeFile(
        join(directory, 'accuracy.json'),
        JSON.stringify(
          {
            browser: browser.version(),
            external: [...external],
            results: report,
          },
          null,
          2,
        ),
      );
    }
  }
  // Previous ruby/old-form fixture is recorded independently of the new layout corpus.
  await page.goto(origin + '/en/');
  const ruby = multilingualSamples.find(
    (sample) => sample.id === 'vertical-ruby',
  );
  const image = await multilingualOcrImage(page, ruby);
  await tool(page, 'open').click();
  await tool(page, 'writing-direction').selectOption('vertical');
  await tool(page, 'layout.advanced').click();
  await tool(page, 'layout.enable').check();
  await page
    .locator('input[accept="image/png,image/jpeg,image/webp"]')
    .setInputFiles({
      name: 'ruby.png',
      mimeType: 'image/png',
      buffer: image.png,
    });
  await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
    timeout: 45000,
  });
  const text = await tool(page, 'preview')
    .inputValue()
    .catch(() => '');
  await writeFile(
    join(directory, 'ruby.json'),
    JSON.stringify({ text, metrics: accuracy(ruby, text) }, null, 2),
  );
  assert.equal(external.size, 0);
  assert.ok(
    report.every((entry) =>
      entry.modes.every(
        (mode) =>
          !mode.output?.bytes ||
          (mode.output.pixelIdentical && mode.output.exactCharacters),
      ),
    ),
    'A saved layout output lost recognized text or source pixels',
  );
} finally {
  await browser.close();
}
