import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { promisify } from 'node:util';
import { expect } from '@playwright/test';
import { betaApp } from './windows_beta_app.mjs';
import { layoutImage, layoutTruth } from '../fixtures/ocr-layout-fixture.ts';
import { scannedOcrPdf } from '../fixtures/ocr-fixture.ts';

const {
  PDFNEKO_NATIVE_EXE: executable,
  WEBVIEW2_USER_DATA_FOLDER: profile,
  PDFNEKO_DEV_ROOT: dev,
  PDFNEKO_PROJECT_ROOT: root,
} = process.env;
assert.ok(executable && profile && dev && root);
const evidence = join(
  dev,
  'test-output',
  'windows-ocr-layout',
  String(Date.now()),
);
await mkdir(evidence, { recursive: true });
const fold = (text) => text.replace(/\s/gu, '');
const extract = (file, mode = '-raw') =>
  execFileSync('pdftotext', ['-enc', 'UTF-8', mode, file, '-'], {
    encoding: 'utf8',
    windowsHide: true,
  });
const render = (file) =>
  execFileSync('pdftoppm', ['-f', '1', '-l', '1', '-r', '72', '-png', file], {
    windowsHide: true,
  });
const check = (file) =>
  execFileSync('qpdf', ['--check', file], { windowsHide: true });
const runPicker = promisify(execFile);
const report = await betaApp(
  { executable, profile },
  async ({ page, control, dialog, workspace, app }) => {
    await page.locator('.locale-picker select').selectOption('en');
    const results = [];
    const sources = [];
    for (const [variant, language] of [
      ['columns', 'eng'],
      ['table', 'eng'],
      ['mixed', 'jpn+eng'],
      ['merged', 'eng'],
    ]) {
      const image = await layoutImage(page, variant);
      const source = join(evidence, `${variant}-original.pdf`);
      const original = await scannedOcrPdf(image.png, 1, false, image);
      await writeFile(source, original);
      sources.push(source);
      await dialog(control('document.open'), source);
      await expect(
        page.locator(
          '.pdf-page[data-page="1"] .canvas-surface[data-render-state=ready]',
        ),
      ).toBeVisible();
      await control('ocr.open').click();
      await control('ocr.language').selectOption(language);
      await control('ocr.layout.advanced').click();
      await control('ocr.layout.enable').check();
      const started = performance.now();
      await control('ocr.start').click();
      await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
        timeout: 75000,
      });
      const ocrMs = performance.now() - started;
      const badge = page.locator('.ocr-layout-region').first();
      await expect(badge.locator('text')).toHaveText('1');
      const colors = await badge.evaluate((region) => ({
        background: globalThis.getComputedStyle(
          region.querySelector('.ocr-layout-label'),
        ).fill,
        number: globalThis.getComputedStyle(region.querySelector('text')).fill,
      }));
      assert.ok(
        !['none', 'rgba(0, 0, 0, 0)', colors.number].includes(
          colors.background,
        ),
      );
      let rawCells;
      if (variant === 'columns') {
        await control('ocr.layout.region').selectOption('2');
        await control('ocr.layout.up').click();
        await control('ocr.layout.cancel').click();
        await control('ocr.layout.region').selectOption('2');
        await control('ocr.layout.up').click();
        await control('ocr.layout.apply').click();
      }
      if (variant === 'table') {
        const cells = page.locator('[data-control^="ocr.layout.cell-"]');
        await expect(cells).toHaveCount(12);
        rawCells = await cells.allTextContents();
        const expected = layoutTruth.table.flat().map((value) => value || '—');
        await writeFile(
          join(evidence, 'table-raw-cells.json'),
          JSON.stringify(rawCells),
        );
        // The native raster previously produced the same I/l ambiguity as
        // the browser borderless fixture. Exercise the user's explicit
        // review path and retain the exact original engine value.
        assert.ok(['Item', 'ltem'].includes(rawCells[0]));
        assert.deepEqual(rawCells.slice(1), expected.slice(1));
        if (rawCells[0] === 'ltem') {
          await control('ocr.layout.cell-0-0').click();
          await page.screenshot({
            path: join(evidence, 'table-before-correction.png'),
          });
          await control('ocr.layout.correct').click();
          await control('ocr.layout.correct-value').fill('Item');
          await control('ocr.layout.correct-apply').click();
          await expect(control('ocr.layout.region-text')).toHaveValue(/ltem/u);
          await control('ocr.layout.apply').click();
        }
        assert.deepEqual(await cells.allTextContents(), expected);
        await control('ocr.layout.cell-2-1').click();
        const clipboard = () =>
          execFileSync(
            'pwsh.exe',
            [
              '-NoProfile',
              '-NonInteractive',
              '-Command',
              '[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false); [Console]::Write((Get-Clipboard -Raw))',
            ],
            { encoding: 'utf8', windowsHide: true },
          ).replace(/\r\n/gu, '\n');
        for (const [id, expectedCopy] of [
          ['ocr.layout.copy-row', 'SECRET\t\t$18.50'],
          ['ocr.layout.copy-column', 'Count\n12\n\n12'],
          [
            'ocr.layout.copy-table',
            layoutTruth.table.map((row) => row.join('\t')).join('\n'),
          ],
        ]) {
          await control(id).click();
          await expect.poll(clipboard).toBe(expectedCopy);
        }
        await control('ocr.layout.cell-2-0').click();
        await control('ocr.layout.retry-cell').click();
        await expect(control('ocr.layout.apply')).toBeEnabled({
          timeout: 35000,
        });
        await control('ocr.layout.apply').click();
      }
      if (variant === 'mixed') {
        const options = await control('ocr.layout.region')
          .locator('option')
          .allTextContents();
        assert.ok(options.some((value) => value.includes('Vertical Japanese')));
        assert.ok(
          options.some((value) => value.includes('Japanese + English')),
        );
      }
      if (variant === 'merged')
        await expect(
          control('ocr.layout.cell-0-0').locator('..'),
        ).toHaveAttribute('colspan', '2');
      const preview = await control('ocr.preview').inputValue();
      const output = join(evidence, `${variant}-searchable.pdf`);
      const saveStarted = performance.now();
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
      const saveMs = performance.now() - saveStarted;
      check(output);
      if (variant === 'mixed')
        assert.equal(
          [...fold(extract(output))].sort().join(''),
          [...fold(preview)].sort().join(''),
        );
      else assert.equal(fold(extract(output)), fold(preview));
      assert.deepEqual(render(output), render(source));
      assert.deepEqual(await readFile(source), original);
      if (variant === 'table' || variant === 'merged')
        assert.equal(fold(preview), fold(layoutTruth[variant].flat().join('')));
      await control(
        variant === 'table' || variant === 'merged'
          ? 'ocr.layout.table'
          : 'ocr.layout.review',
      ).scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(evidence, `${variant}-review.png`) });
      await dialog(control('document.open'), output);
      await expect(
        page.locator('.pdf-page[data-page="1"] [data-text-state=ready]'),
      ).toBeVisible();
      const query =
        variant === 'mixed'
          ? 'Archive notice'
          : variant === 'columns'
            ? 'Alpha evidence'
            : variant === 'table'
              ? 'SECRET'
              : 'Order summary';
      await page
        .getByRole('button', { name: 'Search document', exact: true })
        .click();
      await page.getByRole('searchbox', { name: 'Find text' }).fill(query);
      await expect(
        page.getByRole('status', { name: 'Search results' }),
      ).toContainText('Search complete');
      await expect(page.locator('.text-match.active').first()).toBeVisible();
      await page.screenshot({ path: join(evidence, `${variant}-search.png`) });
      await page.getByRole('searchbox', { name: 'Find text' }).press('Escape');
      await control('document.close').click();
      await expect.poll(() => page.workers().length).toBe(0);
      results.push({
        variant,
        language,
        ocrMs,
        saveMs,
        inputBytes: original.length,
        outputBytes: (await stat(output)).size,
        exactCharacters: true,
        pixelIdentical: true,
        search: true,
        ...(rawCells ? { rawCells } : {}),
        ...(variant === 'table' ? { nativeTsvCopy: true } : {}),
      });
    }
    // Real native multi-file picker and per-file Save As, with an invalid file between valid ones.
    const bad = join(evidence, 'invalid.pdf');
    await writeFile(bad, '%PDF-1.7 invalid');
    await control('ocr.open').click();
    await control('ocr.language').selectOption('eng');
    await control('ocr.batch.open').click();
    await dialog(
      control('ocr.batch.choose'),
      [sources[0], bad, join(dev, 'benchmarks', 'dev20-ocr', 'pages-1.pdf')]
        .map((path) => `"${path}"`)
        .join(' '),
    );
    await expect(page.locator('[data-batch-status="queued"]')).toHaveCount(3);
    const batchStarted = performance.now();
    await control('ocr.batch.start').click();
    const batchOutputs = [];
    const batchRows = page.locator('[data-batch-status]');
    for (const index of [1, 2]) {
      const output = join(evidence, `batch-${index}.pdf`);
      await runPicker(
        'pwsh.exe',
        [
          '-NoProfile',
          '-File',
          join(root, 'tests', 'native', 'windows_picker.ps1'),
          '-AppPid',
          String(app.pid),
          '-FilePath',
          output,
        ],
        { windowsHide: true, timeout: 24000 },
      ).catch(async (error) => {
        await writeFile(
          join(evidence, 'batch-status-on-failure.json'),
          JSON.stringify(await batchRows.allTextContents()),
        );
        await page.screenshot({
          path: join(evidence, 'batch-status-on-failure.png'),
        });
        throw error;
      });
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
      check(output);
      batchOutputs.push(output);
    }
    await expect(page.locator('[data-batch-status="saved"]')).toHaveCount(2, {
      timeout: 45000,
    });
    await expect(page.locator('[data-batch-status="failed"]')).toHaveCount(1);
    assert.ok(
      batchOutputs.some((path) => extract(path).includes('Alpha evidence')),
    );
    assert.ok(
      batchOutputs.some((path) => extract(path).includes('Invoice 2048')),
    );
    const batchMs = performance.now() - batchStarted;
    await control('ocr.batch.retry').click();
    await expect(page.locator('[data-batch-status="failed"]')).toHaveCount(1, {
      timeout: 30000,
    });
    await control('ocr.batch.clear').click();
    await dialog(
      control('ocr.batch.choose'),
      join(dev, 'benchmarks', 'dev20-ocr', 'pages-1.pdf'),
    );
    await control('ocr.batch.start').click();
    await runPicker(
      'pwsh.exe',
      [
        '-NoProfile',
        '-File',
        join(root, 'tests', 'native', 'windows_picker.ps1'),
        '-AppPid',
        String(app.pid),
        '-Cancel',
      ],
      { windowsHide: true, timeout: 24000 },
    );
    await expect(page.locator('[data-batch-status="cancelled"]')).toHaveCount(
      1,
    );
    const retryOutput = join(evidence, 'batch-retried.pdf');
    await dialog(control('ocr.batch.retry'), retryOutput);
    await expect(page.locator('[data-batch-status="saved"]')).toHaveCount(1, {
      timeout: 35000,
    });
    check(retryOutput);
    assert.ok(extract(retryOutput).includes('Invoice 2048'));
    await control('ocr.batch.clear').click();
    await control('ocr.close').click();
    await expect.poll(() => page.workers().length).toBe(0);
    // Permanent removal from generated table, paragraph and mixed-direction outputs.
    await workspace('redact');
    const redactions = [];
    for (const [variant, target, retained] of [
      ['table', 'SECRET', '$42.50'],
      ['columns', 'Alpha evidence', 'Beta evidence'],
      ['mixed', 'Archive notice 2026', '日本語'],
    ]) {
      await dialog(
        control('redaction.open'),
        join(evidence, `${variant}-searchable.pdf`),
      );
      await expect(control('redaction.surface')).toHaveAttribute(
        'data-render-state',
        'ready',
      );
      const query = control('redaction.search-query');
      if (!(await query.isVisible()))
        await page.getByText('Find redaction targets', { exact: true }).click();
      await query.fill(target);
      await control('redaction.search-run').click();
      await control('redaction.search-add-all').click();
      await control('redaction.verify-terms').check();
      await control('redaction.apply').click();
      await control('redaction.confirm').click();
      await expect(control('redaction.save')).toBeEnabled({ timeout: 35000 });
      const redacted = join(evidence, `${variant}-redacted.pdf`);
      await dialog(control('redaction.save'), redacted);
      await expect
        .poll(
          () =>
            stat(redacted).then(
              (value) => value.size,
              () => 0,
            ),
          { timeout: 30000 },
        )
        .toBeGreaterThan(0);
      check(redacted);
      assert.ok(!fold(extract(redacted)).includes(fold(target)));
      assert.ok(fold(extract(redacted)).includes(fold(retained)));
      redactions.push({ variant, target, retained });
    }
    return {
      results,
      batchMs,
      batchOutputs,
      invalidIsolated: true,
      cancelledSaveRetried: true,
      redaction: true,
      redactions,
    };
  },
);
await writeFile(join(evidence, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ...report, evidence }, null, 2));
