import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { selectLocalFiles } from './file-selection';
const fixture = (name: string) => resolve('tests/fixtures/generated', name);
async function open(page: Page, name: string) {
  await expect(page.locator('input[type=file]')).toBeEnabled();
  await selectLocalFiles(page.locator('input[type=file]'), fixture(name));
  await expect(
    page.locator('.pdf-page .canvas-surface[data-render-state=ready]').first(),
  ).toBeVisible();
}
async function navigate(page: Page, number: string) {
  const input = page.getByRole('textbox', { name: 'Page', exact: true });
  await input.fill(number);
  await input.press('Enter');
}
test('real Worker renders local pages; navigation, zoom, thumbnails, replacement and close', async ({
  page,
}) => {
  const workers: string[] = [];
  const errors: string[] = [];
  const external: string[] = [];
  page.on('worker', (worker) => {
    if (/pdf.worker/.test(worker.url())) workers.push(worker.url());
  });
  page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
  page.on('request', (request) => {
    if (
      !request.url().startsWith('http://127.0.0.1:4321/') ||
      request.method() !== 'GET'
    )
      external.push(request.url());
  });
  await page.goto('/en/');
  await open(page, 'pages-12.pdf');
  const painted = await page
    .locator('.pdf-page[data-page="1"] canvas')
    .evaluate((element) => {
      const canvas = element as HTMLCanvasElement;
      return Array.from(
        canvas
          .getContext('2d')!
          .getImageData(
            Math.floor(canvas.width * 0.5),
            Math.floor(canvas.height * 0.15),
            1,
            1,
          ).data,
      );
    });
  expect(painted[2]).toBeGreaterThan(painted[0]! + 80); // The fixture's blue rectangle actually painted.
  expect(workers.length).toBe(1);
  expect(workers[0]).toMatch(/pdf.worker.*\.mjs/);
  await page.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(
    page.getByRole('textbox', { name: 'Page', exact: true }),
  ).toHaveValue('2');
  await navigate(page, '10');
  await expect(page.locator('.pdf-page[data-page="10"]')).toBeVisible();
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await page.getByRole('button', { name: '100%', exact: true }).click();
  await page.getByRole('button', { name: 'Fit page', exact: true }).click();
  await expect(
    page.getByRole('textbox', { name: 'Page', exact: true }),
  ).toHaveValue('10');
  await page.getByRole('button', { name: 'Page 9', exact: true }).click();
  await expect(
    page.getByRole('textbox', { name: 'Page', exact: true }),
  ).toHaveValue('9');
  await open(page, 'mixed.pdf');
  await expect(
    page.getByRole('textbox', { name: 'Page', exact: true }),
  ).toHaveValue('1');
  // Conservative devices intentionally do not prefetch off-screen pages.
  // Navigate each page and verify its real layout instead of assuming both are mounted.
  const portrait = await page
    .locator('.pdf-page[data-page="1"]')
    .evaluate((e) => [e.clientWidth, e.clientHeight]);
  expect(portrait[0]!).toBeLessThan(portrait[1]!);
  await navigate(page, '2');
  await expect(
    page.locator('.pdf-page[data-page="2"] [data-render-state=ready]'),
  ).toBeVisible();
  const landscape = await page
    .locator('.pdf-page[data-page="2"]')
    .evaluate((e) => [e.clientWidth, e.clientHeight]);
  expect(landscape[0]!).toBeGreaterThan(landscape[1]!);
  await page.getByRole('button', { name: 'Close document' }).click();
  await expect(page.locator('canvas')).toHaveCount(0);
  await open(page, 'multilingual.pdf');
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});
test('password retry, cancellation and successful unlock do not persist password', async ({
  page,
}) => {
  await page.goto('/en/');
  const input = page.locator('input[type=file]');
  await expect(input).toBeEnabled();
  await selectLocalFiles(input, resolve('tests/fixtures/source/password.pdf'));
  await expect(page.getByRole('dialog')).toBeVisible();
  for (let i = 0; i < 3; i++) {
    await page.getByLabel('Password', { exact: true }).fill('wrong');
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await expect(
      page.getByText('Incorrect password. Try again.'),
    ).toBeVisible();
  }
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await selectLocalFiles(
    page.locator('input[type=file]'),
    resolve('tests/fixtures/source/password.pdf'),
  );
  await page.getByLabel('Password', { exact: true }).fill('viewer-test');
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await expect(
    page.locator('.pdf-page [data-render-state=ready]'),
  ).toBeVisible();
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
  ).not.toContain('viewer-test');
});
test('invalid, corrupted, oversized and embedded action fixtures fail safely', async ({
  page,
}) => {
  await page.goto('/en/');
  const choose = page.locator('[data-control="document.open"]');
  for (const name of [
    'invalid.pdf',
    'truncated.pdf',
    'corrupted.pdf',
    'dimensions.pdf',
  ]) {
    await test.step(name, async () => {
      const [picker] = await Promise.all([
        page.waitForEvent('filechooser'),
        choose.click(),
      ]);
      await picker.setFiles(fixture(name));
      await expect(page.getByRole('alert')).toBeVisible();
      await expect(page.locator('canvas')).toHaveCount(0);
    });
  }
  let dialogs = 0;
  page.on('dialog', async (dialog) => {
    dialogs++;
    await dialog.dismiss();
  });
  await open(page, 'actions.pdf');
  expect(dialogs).toBe(0);
});
test('1000 pages keep DOM and pixels bounded during scrolling and zoom stress', async ({
  page,
}) => {
  await page.goto('/en/');
  await open(page, 'pages-1000.pdf');
  await expect(page.getByText(/This PDF is large/)).toBeVisible();
  for (const n of ['500', '999', '3', '750', '1000', '1']) {
    await navigate(page, n);
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
    expect(await page.locator('.pdf-page').count()).toBeLessThanOrEqual(10);
    expect(await page.locator('.thumbnail').count()).toBeLessThanOrEqual(14);
    expect(
      await page
        .locator('canvas')
        .evaluateAll((cs) =>
          cs.reduce(
            (sum, c) =>
              sum +
              (c as HTMLCanvasElement).width * (c as HTMLCanvasElement).height,
            0,
          ),
        ),
    ).toBeLessThanOrEqual(12_336_000);
  }
  await expect(
    page.locator('.pdf-page[data-page="1"] [data-render-state=ready]'),
  ).toBeVisible();
  for (let i = 0; i < 5; i++) {
    await page.getByRole('button', { name: 'Close document' }).click();
    await expect(page.locator('canvas')).toHaveCount(0);
    await open(page, i % 2 ? 'mixed.pdf' : 'pages-1.pdf');
  }
  await expect(page.getByRole('alert')).toHaveCount(0);
});
test('mobile viewport, keyboard navigation, input validation and local drop', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/en/');
  await open(page, 'pages-12.pdf');
  await expect(page.locator('.thumbnail-sidebar')).toHaveCount(0);
  for (const invalid of ['', '0', '-1', '1.5', 'abc', '13']) {
    await navigate(page, invalid);
    await expect(page.getByRole('alert')).toHaveText(
      'Enter a whole page number within this document.',
    );
  }
  await navigate(page, '2');
  await page.getByRole('region', { name: 'PDF workspace' }).focus();
  await page.keyboard.press('PageDown');
  await expect(
    page.getByRole('textbox', { name: 'Page', exact: true }),
  ).toHaveValue('3');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  const bytes = await import('node:fs/promises').then((fs) =>
    fs.readFile(fixture('pages-1.pdf')),
  );
  const data = await page.evaluateHandle((values) => {
    const transfer = new DataTransfer();
    transfer.items.add(
      new File([new Uint8Array(values)], 'drop.pdf', {
        type: 'application/pdf',
      }),
    );
    return transfer;
  }, Array.from(bytes));
  await page.locator('.viewer').dispatchEvent('drop', { dataTransfer: data });
  await expect(page.locator('.document-name')).toHaveText('drop.pdf');
  await expect(
    page.locator('.pdf-page [data-render-state=ready]'),
  ).toBeVisible();
});

test('reapplying fit width during rendering preserves useful page and thumbnail work', async ({
  page,
}) => {
  await page.goto('/en/');
  await selectLocalFiles(
    page.locator('input[type=file]'),
    fixture('pages-100.pdf'),
  );
  const fit = page.getByRole('button', { name: 'Fit width', exact: true });
  await fit.click();
  await fit.click();
  await expect(
    page.locator('.pdf-page[data-page="1"] [data-render-state=ready]'),
  ).toBeVisible();
  await expect(
    page.locator('.thumbnail [data-render-state=loading]'),
  ).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('file opening, language and keyboard tools stay disabled until hydration completes', async ({
  page,
}) => {
  let release!: () => void;
  const hydration = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/_astro/*.js', async (route) => {
    await hydration;
    await route.continue();
  });
  try {
    await page.goto('/en/', { waitUntil: 'commit' });
    await expect(
      page
        .getByRole('button', { name: 'Choose a PDF', exact: true })
        .and(page.locator('button')),
    ).toBeDisabled();
    await expect(page.locator('input[type=file]')).toBeDisabled();
    const tool = page.getByRole('button', {
      name: 'Images to PDF',
      exact: true,
    });
    await expect(tool).toBeDisabled();
    const ocr = page.getByRole('button', {
      name: 'Recognize text (OCR)',
      exact: true,
    });
    await expect(ocr).toBeDisabled();
    await expect(
      page.getByRole('combobox', { name: 'Language' }),
    ).toBeDisabled();
    await tool.focus();
    await expect(tool).not.toBeFocused();
    release();
    await expect(
      page
        .getByRole('button', { name: 'Choose a PDF', exact: true })
        .and(page.locator('button')),
    ).toBeEnabled();
    await expect(page.locator('input[type=file]')).toBeEnabled();
    await expect(tool).toBeEnabled();
    await expect(ocr).toBeEnabled();
    await tool.focus();
    await expect(tool).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('heading', { name: 'Images to PDF', exact: true }),
    ).toBeVisible();
    await page
      .getByRole('button', { name: 'View / Edit', exact: true })
      .click();
    await open(page, 'pages-12.pdf');
  } finally {
    release();
  }
});
