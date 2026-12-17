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
const source = join(dev, 'benchmarks', 'dev21-ocr');
const preprocessing = process.argv.includes('--preprocessing');
const adjusted = join(dev, 'benchmarks', 'dev22-ocr');
const evidence = join(
  dev,
  'test-output',
  preprocessing ? 'windows-ocr-preprocessing' : 'windows-ocr-multilingual',
  String(Date.now()),
);
await mkdir(evidence, { recursive: true });
const expected = [
  ['en-office', 'eng', /Office payment confirmation/u],
  ['ja-en-shipping', 'jpn+eng', /発送案内.*TrackIDPN-7135/u],
  ['ko-en-receipt', 'kor+eng', /교환안내.*ReturnIDKP-2920/u],
  ['ja-ko-en', 'jpn+kor+eng', /情報交換.*자료교환.*ReviewproductbatchNP-2026/u],
  ['ja-contract', 'jpn', /業務委託契約書.*システム保守/u],
  ['ko-address', 'kor', /고객안내및배송확인서.*02-1234-5678/u],
];
const noSpace = (value) => value.replace(/\s/gu, '');
const verticalFile = join(source, 'vertical-rotated.pdf');
const original = await readFile(verticalFile);
const report = await betaApp(
  { executable, profile },
  async ({ page, control, dialog, workspace }) => {
    await page.locator('.locale-picker select').selectOption('en');
    await workspace('viewer');
    await control('ocr.open').click();
    let workersStarted = 0;
    page.on('worker', (worker) => {
      if (worker.url().includes('/ocr/')) workersStarted++;
    });
    const activeWorkers = () =>
      page
        .workers()
        .filter((worker) =>
          /\/ocr\/|ocr-preparation-worker/u.test(worker.url()),
        ).length;
    const finished = page.locator('[data-ocr-stage="finished"]');
    const preview = control('ocr.preview');
    for (const [sample, model, text] of expected) {
      await control('ocr.language').selectOption(model);
      await dialog(control('ocr.image'), join(source, `${sample}.png`));
      await expect(finished).toBeVisible({ timeout: 40_000 });
      const recognized = await preview.inputValue();
      assert.match(model === 'eng' ? recognized : noSpace(recognized), text);
      await expect(
        page.locator('[data-ocr-overlay="image"] rect').first(),
      ).toBeVisible();
      await expect.poll(activeWorkers).toBe(0);
      if (model === 'jpn+kor+eng') {
        await preview.scrollIntoViewIfNeeded();
        await page.screenshot({ path: join(evidence, 'mixed-text-image.png') });
      }
    }
    await dialog(control('document.open'), verticalFile);
    await expect(preview).toHaveCount(0);
    await control('ocr.open').click();
    await control('ocr.writing-direction').selectOption('vertical');
    await control('ocr.scope').selectOption('range');
    await control('ocr.range-end').fill('2');
    await control('ocr.start').click();
    await expect(finished).toBeVisible({ timeout: 45_000 });
    await expect(control('ocr.result').locator('option')).toHaveCount(2);
    await control('ocr.result').selectOption({ label: 'Page 2' });
    await control('ocr.go-to-page').click();
    const displayed = await preview.inputValue();
    assert.match(
      noSpace(displayed),
      /窓を開けた。.*町に.*降る。.*白い屋根が遠くまで続く。.*天気だ。/u,
    );
    const rectangles = page.locator(
      '.pdf-page[data-page="2"] [data-ocr-overlay="pdf"] rect',
    );
    await expect(rectangles).toHaveCount(4);
    const columns = await rectangles.evaluateAll((items) =>
      items.map((item) => Number(item.getAttribute('x'))),
    );
    assert.deepEqual(
      columns,
      columns.toSorted((left, right) => right - left),
    );
    await control('ocr.copy').click();
    await expect(page.getByText('Text copied.')).toBeVisible();
    const { stdout: clipboard } = await promisify(execFile)(
      'pwsh.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        '[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false); [Console]::Write((Get-Clipboard -Raw))',
      ],
      { windowsHide: true, timeout: 10000 },
    );
    assert.equal(clipboard.replace(/\r\n/gu, '\n'), displayed);
    await preview.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: join(evidence, 'vertical-pdf-with-regions.png'),
    });

    await dialog(control('document.open'), join(source, 'ko-office-10.pdf'));
    await expect(preview).toHaveCount(0);
    await control('ocr.open').click();
    await control('ocr.language').selectOption('kor');
    await control('ocr.scope').selectOption('range');
    await control('ocr.range-end').fill('10');
    await control('ocr.start').click();
    await control('ocr.cancel').click();
    await expect(page.locator('[data-ocr-stage="cancelled"]')).toBeVisible();
    await expect.poll(activeWorkers).toBe(0);
    await control('ocr.retry').click();
    await expect(finished).toBeVisible({ timeout: 60_000 });
    await expect(control('ocr.result').locator('option')).toHaveCount(10);
    await expect(
      control('ocr.result').locator('option').filter({ hasText: / · /u }),
    ).toHaveCount(0);
    await control('ocr.result').selectOption({ label: 'Page 10' });
    await expect(preview).toHaveValue(/업무 협조 요청서/u);
    await control('document.close').click();
    await expect(preview).toHaveCount(0);
    await expect.poll(activeWorkers).toBe(0);
    assert.deepEqual(await readFile(verticalFile), original);
    if (preprocessing) {
      await control('ocr.open').click();
      await control('ocr.language').selectOption('jpn');
      const negative = join(adjusted, 'ja-inverted.png');
      const sourceImage = await readFile(negative);
      await dialog(control('ocr.image'), negative);
      await expect(finished).toBeVisible({ timeout: 40_000 });
      await expect(preview).toHaveValue(/住民票/u);
      await control('ocr.preparation-options').click();
      await control('ocr.preview-image').click();
      await expect(control('ocr.preview-processed')).toBeEnabled();
      await control('ocr.preview-processed').click();
      const combined = page.locator('.ocr-region-preview img');
      await expect(combined).toHaveAttribute('alt', 'After');
      await combined.scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(evidence, 'negative-after.png') });
      await control('ocr.preview-original').click();
      await expect(combined).toHaveAttribute('alt', 'Before');
      await page.screenshot({ path: join(evidence, 'negative-before.png') });
      await control('ocr.preview-close').click();
      assert.deepEqual(await readFile(negative), sourceImage);

      await control('ocr.preparation-mode').selectOption('custom');
      await control('ocr.language').selectOption('eng');
      await control('ocr.turn').selectOption('270');
      await dialog(control('ocr.image'), join(adjusted, 'en-quarter.png'));
      await expect(finished).toBeVisible({ timeout: 40_000 });
      await expect(preview).toHaveValue(
        /Office inventory summary[\s\S]*\$186\.95/u,
      );
      await control('ocr.turn').selectOption('0');
      await control('ocr.deskew').check();
      await control('ocr.writing-direction').selectOption('vertical');
      await dialog(
        control('ocr.image'),
        join(adjusted, 'ja-vertical-skew.png'),
      );
      await expect(finished).toBeVisible({ timeout: 40_000 });
      await expect(
        page.locator('[data-ocr-overlay="image"] polygon').first(),
      ).toBeVisible();
      assert.match(noSpace(await preview.inputValue()), /山の上に月が見える/u);
      await preview.scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(evidence, 'vertical-deskew.png') });

      const mixed = join(adjusted, 'mixed-region.pdf');
      const sourcePdf = await readFile(mixed);
      await dialog(control('document.open'), mixed);
      await expect(preview).toHaveCount(0);
      await control('ocr.open').click();
      await control('ocr.preparation-options').click();
      await control('ocr.preview-page').click();
      const area = control('ocr.region-drag');
      await area.scrollIntoViewIfNeeded();
      const bounds = await area.boundingBox();
      assert.ok(bounds);
      await page.mouse.move(
        bounds.x + bounds.width * 0.03,
        bounds.y + bounds.height * 0.82,
      );
      await page.mouse.down();
      await page.mouse.move(
        bounds.x + bounds.width * 0.73,
        bounds.y + bounds.height * 0.96,
        { steps: 8 },
      );
      await page.mouse.up();
      await control('ocr.region-run').click();
      await expect(finished).toBeVisible({ timeout: 45_000 });
      await expect(preview).toHaveValue(/Archive notice 2026/u);
      await expect(
        page.locator('[data-ocr-overlay="pdf"] :is(rect,polygon)'),
      ).toHaveCount(1);
      await preview.scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(evidence, 'mixed-footer-area.png') });
      await control('document.close').click();
      await expect(preview).toHaveCount(0);
      await expect.poll(activeWorkers).toBe(0);
      assert.deepEqual(await readFile(mixed), sourcePdf);
    }
    return {
      languages: expected.map(([, model]) => model),
      verticalPages: 2,
      clipboard: true,
      retriedKoreanPages: 10,
      readOnlySource: true,
      preprocessing,
      workersStarted,
      workersAfterClose: activeWorkers(),
    };
  },
);
await writeFile(join(evidence, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ...report, evidence }, null, 2));
