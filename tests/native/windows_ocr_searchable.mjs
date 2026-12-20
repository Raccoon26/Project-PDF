import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { betaApp } from './windows_beta_app.mjs';

const {
  PDFNEKO_NATIVE_EXE: executable,
  WEBVIEW2_USER_DATA_FOLDER: profile,
  PDFNEKO_DEV_ROOT: dev,
} = process.env;
assert.ok(executable && profile && dev);
const evidence = join(
  dev,
  'test-output',
  'windows-searchable-ocr',
  String(Date.now()),
);
await mkdir(evidence, { recursive: true });
const cases = [
  ['eng', join(dev, 'benchmarks', 'dev20-ocr', 'pages-1.pdf'), 'Invoice 2048'],
  [
    'jpn+kor+eng',
    join(dev, 'benchmarks', 'dev21-ocr', 'ja-ko-en-1.pdf'),
    '情報交換',
  ],
  [
    'jpn_vert',
    join(dev, 'benchmarks', 'dev21-ocr', 'vertical-rotated.pdf'),
    '窓を開けた',
  ],
];
const skew = process.env.PDFNEKO_QA_SKEW_PDF;
if (skew) cases.push(['eng', skew, 'Invoice 2048', 'eng-skew']);
const notice = process.env.PDFNEKO_QA_JA_NOTICE_PDF;
if (notice) cases.push(['jpn', notice, '施設利用', 'ja-notice']);
const fold = (text) => text.replace(/\s/gu, '');
const extract = (file, number = '1') =>
  execFileSync(
    'pdftotext',
    ['-f', number, '-l', number, '-enc', 'UTF-8', file, '-'],
    { encoding: 'utf8', windowsHide: true },
  );
const render = (file, number = '1') =>
  execFileSync(
    'pdftoppm',
    ['-f', number, '-l', number, '-r', '72', '-png', file],
    {
      windowsHide: true,
    },
  );
const resourceSample = (pid) =>
  JSON.parse(
    execFileSync(
      'pwsh.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        String.raw`$ids=@([int]$env:PDFNEKO_QA_PID; Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Where-Object {$_.CommandLine -and $_.CommandLine.Contains($env:PDFNEKO_QA_PROFILE,[StringComparison]::OrdinalIgnoreCase)} | ForEach-Object {[int]$_.ProcessId}) | Sort-Object -Unique
$p=@(Get-Process -Id $ids -ErrorAction SilentlyContinue)
[ordered]@{processes=$p.Count;cpuMs=1000*($p|Measure-Object CPU -Sum).Sum;workingSet=($p|Measure-Object WorkingSet64 -Sum).Sum;privateBytes=($p|Measure-Object PrivateMemorySize64 -Sum).Sum}|ConvertTo-Json -Compress`,
      ],
      {
        encoding: 'utf8',
        windowsHide: true,
        env: {
          ...process.env,
          PDFNEKO_QA_PID: String(pid),
          PDFNEKO_QA_PROFILE: profile,
        },
      },
    ),
  );
const report = await betaApp(
  { executable, profile },
  async ({ page, control, dialog, workspace, app }) => {
    await page.locator('.locale-picker select').selectOption('en');
    await workspace('viewer');
    const results = [];
    for (const [model, source, query, variant = model] of cases) {
      const original = await readFile(source);
      await dialog(control('document.open'), source);
      await expect(
        page.locator(
          '.pdf-page[data-page="1"] .canvas-surface[data-render-state=ready]',
        ),
      ).toBeVisible();
      await control('ocr.open').click();
      if (model === 'jpn_vert')
        await control('ocr.writing-direction').selectOption('vertical');
      else await control('ocr.language').selectOption(model);
      if (variant === 'eng-skew') {
        await control('ocr.preparation-options').click();
        await control('ocr.preparation-mode').selectOption('custom');
        await control('ocr.deskew').check();
      }
      const before = resourceSample(app.pid);
      const started = globalThis.performance.now();
      await control('ocr.start').click();
      await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
        timeout: 45_000,
      });
      const expected = fold(await control('ocr.preview').inputValue());
      const ocrMs = globalThis.performance.now() - started;
      const recognized = resourceSample(app.pid);
      const output = join(evidence, variant.replaceAll('+', '-') + '.pdf');
      const saveStarted = globalThis.performance.now();
      await dialog(control('ocr.save-searchable'), output);
      await expect
        .poll(
          () =>
            stat(output).then(
              (f) => f.size,
              () => 0,
            ),
          { timeout: 30_000 },
        )
        .toBeGreaterThan(0);
      await expect(control('ocr.save-searchable')).toBeEnabled();
      const saveMs = globalThis.performance.now() - saveStarted;
      const saved = resourceSample(app.pid);
      execFileSync('qpdf', ['--check', output], { windowsHide: true });
      assert.equal(fold(extract(output)), expected);
      assert.deepEqual(render(source), render(output));
      assert.deepEqual(await readFile(source), original);
      await dialog(control('document.open'), output);
      await expect(
        page.locator('.pdf-page[data-page="1"] [data-text-state=ready]'),
      ).toBeVisible();
      await page
        .getByRole('button', { name: 'Search document', exact: true })
        .click();
      await page.getByRole('searchbox', { name: 'Find text' }).fill(query);
      await expect(
        page.getByRole('status', { name: 'Search results' }),
      ).toContainText('Search complete');
      await expect(page.locator('.text-match.active').first()).toBeVisible();
      await page.screenshot({
        path: join(evidence, variant.replaceAll('+', '-') + '-search.png'),
      });
      await page.getByRole('searchbox', { name: 'Find text' }).press('Escape');
      if (variant === 'eng') {
        const span = page
          .locator('.pdf-page[data-page="1"] .textLayer span')
          .filter({ hasText: 'Invoice' })
          .first();
        await span.scrollIntoViewIfNeeded();
        const bounds = await span.boundingBox();
        assert.ok(bounds);
        await page.mouse.move(bounds.x + 1, bounds.y + bounds.height / 2);
        await page.mouse.down();
        await page.mouse.move(
          bounds.x + bounds.width - 1,
          bounds.y + bounds.height / 2,
          { steps: 8 },
        );
        await page.mouse.up();
        await expect
          .poll(() =>
            page.evaluate(() => globalThis.getSelection()?.toString()),
          )
          .toContain('Invoice');
        await page.keyboard.press('Control+c');
        const pasted = execFileSync(
          'pwsh.exe',
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            '[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false); [Console]::Write((Get-Clipboard -Raw))',
          ],
          { encoding: 'utf8', windowsHide: true },
        );
        assert.match(pasted, /Invoice/u);
      }
      results.push({
        model: variant,
        originalBytes: original.length,
        outputBytes: (await stat(output)).size,
        ocrMs,
        saveMs,
        resources: { before, recognized, saved },
        exactExtraction: true,
        pixelIdentical: true,
        search: true,
      });
      if (model === 'jpn_vert') {
        await control('ocr.open').click();
        await control('ocr.writing-direction').selectOption('vertical');
        await control('ocr.scope').selectOption('all');
        await control('ocr.skip-text').check();
        await control('ocr.start').click();
        await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
          timeout: 45_000,
        });
        await expect(
          page.getByText(
            'Pages ready for searchable output: 1. Excluded or incomplete: 1.',
            { exact: true },
          ),
        ).toBeVisible();
        await control('ocr.result').selectOption('2');
        const pageTwo = await control('ocr.preview').inputValue();
        assert.ok(fold(pageTwo).includes(fold(query)));
        const intermediate = await readFile(output);
        await dialog(control('ocr.save-searchable'));
        await expect(control('ocr.save-searchable')).toBeEnabled();
        await expect(control('ocr.preview')).toHaveValue(pageTwo);
        assert.deepEqual(await readFile(output), intermediate);
        const repeated = join(evidence, 'jpn_vert-complete.pdf');
        await dialog(control('ocr.save-searchable'), repeated);
        await expect(control('ocr.save-searchable')).toBeEnabled();
        execFileSync('qpdf', ['--check', repeated], { windowsHide: true });
        assert.equal(fold(extract(repeated)), expected);
        assert.equal(fold(extract(repeated, '2')), fold(pageTwo));
        assert.deepEqual(render(source), render(repeated));
        assert.deepEqual(render(source, '2'), render(repeated, '2'));
        const fonts = execFileSync('pdffonts', [repeated], {
          encoding: 'utf8',
          windowsHide: true,
        });
        assert.equal(
          new Set(fonts.match(/[A-Z]{6}\+NotoSansCJKjp-Regular/gu)).size,
          2,
        );
        results.push({
          model: 'jpn_vert-second-pass',
          sourceBytes: intermediate.length,
          outputBytes: (await stat(repeated)).size,
          exactExtraction: true,
          pixelIdentical: true,
          cancelledNativeSave: true,
          distinctSubsetTags: true,
        });
      }
      await control('document.close').click();
      await expect.poll(() => page.workers().length).toBe(0);
    }
    return results;
  },
);
await writeFile(join(evidence, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ...report, evidence }, null, 2));
