import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { expect } from '@playwright/test';
import { betaApp } from './windows_beta_app.mjs';

const {
  PDFNEKO_NATIVE_EXE: executable,
  WEBVIEW2_USER_DATA_FOLDER: profile,
  PDFNEKO_DEV_ROOT: dev,
} = process.env;
assert.ok(executable && profile && dev);
const source = join(dev, 'benchmarks', 'dev20-ocr');
const evidence = join(dev, 'test-output', 'windows-ocr', String(Date.now()));
await mkdir(evidence, { recursive: true });
const pdf = join(source, 'rotated-crop.pdf');
const original = await readFile(pdf);
const report = await betaApp(
  { executable, profile },
  async ({ page, control, dialog, workspace }) => {
    await page.locator('.locale-picker select').selectOption('en');
    await workspace('viewer');
    await dialog(control('document.open'), pdf);
    await expect(
      page.locator(
        '.pdf-page[data-page="1"] .canvas-surface[data-render-state=ready]',
      ),
    ).toBeVisible();
    await control('ocr.open').click();
    await control('ocr.scope').selectOption('range');
    await control('ocr.range-end').fill('2');
    await control('ocr.start').click();
    await expect(control('ocr.preview')).toHaveValue(/Invoice 2048/);
    await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible();
    await control('ocr.result').selectOption({ label: 'Page 2' });
    await control('ocr.go-to-page').click();
    await expect(
      page.getByRole('textbox', { name: 'Page', exact: true }),
    ).toHaveValue('2');
    await expect(
      page
        .locator('.pdf-page[data-page="2"] [data-ocr-overlay="pdf"] rect')
        .first(),
    ).toBeVisible();
    await control('ocr.copy').click();
    await expect(page.getByText('Text copied.')).toBeVisible();
    const { stdout: clipboard } = await promisify(execFile)(
      'pwsh.exe',
      ['-NoProfile', '-NonInteractive', '-Command', 'Get-Clipboard -Raw'],
      { windowsHide: true, timeout: 10_000 },
    );
    assert.ok(
      clipboard.includes('Invoice 2048'),
      'The Windows clipboard did not contain the synthetic OCR text.',
    );
    await expect(
      page.locator('.pdf-page[data-page="2"] .text-notice'),
    ).toHaveText('No selectable text on this page.');
    await control('ocr.preview').scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(evidence, 'pdf-ocr-installed.png') });

    // Cancelling on a larger document also exercises the native PDF source lease.
    await dialog(control('document.open'), join(source, 'pages-10.pdf'));
    await expect(control('ocr.preview')).toHaveCount(0);
    await control('ocr.open').click();
    await control('ocr.scope').selectOption('range');
    await control('ocr.range-end').fill('10');
    await control('ocr.start').click();
    await control('ocr.cancel').click();
    await expect(page.locator('[data-ocr-stage="cancelled"]')).toBeVisible();
    await expect
      .poll(
        () =>
          page.workers().filter((worker) => worker.url().includes('/ocr/'))
            .length,
      )
      .toBe(0);
    await control('ocr.retry').click();
    await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
      timeout: 40_000,
    });
    await expect(control('ocr.result').locator('option')).toHaveCount(10);
    await expect(control('ocr.preview')).toHaveValue(/Local recognition/);
    await dialog(control('ocr.image'), join(source, 'clean.png'));
    await expect(control('ocr.preview')).toHaveValue(/Invoice 2048/);
    await expect(
      page.locator('[data-ocr-overlay="image"] rect').first(),
    ).toBeVisible();
    await page.screenshot({ path: join(evidence, 'image-ocr-installed.png') });
    await control('document.close').click();
    await expect(control('ocr.preview')).toHaveCount(0);
    assert.deepEqual(await readFile(pdf), original);
    return {
      pagesRecognizedAfterRetry: 10,
      readOnlySource: true,
      clipboard: true,
    };
  },
);
await writeFile(join(evidence, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ...report, evidence }, null, 2));
