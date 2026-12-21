import { expect, test, type Page } from '@playwright/test';
import {
  multilingualOcrImage,
  multilingualSamples,
} from '../fixtures/multilingual-ocr-fixture';
import { scannedOcrPdf } from '../fixtures/ocr-fixture';
import { selectLocalFiles } from './file-selection';

const control = (page: Page, name: string) =>
  page.locator(`[data-control="${name}"]`);
const ocr = (page: Page, name: string) => control(page, `ocr.${name}`);
const pdfInput = (page: Page) =>
  page.locator('input[accept=".pdf,application/pdf"]');
const imageInput = (page: Page) =>
  page.locator('input[accept="image/png,image/jpeg,image/webp"]');
const normal = (text: string) => text.replace(/\s/gu, '');

for (const [index, phrases] of [
  ['施設利用に関するお知らせ', '東京都千代田区日比谷公園'],
  ['고객안내및배송확인서', '02-1234-5678'],
  ['発送案内', 'TrackIDPN-7135'],
  ['교환안내', 'ReturnIDKP-2920'],
  ['情報交換', '자료교환', 'ReviewproductbatchNP-2026'],
].entries()) {
  const ids = [
    'ja-notice',
    'ko-address',
    'ja-en-shipping',
    'ko-en-receipt',
    'ja-ko-en',
  ];
  const sample = multilingualSamples.find((entry) => entry.id === ids[index])!;
  test(`reads ${sample.models} with the packaged local models`, async ({
    page,
  }) => {
    const requests: { origin: string; method: string }[] = [];
    const models: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.pathname.endsWith('.traineddata'))
        models.push(url.pathname.split('/').at(-1)!);
      if (
        !['blob:', 'data:'].includes(url.protocol) &&
        (url.origin !== 'http://127.0.0.1:4321' || request.method() !== 'GET')
      )
        requests.push({ origin: url.origin, method: request.method() });
    });
    await page.route('**/*', async (route) => {
      if (
        route.request().url().startsWith('http://127.0.0.1:4321/') &&
        route.request().method() === 'GET'
      )
        await route.continue();
      else await route.abort();
    });
    await page.goto('/en/');
    const { png } = await multilingualOcrImage(page, sample);
    await ocr(page, 'open').click();
    await ocr(page, 'language').selectOption(sample.models);
    await selectLocalFiles(imageInput(page), {
      name: '合成 테스트.png',
      mimeType: 'image/png',
      buffer: png,
    });
    await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
      timeout: 30_000,
    });
    const recognized = normal(await ocr(page, 'preview').inputValue());
    for (const phrase of phrases) expect(recognized).toContain(phrase);
    await expect(
      page.locator('[data-ocr-overlay="image"] rect').first(),
    ).toBeVisible();
    await expect
      .poll(
        () =>
          page.workers().filter((worker) => worker.url().includes('/ocr/'))
            .length,
      )
      .toBe(0);
    expect(models.sort()).toEqual(
      sample.models
        .split('+')
        .map((model) => `${model}.traineddata`)
        .sort(),
    );
    expect(requests).toEqual([]);
    await ocr(page, 'language').selectOption('eng');
    await expect(ocr(page, 'preview')).toHaveCount(0);
    await expect(page.locator('[data-ocr-overlay]')).toHaveCount(0);
  });
}

test('vertical Japanese reads right to left on a rotated crop and copies the same order', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/en/');
  const sample = multilingualSamples.find(
    (entry) => entry.id === 'vertical-book',
  )!;
  const { png, boxes } = await multilingualOcrImage(page, sample);
  const pdf = await scannedOcrPdf(png, 2, true, { width: 940, height: 600 });
  await selectLocalFiles(pdfInput(page), {
    name: 'vertical-synthetic.pdf',
    mimeType: 'application/pdf',
    buffer: pdf,
  });
  await expect(
    page.locator(
      '.pdf-page[data-page="1"] .canvas-surface[data-render-state=ready]',
    ),
  ).toBeVisible();
  await ocr(page, 'open').click();
  await ocr(page, 'writing-direction').focus();
  await ocr(page, 'writing-direction').press('ArrowDown');
  await expect(ocr(page, 'writing-direction')).toHaveValue('vertical');
  await expect(ocr(page, 'language')).toHaveCount(0);
  await ocr(page, 'start').press('Enter');
  await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
    timeout: 30_000,
  });
  const result = await ocr(page, 'preview').inputValue();
  expect(normal(result)).toMatch(
    /窓を開けた。.*町に.*降る。.*白い屋根が遠くまで続く。.*天気だ。/u,
  );
  const overlay = page.locator(
    '.pdf-page[data-page="1"] [data-ocr-overlay="pdf"]',
  );
  await expect(overlay.locator('rect')).toHaveCount(4);
  const bounds = await overlay.locator('rect').evaluateAll((elements) =>
    elements.map((element) => {
      const rectangle = element as SVGRectElement;
      const viewport = rectangle.ownerSVGElement!.viewBox.baseVal;
      return {
        x: rectangle.x.baseVal.value / viewport.width,
        y: rectangle.y.baseVal.value / viewport.height,
        height: rectangle.height.baseVal.value / viewport.height,
      };
    }),
  );
  for (const [index, bound] of bounds.entries()) {
    const expected = boxes[index]!;
    expect(bound.x).toBeCloseTo(expected[0]! / 940, 1);
    expect(bound.y).toBeCloseTo(expected[1]! / 600, 1);
    expect(bound.height).toBeGreaterThan(0.3);
  }
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect(overlay.locator('rect')).toHaveCount(4);
  await ocr(page, 'copy').click();
  await expect
    .poll(() =>
      page.evaluate(async () =>
        (await navigator.clipboard.readText()).replace(/\r\n/gu, '\n'),
      ),
    )
    .toBe(result);
  await page.getByRole('button', { name: 'Page 1', exact: true }).click();
  await page.getByRole('button', { name: 'Rotate right', exact: true }).click();
  await expect(ocr(page, 'preview')).toHaveCount(0);
  await control(page, 'history.undo').click();
  await expect(ocr(page, 'preview')).toHaveCount(0);
  await ocr(page, 'writing-direction').selectOption('horizontal');
  await expect(ocr(page, 'language')).toHaveValue('eng');
  await expect(overlay).toHaveCount(0);
});
