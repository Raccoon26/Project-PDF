import { expect, test, type Page } from '@playwright/test';
import {
  damagedOcrImage,
  damagedSamples,
} from '../fixtures/ocr-preprocessing-fixture';
import {
  multilingualOcrImage,
  multilingualSamples,
} from '../fixtures/multilingual-ocr-fixture';
import { scannedOcrPdf } from '../fixtures/ocr-fixture';
import { selectLocalFiles } from './file-selection';

const tool = (page: Page, id: string) =>
  page.locator(`[data-control="ocr.${id}"]`);
const finish = (page: Page) =>
  expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
    timeout: 30_000,
  });
const file = (page: Page) =>
  page.locator('input[accept="image/png,image/jpeg,image/webp"]');

test('corrects a sideways local image, compares the before and after rasters, and releases both Workers', async ({
  page,
}) => {
  const external: string[] = [];
  await page.route('**/*', (route) => {
    if (
      route.request().url().startsWith('http://127.0.0.1:4321/') &&
      route.request().method() === 'GET'
    )
      return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  await page.goto('/en/');
  const png = await damagedOcrImage(
    page,
    damagedSamples.find((sample) => sample.id === 'en-quarter')!,
  );
  await tool(page, 'open').click();
  await tool(page, 'preparation-options').click();
  await tool(page, 'preparation-mode').selectOption('custom');
  await tool(page, 'turn').selectOption('270');
  await selectLocalFiles(file(page), {
    name: 'rotated-fixture.png',
    mimeType: 'image/png',
    buffer: png,
  });
  await finish(page);
  await expect(tool(page, 'preview')).toHaveValue(
    /Office inventory summary[\s\S]*\$186\.95/u,
  );
  await tool(page, 'preview-image').click();
  const image = page.locator('.ocr-region-preview img');
  await expect(image).toHaveAttribute('alt', 'Before');
  await expect(image).toHaveAttribute('width', '600');
  await tool(page, 'preview-processed').click();
  await expect(image).toHaveAttribute('alt', 'After');
  await expect(image).toHaveAttribute('width', '940');
  await tool(page, 'preview-close').click();
  await expect(image).toHaveCount(0);
  await expect.poll(() => page.workers().length).toBe(0);
  expect(external).toEqual([]);
});

test('recognizes a horizontal region on a rotated and cropped vertical Japanese PDF without changing the document', async ({
  page,
}) => {
  await page.goto('/en/');
  const { png } = await multilingualOcrImage(
    page,
    multilingualSamples.find((sample) => sample.id === 'vertical-mixed')!,
  );
  const pdf = await scannedOcrPdf(png, 2, true, { width: 940, height: 600 });
  await selectLocalFiles(page.locator('input[accept=".pdf,application/pdf"]'), {
    name: 'mixed-direction.pdf',
    mimeType: 'application/pdf',
    buffer: pdf,
  });
  await expect(
    page.locator(
      '.pdf-page[data-page="1"] .canvas-surface[data-render-state=ready]',
    ),
  ).toBeVisible();
  await tool(page, 'open').click();
  await tool(page, 'preparation-options').click();
  await tool(page, 'preview-page').click();
  const drag = tool(page, 'region-drag');
  await drag.scrollIntoViewIfNeeded();
  const bounds = (await drag.boundingBox())!;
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
  await expect(page.locator('[data-ocr-region-preview]')).toBeVisible();
  await tool(page, 'region-run').click();
  await finish(page);
  await expect(tool(page, 'preview')).toHaveValue(/Archive notice 2026/u);
  const rectangle = page.locator(
    '.pdf-page[data-page="1"] [data-ocr-overlay="pdf"] rect',
  );
  await expect(rectangle).toHaveCount(1);
  const normalizedY = await rectangle.evaluate((node) => {
    const rect = node as SVGRectElement;
    return rect.y.baseVal.value / rect.ownerSVGElement!.viewBox.baseVal.height;
  });
  expect(normalizedY).toBeGreaterThan(0.82);
  expect(normalizedY).toBeLessThan(0.94);
  await expect(page.locator('[data-control="history.undo"]')).toBeDisabled();
});

test('cancels initialization of the preprocessing Worker and retries on the unchanged scan', async ({
  page,
}) => {
  let intercepted = false;
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/ocr-preparation-worker-*.js', async (route) => {
    if (!intercepted) {
      intercepted = true;
      await pending;
    }
    await route.continue().catch(() => undefined);
  });
  await page.goto('/ko/');
  const png = await damagedOcrImage(
    page,
    damagedSamples.find((sample) => sample.id === 'ja-inverted')!,
  );
  await tool(page, 'open').click();
  await tool(page, 'language').selectOption('jpn');
  try {
    await selectLocalFiles(file(page), {
      name: 'negative.png',
      mimeType: 'image/png',
      buffer: png,
    });
    await expect.poll(() => intercepted).toBe(true);
    await tool(page, 'cancel').click();
    await expect(page.locator('[data-ocr-stage="cancelled"]')).toBeVisible();
  } finally {
    release();
  }
  await tool(page, 'retry').click();
  await finish(page);
  await expect(tool(page, 'preview')).toHaveValue(/住民票/u);
  await expect.poll(() => page.workers().length).toBe(0);
});

test('updates and clears the OCR selection from the keyboard in the narrow Japanese viewer', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/ja/');
  const { png } = await multilingualOcrImage(
    page,
    multilingualSamples.find((sample) => sample.id === 'vertical-mixed')!,
  );
  await tool(page, 'open').click();
  await selectLocalFiles(file(page), {
    name: 'narrow-keyboard.png',
    mimeType: 'image/png',
    buffer: png,
  });
  await finish(page);
  const options = tool(page, 'preparation-options');
  await expect(options).toHaveAccessibleName(/画像調整と範囲選択/u);
  await options.press('Enter');
  await tool(page, 'preparation-mode').selectOption('custom');
  await tool(page, 'preview-image').press('Enter');
  await expect(tool(page, 'preview-processed')).toBeEnabled();
  const left = tool(page, 'region-left');
  await left.press('ArrowUp');
  await expect(left).toHaveValue('11');
  await expect(page.locator('[data-ocr-region-preview]')).toBeVisible();
  await tool(page, 'region-clear').press('Enter');
  await expect(tool(page, 'region-run')).toBeDisabled();
  const brightness = tool(page, 'brightness');
  await brightness.press('ArrowRight');
  await expect(brightness).toHaveValue('1');
  await expect(tool(page, 'preview-processed')).toBeDisabled();
  await tool(page, 'preview-refresh').press('Enter');
  await expect(tool(page, 'preview-processed')).toBeEnabled();
  await tool(page, 'preview-processed').press('Escape');
  await expect(options).toBeFocused();
  await expect(page.locator('.ocr-region-preview')).toHaveCount(0);
  expect(
    await page.evaluate(
      () =>
        globalThis.document.documentElement.scrollWidth <=
        globalThis.innerWidth,
    ),
  ).toBe(true);
});
