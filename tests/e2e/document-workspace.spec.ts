import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { selectLocalFiles } from './file-selection';

const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });

async function open(page: Page, name: string) {
  await page.goto('/en/');
  const input = page.locator('input[type=file]');
  await expect(input).toBeEnabled();
  await selectLocalFiles(input, resolve('tests/fixtures/generated', name));
  await expect(button(page, 'Save a copy')).toBeEnabled();
  await expect(
    page.locator('.pdf-page[data-page="1"] [data-render-state=ready]'),
  ).toBeVisible();
}

async function waitForViewportLayout(viewport: Locator) {
  await expect
    .poll(() =>
      viewport.evaluate(async (target) => {
        const dimensions = () =>
          `${target.clientWidth}:${target.clientHeight}:${target.scrollHeight}`;
        const before = dimensions();
        for (let frame = 0; frame < 3; frame++) {
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() => resolve()),
          );
          if (dimensions() !== before) return false;
        }
        return true;
      }),
    )
    .toBe(true);
}

for (const [width, height] of [
  [1920, 1080],
  [1366, 768],
  [1280, 720],
  [768, 900],
  [390, 844],
] as const) {
  test(`the ${width}×${height} workspace keeps the document in the window`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await open(page, 'pages-12.pdf');
    const viewport = page.locator('.pdf-viewport');
    await expect
      .poll(async () => (await viewport.boundingBox())?.height)
      .toBeGreaterThan(height / 2);
    const fitsWindow = () =>
      viewport.evaluate((target) => {
        const box = target.getBoundingClientRect();
        return (
          box.left >= 0 &&
          box.right <= innerWidth + 1 &&
          box.top >= 0 &&
          box.bottom <= innerHeight + 1 &&
          document.documentElement.scrollHeight <= innerHeight + 1 &&
          document.documentElement.scrollWidth <= innerWidth + 1 &&
          target.parentElement!.scrollHeight <=
            target.parentElement!.clientHeight + 1
        );
      });
    await expect.poll(fitsWindow).toBe(true);
    await button(page, 'Fit page').click();
    await page
      .getByRole('combobox', { name: 'Add shape', exact: true })
      .selectOption('ellipse');
    await expect(page.locator('.text-tools')).toHaveCount(0);
    await page.locator('.pdf-page[data-page="1"] .text-placement').click({
      position: { x: 40, y: 55 },
    });
    await expect(
      page.getByRole('form', { name: 'Object properties' }),
    ).toBeVisible();
    await expect.poll(fitsWindow).toBe(true);
    await button(page, 'Object properties').click();
    await expect(page.locator('.text-tools')).toHaveCount(0);
    await expect(page.locator('[data-kind=shape]')).toHaveAttribute(
      'data-selected',
      'true',
    );
    await button(page, 'Object properties').click();
    await expect(
      page.getByRole('form', { name: 'Object properties' }),
    ).toBeVisible();
    // The inspector resizes the viewport. Let the virtual pages settle before scrolling it.
    await waitForViewportLayout(viewport);
    await viewport.evaluate(
      (target) => (target.scrollTop = target.scrollHeight),
    );
    await expect(page.locator('.page-form input')).toHaveValue('12');
    await expect(page.locator('.pdf-page[data-page="12"]')).toBeInViewport();
  });
}

test('file drop inserts a local image and selection survives virtual page scrolling', async ({
  page,
}) => {
  await open(page, 'pages-100.pdf');
  const viewport = page.locator('.pdf-viewport');
  const bytes = [
    ...(await readFile(resolve('tests/fixtures/source/images/alpha.png'))),
  ];
  const drop = await page.evaluateHandle((data) => {
    const transfer = new DataTransfer();
    transfer.items.add(
      new File([new Uint8Array(data)], 'alpha.png', { type: 'image/png' }),
    );
    return transfer;
  }, bytes);
  await viewport.dispatchEvent('drop', { dataTransfer: drop });
  await drop.dispose();
  await expect(page.locator('.document-name')).toContainText('pages-100.pdf');
  const image = page.locator('[data-kind=image]');
  await expect(image).toHaveAttribute('data-selected', 'true');
  await waitForViewportLayout(viewport);
  await viewport.evaluate((target) => (target.scrollTop = target.scrollHeight));
  await expect(page.locator('.page-form input')).toHaveValue('100');
  await expect(image).toHaveCount(0);
  await expect(
    page.getByRole('form', { name: 'Object properties' }),
  ).toBeVisible();
  expect(await viewport.locator('.pdf-page').count()).toBeLessThanOrEqual(10);
  await viewport.evaluate((target) => (target.scrollTop = 0));
  await expect(image).toHaveAttribute('data-selected', 'true');
});

test('a scroll to the end during a pending dock resize stays at the last page', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await open(page, 'pages-12.pdf');
  await button(page, 'Fit page').click();
  const viewport = page.locator('.pdf-viewport');
  const oldWidth = (await viewport.boundingBox())!.width;
  await page.evaluate(() => {
    document
      .querySelector<HTMLButtonElement>('button[aria-label="Thumbnails"]')!
      .click();
    const element = document.querySelector('.pdf-viewport')!;
    element.scrollTop = element.scrollHeight;
  });
  await expect
    .poll(async () => (await viewport.boundingBox())!.width)
    .toBeGreaterThan(oldWidth);
  await expect(page.locator('.page-form input')).toHaveValue('12');
  await expect(page.locator('.pdf-page[data-page="12"]')).toBeInViewport();
  expect(
    await viewport.evaluate(
      (element) =>
        element.scrollHeight - element.clientHeight - element.scrollTop,
    ),
  ).toBeLessThanOrEqual(2);
});

test('rapid rail reopening reuses its bounded thumbnails and sustained close releases them', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/en/');
  const input = page.locator('.viewer input[type=file]');
  await expect(input).toBeEnabled();
  await selectLocalFiles(
    input,
    resolve('tests/fixtures/generated/pages-100.pdf'),
  );
  const rail = page.locator('.thumbnail-sidebar');
  await expect(rail.locator('[data-render-state=ready]').first()).toBeVisible();
  const toggle = page.getByRole('button', { name: 'Thumbnails', exact: true });
  expect(
    await toggle.evaluate(async (element) => {
      const control = element as HTMLButtonElement;
      const sidebar =
        document.querySelector<HTMLElement>('.thumbnail-sidebar')!;
      const canvas = sidebar.querySelector('canvas');
      await new Promise<void>((reopened) => {
        let closed = false;
        const observer = new MutationObserver(() => {
          if (sidebar.hidden && !closed) {
            closed = true;
            control.click();
          } else if (!sidebar.hidden && closed) {
            observer.disconnect();
            reopened();
          }
        });
        observer.observe(sidebar, {
          attributes: true,
          attributeFilter: ['hidden'],
        });
        control.click();
      });
      return !!canvas && sidebar.querySelector('canvas') === canvas;
    }),
  ).toBe(true);
  await expect(rail).toBeVisible();
  await toggle.click();
  await expect(rail).toBeHidden();
  await expect(rail).toHaveCount(0);
});
