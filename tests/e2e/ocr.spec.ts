import { expect, test, type Page } from '@playwright/test';
import { ocrImage, scannedOcrPdf } from '../fixtures/ocr-fixture';
import { selectLocalFiles } from './file-selection';

function control(page: Page, id: string) {
  return page.locator(`[data-control="ocr.${id}"]`);
}
async function openPdf(page: Page, count: number, rotated = false) {
  const image = await ocrImage(page);
  const buffer = await scannedOcrPdf(image, count, rotated);
  await selectLocalFiles(page.locator('input[accept=".pdf,application/pdf"]'), {
    name: 'scanned-private.pdf',
    mimeType: 'application/pdf',
    buffer,
  });
  await expect(
    page.locator(
      '.pdf-page[data-page="1"] .canvas-surface[data-render-state=ready]',
    ),
  ).toBeVisible();
  return buffer;
}

test('OCR reads a rotated scanned PDF under production CSP without an outbound request', async ({
  page,
  context,
}) => {
  const outside: string[] = [];
  const workers: string[] = [];
  const errors: string[] = [];
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await context.route('**/*', async (route) => {
    const request = route.request();
    if (
      !request.url().startsWith('http://127.0.0.1:4321/') ||
      request.method() !== 'GET'
    ) {
      outside.push(request.url());
      await route.abort();
    } else await route.continue();
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('worker', (worker) => {
    if (worker.url().includes('/ocr/')) workers.push(worker.url());
  });
  await page.goto('/en/');
  await openPdf(page, 2, true);
  const viewportBefore = await page.locator('.pdf-viewport').boundingBox();
  await expect(control(page, 'open')).toHaveAccessibleName(
    'Recognize text (OCR)',
  );
  await expect(control(page, 'open')).toHaveAttribute(
    'title',
    'Recognize text (OCR)',
  );
  expect(
    (await control(page, 'open').boundingBox())!.width,
  ).toBeLessThanOrEqual(44);
  await control(page, 'open').focus();
  await control(page, 'open').press('Enter');
  await expect(control(page, 'close')).toBeFocused();
  const viewportAfter = await page.locator('.pdf-viewport').boundingBox();
  expect(viewportAfter!.height).toBeGreaterThanOrEqual(
    viewportBefore!.height - 2,
  );
  await expect(control(page, 'language')).toHaveValue('eng');
  await control(page, 'scope').selectOption('range');
  await control(page, 'range-end').fill('3');
  await control(page, 'start').click();
  await expect(page.getByRole('alert')).toContainText(/page range/);
  await control(page, 'range-end').fill('2');
  await control(page, 'start').click();
  await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
    timeout: 25_000,
  });
  await expect(control(page, 'preview')).toHaveValue(/Invoice 2048/);
  const overlay = page.locator(
    '.pdf-page[data-page="1"] [data-ocr-overlay="pdf"]',
  );
  expect(await overlay.locator('rect').count()).toBeGreaterThanOrEqual(3);
  const firstRect = overlay.locator('rect').first();
  const viewport = (await overlay.getAttribute('viewBox'))!
    .split(' ')
    .map(Number);
  expect(Number(await firstRect.getAttribute('x')) / viewport[2]!).toBeCloseTo(
    55 / 940,
    1,
  );
  expect(Number(await firstRect.getAttribute('y')) / viewport[3]!).toBeCloseTo(
    65 / 450,
    1,
  );
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect(overlay.locator('rect').first()).toBeVisible();
  await control(page, 'result').selectOption({ label: 'Page 2' });
  await control(page, 'go-to-page').click();
  await expect(
    page.getByRole('textbox', { name: 'Page', exact: true }),
  ).toHaveValue('2');
  await control(page, 'regions').uncheck();
  await expect(overlay).toHaveCount(0);
  await control(page, 'copy').click();
  await expect(page.getByText('Text copied.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    'Invoice 2048',
  );
  expect(workers).toHaveLength(1);
  await expect
    .poll(
      () =>
        page.workers().filter((worker) => worker.url().includes('/ocr/'))
          .length,
    )
    .toBe(0);
  await control(page, 'close').press('Escape');
  await expect(control(page, 'open')).toBeFocused();
  expect(errors).toEqual([]);
  expect(outside).toEqual([]);
});

test('cancels while loading the model, retries without overlap, and discards old document text', async ({
  page,
}) => {
  await page.goto('/en/');
  await openPdf(page, 3);
  let releaseModel!: () => void;
  const waitForCancellation = new Promise<void>((resolve) => {
    releaseModel = resolve;
  });
  let delayed = false;
  await page.route('**/ocr/**/eng.traineddata', async (route) => {
    if (!delayed) {
      delayed = true;
      await waitForCancellation;
    }
    await route.continue().catch(() => {});
  });
  await control(page, 'open').click();
  await control(page, 'start').click();
  await expect.poll(() => delayed).toBe(true);
  await control(page, 'cancel').click();
  releaseModel();
  await expect(page.locator('[data-ocr-stage="cancelled"]')).toBeVisible();
  await expect
    .poll(
      () =>
        page.workers().filter((worker) => worker.url().includes('/ocr/'))
          .length,
    )
    .toBe(0);
  await control(page, 'retry').click();
  await expect(control(page, 'preview')).toHaveValue(/Local recognition/, {
    timeout: 20_000,
  });
  await openPdf(page, 1);
  await expect(control(page, 'preview')).toHaveCount(0);
  await expect(page.locator('[data-ocr-overlay]')).toHaveCount(0);
});

test('recognizes ordinary images in a narrow HiDPI window and reports invalid input', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    ...(baseURL ? { baseURL } : {}),
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    await page.goto('/ko/');
    await expect(control(page, 'open')).toHaveAccessibleName('문자 인식(OCR)');
    await control(page, 'open').tap();
    await expect(control(page, 'writing-direction')).toHaveAccessibleName(
      '쓰기 방향',
    );
    await expect(
      control(page, 'language').locator('option[value="kor"]'),
    ).toHaveText('한국어');
    await expect(
      control(page, 'writing-direction').locator('option[value="vertical"]'),
    ).toHaveText('일본어 세로쓰기');
    expect(
      await page
        .locator('.ocr-panel')
        .evaluate((panel) => panel.scrollWidth - panel.clientWidth),
    ).toBeLessThanOrEqual(1);
    const input = page.locator(
      'input[accept="image/png,image/jpeg,image/webp"]',
    );
    await selectLocalFiles(input, {
      name: 'bad.png',
      mimeType: 'image/png',
      buffer: Buffer.from('invalid image'),
    });
    await expect(page.getByRole('alert')).toContainText(
      '이미지를 열지 못했습니다',
    );
    for (const format of ['jpeg', 'webp'] as const) {
      const buffer = await ocrImage(page, 'clean', format);
      await selectLocalFiles(input, {
        name: `문서画像.${format}`,
        mimeType: `image/${format}`,
        buffer,
      });
      await expect(control(page, 'preview')).toHaveValue(/Invoice 2048/, {
        timeout: 20_000,
      });
      await expect(
        page.locator('[data-ocr-overlay="image"] rect').first(),
      ).toBeVisible();
    }
    const previewUrl = await page
      .locator('.ocr-image-preview img')
      .getAttribute('src');
    expect(previewUrl).toMatch(/^blob:/u);
    await control(page, 'close').tap();
    expect(
      await page.evaluate(
        (url) =>
          new Promise((resolve) => {
            const image = new Image();
            image.onload = () => resolve(false);
            image.onerror = () => resolve(true);
            image.src = url!;
          }),
        previewUrl,
      ),
    ).toBe(true);
    await page.goto('/ja/');
    await expect(control(page, 'open')).toHaveAccessibleName('文字認識（OCR）');
    await openPdf(page, 1);
    await control(page, 'open').tap();
    await expect(control(page, 'language')).toHaveAccessibleName('認識言語');
    await expect(control(page, 'writing-direction')).toHaveAccessibleName(
      '文字の方向',
    );
    await expect(
      control(page, 'writing-direction').locator('option[value="vertical"]'),
    ).toHaveText('日本語の縦書き');
    await control(page, 'scope').selectOption('range');
    await control(page, 'range-start').fill('１');
    await control(page, 'range-end').fill('１');
    await control(page, 'range-end').dispatchEvent('keydown', {
      key: 'Escape',
      isComposing: true,
    });
    await expect(control(page, 'start')).toBeVisible();
    await control(page, 'start').tap();
    await expect(control(page, 'preview')).toHaveValue(/Local recognition/, {
      timeout: 20_000,
    });
  } finally {
    await context.close();
  }
});
