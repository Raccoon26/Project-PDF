import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { chromium, expect } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { scannedOcrPdf } from '../fixtures/ocr-fixture.ts';
import { accuracy } from '../performance/ocr-metrics.mjs';
import { betaApp } from './windows_beta_app.mjs';

// Newly authored, fictional business documents printed through Chromium's PDF
// engine and rasterized by Poppler. No customer or externally obtained data.
const paragraphs = (lines) => lines.map((line) => `<p>${line}</p>`).join('');
const table = (cells) =>
  `<table>${cells.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</table>`;
const cases = [
  {
    id: 'office-memo',
    model: 'eng',
    lines: [
      'Operations memo',
      'Reference: EXAMPLE-2407',
      'Review the equipment register before 2026-12-31.',
      'Return the checklist to the records team.',
    ],
  },
  {
    id: 'contract-scan',
    model: 'eng',
    lines: [
      'Sample service agreement',
      'Effective date: 2026-12-15',
      'The fictional supplier will deliver twelve units.',
      'Payment is due within 30 days. Total: $1,285.90.',
    ],
  },
  {
    id: 'invoice-scan',
    model: 'eng',
    cells: [
      ['Description', 'Quantity', 'Amount'],
      ['Paper', '12', '$24.00'],
      ['Toner', '2', '$180.00'],
      ['Total', '14', '$204.00'],
    ],
  },
  {
    id: 'receipt-ko',
    model: 'kor',
    cells: [
      ['품목', '수량', '금액'],
      ['복사용지', '2', '₩12,000'],
      ['파일', '3', '₩9,000'],
      ['합계', '5', '₩21,000'],
    ],
  },
  {
    id: 'administrative-ja',
    model: 'jpn',
    lines: [
      '施設利用申請書',
      '申請日 2026年12月20日',
      '住所 東京都架空町一丁目',
      '電話番号 03-0000-0000',
      '利用目的 会議及び資料の整理',
    ],
  },
  {
    id: 'financial-scan',
    model: 'eng',
    cells: [
      ['Account', 'Opening', 'Closing'],
      ['Cash', '$2,500', '$2,850'],
      ['Equipment', '$600', '$520'],
      ['Total', '$3,100', '$3,370'],
    ],
  },
  {
    id: 'research-columns',
    model: 'eng',
    columns: [
      [
        'Methods',
        'A local sample was printed and scanned.',
        'The original source remains unchanged.',
      ],
      [
        'Results',
        'Text position was measured independently.',
        'The sample contains fictional data only.',
      ],
    ],
  },
  {
    id: 'book-ja',
    model: 'jpn',
    vertical: true,
    lines: [
      '冬の朝、窓を開けた。',
      '白い雲が山の向こうに流れる。',
      '静かな町をゆっくり歩いた。',
    ],
  },
  {
    id: 'mixed-writing',
    model: 'jpn+eng',
    mixed: true,
    lines: [
      '資料整理の記録',
      '冬の調査報告書',
      'Archive record 2026',
      'Fictional document',
    ],
  },
  {
    id: 'low-resolution-ja',
    model: 'jpn',
    dpi: 85,
    lines: [
      '請求明細書',
      '請求日 2026年12月21日',
      '合計金額 ¥48,600',
      '口座番号 0001234',
      '架空商事株式会社',
    ],
  },
  {
    id: 'complex-table',
    model: 'eng',
    cells: [
      ['Category', 'Details', 'Number', 'Amount'],
      ['Supplies', 'A4 paper', '12', '$24.00'],
      ['Supplies', 'Ink cartridge', '3', '$90.00'],
      ['Service', 'Local delivery', '1', '$18.50'],
      ['Total', '', '16', '$132.50'],
    ],
  },
];
const dev = process.env.PDFNEKO_DEV_ROOT;
const executable = process.env.PDFNEKO_NATIVE_EXE;
const mixedOnly = process.argv.includes('--mixed-only');
assert.ok(dev && executable);
const evidence = join(
  dev,
  'test-output',
  'beta04-business-ocr',
  String(Date.now()),
);
await mkdir(evidence, { recursive: true });
const printBrowser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});
try {
  const page = await printBrowser.newPage();
  await page.route('**/*', (route) => route.abort());
  for (const entry of mixedOnly
    ? cases.filter((item) => item.id === 'contract-scan')
    : cases) {
    const body = entry.cells
      ? table(entry.cells)
      : entry.columns
        ? `<main class="columns">${entry.columns.map((lines) => `<section>${paragraphs(lines)}</section>`).join('')}</main>`
        : entry.mixed
          ? `<main class="columns"><section class="vertical">${paragraphs(entry.lines.slice(0, 2))}</section><section>${paragraphs(entry.lines.slice(2))}</section></main>`
          : `<main class="${entry.vertical ? 'vertical' : ''}">${paragraphs(entry.lines)}</main>`;
    const printed = join(evidence, `${entry.id}-printed.pdf`);
    await page.setContent(
      `<!doctype html><html lang="${entry.model.startsWith('jpn') ? 'ja' : entry.model === 'kor' ? 'ko' : 'en'}"><meta charset="utf-8"><style>@page{size: A5;margin:12mm}body{font:18px Arial,"Yu Gothic","Malgun Gothic",sans-serif;color:#181818}p{margin:0 0 20px}main>p:first-child{font-weight:700;font-size:24px}.columns{display:flex;gap:28px}.columns section{flex:1}.vertical{writing-mode:vertical-rl;height:420px;margin-left:auto}table{border-collapse:collapse;width:100%;font-size:16px}td{padding:10px 6px;border:1px solid #555}tr:first-child{background:#eee;font-weight:bold}</style>${body}</html>`,
    );
    await page.pdf({
      path: printed,
      preferCSSPageSize: true,
      printBackground: true,
    });
    const image = execFileSync(
      'pdftoppm',
      ['-f', '1', '-l', '1', '-r', String(entry.dpi ?? 170), '-png', printed],
      { windowsHide: true, maxBuffer: 16 * 1024 * 1024 },
    );
    const source = join(evidence, `${entry.id}.pdf`);
    await writeFile(
      source,
      await scannedOcrPdf(image, 1, false, {
        width: image.readUInt32BE(16),
        height: image.readUInt32BE(20),
      }),
    );
  }
} finally {
  await printBrowser.close();
}

const results = [];
const writeReport = async (extra = {}) =>
  writeFile(
    join(evidence, 'report.json'),
    JSON.stringify({ evidence, results, ...extra }, null, 2),
  );
const tool = (command, args, encoding) =>
  execFileSync(command, args, {
    encoding,
    windowsHide: true,
    maxBuffer: 16 * 1024 * 1024,
  });
const fold = (value) => value.replace(/\s/gu, '');
const raster = (file) =>
  tool('pdftoppm', ['-f', '1', '-l', '1', '-r', '72', '-png', file]);
const report = await betaApp(
  { executable, profile: join(evidence, 'profile') },
  async ({ page, control, dialog }) => {
    await control('workspace.language').selectOption('en');
    for (const entry of mixedOnly ? [] : cases) {
      const source = join(evidence, `${entry.id}.pdf`);
      const original = await readFile(source);
      await dialog(control('document.open'), source);
      await expect(
        page.locator(
          '.pdf-page[data-page="1"] .canvas-surface[data-render-state="ready"]',
        ),
      ).toBeVisible();
      await control('ocr.open').click();
      await control('ocr.language').selectOption(entry.model);
      if (entry.vertical)
        await control('ocr.writing-direction').selectOption('vertical');
      if (entry.cells || entry.columns || entry.mixed) {
        await control('ocr.layout.advanced').click();
        await control('ocr.layout.enable').check();
      }
      const began = performance.now();
      await control('ocr.start').click();
      await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
        timeout: 90000,
      });
      const recognized = await control('ocr.preview').inputValue();
      const truth = entry.cells?.flat() ?? entry.columns?.flat() ?? entry.lines;
      const row = {
        ...entry,
        recognized,
        ocrMs: performance.now() - began,
        metrics: accuracy({ lines: truth, models: entry.model }, recognized),
        sourceHash: createHash('sha256').update(original).digest('hex'),
      };
      if (entry.cells) {
        const cells = await page
          .locator('[data-control^="ocr.layout.cell-"]')
          .allTextContents();
        row.table = {
          recognizedCells: cells,
          expectedCells: entry.cells.flat(),
          exactByPosition: cells.filter(
            (cell, index) =>
              fold(cell === '—' ? '' : cell) ===
              fold(entry.cells.flat()[index] ?? ''),
          ).length,
        };
      }
      await control('ocr.preview').scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(evidence, `${entry.id}-review.png`) });
      if (await control('ocr.save-searchable').isEnabled()) {
        const output = join(evidence, `${entry.id}-searchable.pdf`);
        await dialog(control('ocr.save-searchable'), output);
        await expect
          .poll(
            () =>
              stat(output).then(
                (value) => value.size,
                () => 0,
              ),
            { timeout: 30000 },
          )
          .toBeGreaterThan(0);
        await expect(control('ocr.save-searchable')).toBeEnabled();
        tool('qpdf', ['--check', output]);
        const extracted = tool(
          'pdftotext',
          ['-raw', '-enc', 'UTF-8', output, '-'],
          'utf8',
        );
        row.output = {
          extracted,
          pixelsEqual: raster(source).equals(raster(output)),
          exactCharacters:
            [...fold(extracted)].sort().join('') ===
            [...fold(recognized)].sort().join(''),
          bytes: (await stat(output)).size,
        };
        assert.ok(
          row.output.pixelsEqual && row.output.exactCharacters,
          entry.id,
        );
      } else row.output = { excluded: true };
      assert.deepEqual(await readFile(source), original);
      await control('document.close').click();
      await expect.poll(() => page.workers().length).toBe(0);
      results.push(row);
      await writeReport();
      console.log(
        JSON.stringify({
          id: entry.id,
          metrics: row.metrics,
          table: row.table,
          output: row.output,
        }),
      );
    }
    // A business scan with an existing text layer on only one page. A safe
    // default skip must preserve that text and still OCR the second page.
    const scanned = await PDFDocument.load(
      await readFile(join(evidence, 'contract-scan.pdf')),
    );
    const mixed = await PDFDocument.create();
    // Separate copier invocations keep the two page content arrays independent.
    mixed.addPage((await mixed.copyPages(scanned, [0]))[0]);
    mixed.addPage((await mixed.copyPages(scanned, [0]))[0]);
    const { x, y } = mixed.getPage(0).getCropBox();
    mixed.getPage(0).drawText('Existing reference ONLY-8172', {
      x: x + 24,
      y: y + 24,
      size: 10,
    });
    const mixedSource = join(evidence, 'mixed-existing-text.pdf');
    const mixedOutput = join(evidence, 'mixed-existing-text-searchable.pdf');
    const original = Buffer.from(await mixed.save());
    await writeFile(mixedSource, original);
    const extractPage = (file, number) =>
      tool(
        'pdftotext',
        ['-f', number, '-l', number, '-enc', 'UTF-8', file, '-'],
        'utf8',
      );
    assert.equal(
      fold(extractPage(mixedSource, '1')),
      'ExistingreferenceONLY-8172',
    );
    assert.equal(fold(extractPage(mixedSource, '2')), '');
    await dialog(control('document.open'), mixedSource);
    await expect(
      page.locator(
        '.pdf-page[data-page="1"] .canvas-surface[data-render-state="ready"]',
      ),
    ).toBeVisible();
    await control('ocr.open').click();
    await control('ocr.language').selectOption('eng');
    await control('ocr.scope').selectOption('all');
    await control('ocr.skip-text').check();
    await control('ocr.start').click();
    await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
      timeout: 90000,
    });
    await expect(
      page.getByText(
        'Pages ready for searchable output: 1. Excluded or incomplete: 1.',
        { exact: true },
      ),
    ).toBeVisible();
    await dialog(control('ocr.save-searchable'), mixedOutput);
    await expect
      .poll(() =>
        stat(mixedOutput).then(
          (value) => value.size,
          () => 0,
        ),
      )
      .toBeGreaterThan(0);
    await expect(control('ocr.save-searchable')).toBeEnabled();
    tool('qpdf', ['--check', mixedOutput]);
    assert.equal(
      fold(extractPage(mixedOutput, '1')),
      'ExistingreferenceONLY-8172',
    );
    assert.match(extractPage(mixedOutput, '2'), /Sample service agreement/u);
    for (const number of ['1', '2']) {
      const render = (file) =>
        tool('pdftoppm', [
          '-f',
          number,
          '-l',
          number,
          '-r',
          '72',
          '-png',
          file,
        ]);
      assert.deepEqual(render(mixedSource), render(mixedOutput));
    }
    assert.deepEqual(await readFile(mixedSource), original);
    await control('document.close').click();
    await expect.poll(() => page.workers().length).toBe(0);
    results.push({
      id: 'mixed-existing-text',
      skippedExistingPage: true,
      secondPageRecognized: true,
      sourcePreserved: true,
      pixelsEqual: true,
    });
    await writeReport();
    return { cases: results.length };
  },
);
await writeReport(report);
console.log(JSON.stringify({ evidence, ...report }));
