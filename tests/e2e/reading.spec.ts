import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { selectLocalFiles } from './file-selection';
async function open(page: Page, name = 'pages-12.pdf') {
  await page.goto('/en/');
  await page.waitForFunction(
    () => !document.querySelector('astro-island[ssr]'),
  );
  await selectLocalFiles(
    page.locator('input[type=file]'),
    resolve('tests/fixtures/generated', name),
  );
  await expect(
    page.locator('.pdf-page[data-page="1"] [data-text-state=ready]'),
  ).toBeVisible();
}
async function find(page: Page, value: string) {
  await page
    .getByRole('button', { name: 'Search document', exact: true })
    .click();
  await page.getByRole('searchbox', { name: 'Find text' }).fill(value);
  await expect(
    page.getByRole('status', { name: 'Search results' }),
  ).toContainText('Search complete');
}
async function openViewOptions(page: Page) {
  await page.locator('.view-disclosure summary').click();
  await expect(page.locator('.view-disclosure')).toHaveAttribute('open', '');
}
test('real text selection, native copy event, precise highlights and unchanged dirty state', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']); // Test harness only; app requests none.
  await open(page);
  await page.getByRole('button', { name: '100%', exact: true }).click();
  const span = page
    .locator('.pdf-page[data-page="1"] .textLayer span')
    .filter({ hasText: 'Local PDF fixture' });
  await expect(span).toHaveText('Local PDF fixture - page 1 of 12');
  await expect(
    page.getByRole('button', { name: 'Save a copy', exact: true }),
  ).toBeEnabled();
  await expect(
    page.locator('.pdf-page[data-page="1"] [data-render-state=ready]'),
  ).toBeVisible();
  await span.scrollIntoViewIfNeeded();
  // One layout snapshot: asynchronous toolbar/viewport movement must not be
  // mistaken for a text-versus-page coordinate error or stale drag coordinates.
  const { box, sheet } = await span.evaluate((el) => ({
    box: el.getBoundingClientRect().toJSON(),
    sheet: el.closest('.pdf-page')!.getBoundingClientRect().toJSON(),
  }));
  expect(box!.x - sheet!.x).toBeCloseTo(40, 0);
  expect(box!.y - sheet!.y).toBeGreaterThan(120);
  expect(box!.y - sheet!.y).toBeLessThan(150);
  await page.mouse.move(box!.x + 1, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width - 1, box!.y + box!.height / 2, {
    steps: 12,
  });
  await page.mouse.up();
  await expect
    .poll(() => page.evaluate(() => getSelection()?.toString()))
    .toBe('Local PDF fixture - page 1 of 12');
  await page.evaluate(() =>
    navigator.clipboard.writeText('PDFNeko native-copy pending'),
  );
  await page.keyboard.press('Control+c');
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe('Local PDF fixture - page 1 of 12');
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  expect(await page.evaluate(() => getSelection()?.toString())).toBe(
    'Local PDF fixture - page 1 of 12',
  );
  await find(page, 'fixture');
  const mark = page.locator('.pdf-page[data-page="1"] .text-match.active');
  await expect(mark).toBeVisible();
  const position = await mark.boundingBox(),
    textBox = await span.boundingBox();
  expect(position!.x).toBeGreaterThan(textBox!.x);
  expect(position!.x + position!.width).toBeLessThan(
    textBox!.x + textBox!.width,
  );
  await expect(page.locator('.document-name')).not.toContainText(
    'Unsaved changes',
  );
  await page.getByRole('searchbox', { name: 'Find text' }).press('Enter');
  await expect(
    page.getByRole('textbox', { name: 'Page', exact: true }),
  ).toHaveValue('2');
  await expect(
    page.locator('.pdf-page[data-page="2"] .text-match.active'),
  ).toBeInViewport();
  await page.getByRole('searchbox', { name: 'Find text' }).press('Shift+Enter');
  await expect(
    page.getByRole('textbox', { name: 'Page', exact: true }),
  ).toHaveValue('1');
  await page.getByRole('searchbox', { name: 'Find text' }).press('Escape');
  await expect(
    page.getByRole('button', { name: 'Search document', exact: true }),
  ).toBeFocused();
  await expect(page.locator('.text-match')).toHaveCount(0);
});
test('JA/KO/EN text extraction and search, no-match, scoped keyboard focus', async ({
  page,
}) => {
  await open(page, 'reading-multilingual.pdf');
  for (const query of ['日本語', '한국어', 'english pdf', '0123456789']) {
    await find(page, query);
    await expect(
      page.getByRole('status', { name: 'Search results' }),
    ).toContainText('1 / 1');
    await expect(page.locator('.text-match.active')).toBeInViewport();
  }
  await page.getByRole('searchbox', { name: 'Find text' }).fill('nonexistent');
  await expect(
    page.getByRole('status', { name: 'Search results' }),
  ).toContainText('No matches');
  await page.getByRole('searchbox', { name: 'Find text' }).press('Escape');
  await page
    .getByRole('region', { name: 'PDF workspace', exact: true })
    .focus();
  await page.keyboard.press('Control+f');
  await expect(
    page.getByRole('searchbox', { name: 'Find text' }),
  ).toBeFocused();
});
test('navigation, calibrated physical size, persistence and reset differ from 100%', async ({
  page,
}) => {
  await open(page);
  await page.getByRole('button', { name: 'Last page', exact: true }).click();
  await expect(
    page.getByRole('textbox', { name: 'Page', exact: true }),
  ).toHaveValue('12');
  await page.getByRole('button', { name: 'First page', exact: true }).click();
  await openViewOptions(page);
  const input = page.getByRole('textbox', { name: 'Zoom percentage' });
  await input.fill('125.5');
  await input.press('Enter');
  await expect(input).toHaveValue('125.5');
  await page
    .getByRole('button', { name: 'Actual Print Size', exact: true })
    .click();
  await expect(page.getByText(/Estimated print size/)).toBeVisible();
  expect(
    await page
      .locator('.pdf-page[data-page="1"]')
      .evaluate((e) => e.getBoundingClientRect().width),
  ).toBeCloseTo((595 * 4) / 3, 0);
  await page
    .getByRole('button', { name: 'Calibrate screen', exact: true })
    .click();
  await page
    .getByRole('spinbutton', { name: 'Measured line length' })
    .fill('80');
  await page
    .getByRole('button', { name: 'Apply calibration', exact: true })
    .click();
  expect(
    await page
      .locator('.pdf-page[data-page="1"]')
      .evaluate((e) => e.getBoundingClientRect().width),
  ).toBeCloseTo(((595 * 4) / 3) * 1.25, 0);
  expect(
    await page
      .locator('.print-ruler')
      .evaluate((e) => e.getBoundingClientRect().width),
  ).toBeCloseTo(((100 * 96) / 25.4) * 1.25, 0);
  const stored = await page.evaluate(() =>
    localStorage.getItem('pdfneko.print-calibration.v1'),
  );
  expect(stored).toContain('pixelsPerMm');
  await open(page);
  await openViewOptions(page);
  await page
    .getByRole('button', { name: 'Actual Print Size', exact: true })
    .click();
  await expect(
    page.getByText(/Using your local screen calibration/),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Calibrate screen', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Reset calibration', exact: true })
    .click();
  expect(
    await page.evaluate(() =>
      localStorage.getItem('pdfneko.print-calibration.v1'),
    ),
  ).toBeNull();
});
test('1000-page search stays virtual, cancels on replacement and releases text/Workers', async ({
  page,
}) => {
  await open(page, 'pages-1000.pdf');
  await find(page, 'fixture');
  await expect(
    page.getByRole('status', { name: 'Search results' }),
  ).toContainText('1 / 1000');
  expect(await page.locator('.textLayer').count()).toBeLessThanOrEqual(10);
  expect(await page.locator('canvas').count()).toBeLessThanOrEqual(24);
  await page
    .getByRole('button', { name: 'Previous result', exact: true })
    .click();
  await expect(
    page.getByRole('textbox', { name: 'Page', exact: true }),
  ).toHaveValue('1000');
  await expect(
    page.locator('.pdf-page[data-page="1000"] .text-match.active'),
  ).toBeInViewport();
  await page.getByRole('searchbox', { name: 'Find text' }).fill('content');
  await selectLocalFiles(
    page.locator('input[type=file]'),
    resolve('tests/fixtures/generated/multilingual.pdf'),
  );
  await expect(page.getByRole('searchbox')).toHaveCount(0);
  await expect(page.locator('.text-match')).toHaveCount(0);
  await page.getByRole('button', { name: 'Close document' }).click();
  await expect(page.locator('.textLayer')).toHaveCount(0);
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect.poll(() => page.workers().length).toBe(0);
});

test('rotation, Crop and UserUnit keep real text and highlight over painted glyphs', async ({
  page,
}) => {
  await open(page, 'reading-geometry.pdf');
  await page.getByRole('button', { name: '100%', exact: true }).click();
  await find(page, 'Geometry target');
  await expect(
    page.getByRole('status', { name: 'Search results' }),
  ).toContainText('1 / 4');
  for (let i = 1; i <= 4; i++) {
    const surface = page.locator(`.pdf-page[data-page="${i}"]`);
    await expect(surface.locator('.text-match.active')).toBeInViewport();
    await expect(surface.locator('[data-render-state=ready]')).toBeVisible();
    const pixels = await surface.evaluate((el) => {
      const mark = el
        .querySelector('.text-match.active')!
        .getBoundingClientRect();
      const canvas = el.querySelector('canvas')!,
        rect = canvas.getBoundingClientRect();
      const x = Math.max(
          0,
          Math.floor(((mark.x - rect.x) / rect.width) * canvas.width),
        ),
        y = Math.max(
          0,
          Math.floor(((mark.y - rect.y) / rect.height) * canvas.height),
        );
      const width = Math.min(
          canvas.width - x,
          Math.ceil((mark.width / rect.width) * canvas.width),
        ),
        height = Math.min(
          canvas.height - y,
          Math.ceil((mark.height / rect.height) * canvas.height),
        );
      const data = canvas
        .getContext('2d')!
        .getImageData(x, y, width, height).data;
      let dark = 0;
      for (let j = 0; j < data.length; j += 4)
        if (data[j]! < 100 && data[j + 1]! < 100 && data[j + 2]! < 100) dark++;
      return dark;
    });
    expect(pixels).toBeGreaterThan(100);
    if (i < 4)
      await page
        .getByRole('button', { name: 'Next result', exact: true })
        .click();
  }
  await page
    .getByRole('searchbox', { name: 'Find text' })
    .fill('Hidden outside crop');
  await expect(
    page.getByRole('status', { name: 'Search results' }),
  ).toContainText('No matches');
});

test('page editing invalidates results through duplicate/delete/rotate/Crop/Resize/blank/history', async ({
  page,
}) => {
  await open(page, 'pages-12.pdf');
  await find(page, 'page 2 of 12');
  await page.getByRole('button', { name: 'Page 2', exact: true }).click();
  await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
  await expect(page.locator('.text-match')).toHaveCount(0);
  await expect(
    page.getByRole('status', { name: 'Search results' }),
  ).toContainText('Enter text');
  await page.getByRole('searchbox', { name: 'Find text' }).fill('page 2 of');
  await expect(
    page.getByRole('status', { name: 'Search results' }),
  ).toContainText('1 / 2');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('.text-match')).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await page.getByRole('button', { name: 'Page 2', exact: true }).click();
  await page.getByRole('button', { name: 'Rotate right', exact: true }).click();
  await expect(
    page.locator('.pdf-page[data-page="2"] [data-text-state=ready]'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Crop', exact: true }).click();
  let dialog = page.getByRole('dialog');
  await dialog
    .getByRole('combobox', { name: 'Units', exact: true })
    .selectOption('pt');
  await dialog.getByLabel('Top', { exact: true }).fill('10');
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
  await page.getByRole('button', { name: 'Resize page', exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog
    .getByRole('combobox', { name: 'Page size', exact: true })
    .selectOption('A5');
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Find text' }).fill('Local PDF');
  await expect(
    page.getByRole('status', { name: 'Search results' }),
  ).toContainText('1 / 13');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Delete', exact: true })
    .click();
  await expect(page.locator('.text-match')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('.document-name')).toContainText('Unsaved changes');
});

test('scanned/no-text input is honest, supports no-match and leaves source clean', async ({
  page,
}) => {
  await page.goto('/en/');
  await page.waitForFunction(
    () => !document.querySelector('astro-island[ssr]'),
  );
  await selectLocalFiles(
    page.locator('input[type=file]'),
    resolve('tests/fixtures/generated/reading-no-text.pdf'),
  );
  await expect(
    page.getByText('No selectable text on this page.'),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Recognize text (OCR)' }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Search document', exact: true })
    .click();
  await page.getByRole('searchbox', { name: 'Find text' }).fill('text');
  await expect(
    page.getByRole('status', { name: 'Search results' }),
  ).toContainText('No matches');
  await expect(page.locator('.document-name')).not.toContainText(
    'Unsaved changes',
  );
});

for (const locale of ['ja', 'en', 'ko'])
  test(`reading controls responsive and localized: ${locale}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({
      forcedColors: 'active',
      reducedMotion: 'reduce',
    });
    await page.goto(`/${locale}/`);
    await page.waitForFunction(
      () => !document.querySelector('astro-island[ssr]'),
    );
    await selectLocalFiles(
      page.locator('.viewer input[type=file]'),
      resolve('tests/fixtures/generated/pages-1.pdf'),
    );
    await expect(page.locator('[data-text-state=ready]')).toBeVisible();
    await page.locator('.pdf-viewport').focus();
    await page.keyboard.press('Control+f');
    const input = page.getByRole('searchbox');
    await expect(input).toBeFocused();
    await input.fill('fixture');
    await expect(page.locator('.text-match.active')).toBeInViewport();
    await input.press('Escape');
    await expect(input).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await expect(page.locator('.pdf-page canvas')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });

test('multiline and item-boundary search and copy retain original text', async ({
  page,
}) => {
  await open(page, 'reading-multilingual.pdf');
  await find(page, 'hello');
  await expect(
    page.getByRole('status', { name: 'Search results' }),
  ).toContainText('1 / 1');
  await page
    .getByRole('searchbox', { name: 'Find text' })
    .fill('multi line search content');
  await expect(
    page.getByRole('status', { name: 'Search results' }),
  ).toContainText('1 / 1');
  expect(
    await page.locator('.text-match.active').count(),
  ).toBeGreaterThanOrEqual(2);
  const copied = await page.locator('.textLayer').evaluate((el) => {
    const spans = [...el.querySelectorAll('span')];
    const first = spans.find((e) => e.textContent === 'multi line')!,
      last = spans.find((e) => e.textContent === 'search content')!;
    const range = document.createRange();
    range.setStart(first.firstChild!, 0);
    range.setEnd(last.firstChild!, last.textContent!.length);
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(range);
    return getSelection()!.toString();
  });
  expect(copied).toContain('multi line');
  expect(copied).toContain('search content');
});

test('HiDPI and changed browser scaling preserve CSS physical math and prompt recalibration', async ({
  browser,
}) => {
  const context = await browser.newContext({
    deviceScaleFactor: 2,
    viewport: { width: 1280, height: 900 },
  });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4321/en/');
  await page.waitForFunction(
    () => !document.querySelector('astro-island[ssr]'),
  );
  await selectLocalFiles(
    page.locator('input[type=file]'),
    resolve('tests/fixtures/generated/reading-geometry.pdf'),
  );
  await expect(page.locator('[data-text-state=ready]').first()).toBeVisible();
  await openViewOptions(page);
  await page
    .getByRole('button', { name: 'Actual Print Size', exact: true })
    .click();
  expect(
    await page
      .locator('.pdf-page[data-page="1"]')
      .evaluate((e) => e.getBoundingClientRect().width),
  ).toBeCloseTo((640 * 4) / 3, 0);
  await page
    .getByRole('button', { name: 'Calibrate screen', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Apply calibration', exact: true })
    .click();
  await page.evaluate(() => {
    Object.defineProperty(window, 'devicePixelRatio', {
      get: () => 2.5,
      configurable: true,
    });
    window.dispatchEvent(new Event('resize'));
  });
  await expect(page.getByText(/Display settings changed/)).toBeVisible();
  await context.close();
});

test('search cancellation is explicit, restarting after edits uses the current page mapping', async ({
  page,
}) => {
  await open(page, 'pages-1000.pdf');
  await page
    .getByRole('button', { name: 'Search document', exact: true })
    .click();
  await page
    .getByRole('searchbox', { name: 'Find text' })
    .fill('not on any page');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(
    page.getByRole('status', { name: 'Search results' }),
  ).toContainText('Search stopped');
  await page
    .getByRole('searchbox', { name: 'Find text' })
    .fill('page 1 of 1000');
  await expect(
    page.getByRole('status', { name: 'Search results' }),
  ).toContainText('1 / 1');
  await expect(
    page.getByRole('button', { name: 'Save a copy', exact: true }),
  ).toBeEnabled();
  await page.getByRole('button', { name: 'Page 1', exact: true }).click();
  await page.getByRole('button', { name: 'Rotate right', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Find text' }).press('Enter');
  await expect(
    page.getByRole('status', { name: 'Search results' }),
  ).toContainText('Search complete');
  await expect(page.locator('.text-match.active')).toBeInViewport();
});

test('real ToUnicode PDF maps fullwidth, ligature and decomposed text without changing copied strings', async ({
  page,
}) => {
  await open(page, 'reading-unicode.pdf');
  const text = await page.locator('.textLayer').first().textContent();
  expect(text).toBe('ＡＢ ﬁ e\u0301');
  for (const query of ['ab', 'fi', 'é']) {
    await find(page, query);
    await expect(
      page.getByRole('status', { name: 'Search results' }),
    ).toContainText('1 / 1');
    await expect(page.locator('.text-match.active')).toBeInViewport();
  }
  const selected = await page
    .locator('.textLayer')
    .first()
    .evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      getSelection()!.removeAllRanges();
      getSelection()!.addRange(range);
      return getSelection()!.toString();
    });
  expect(selected).toBe('ＡＢ ﬁ e\u0301');
});

test('reorder and blank insertion remap search targets without stale page IDs', async ({
  page,
}) => {
  await open(page, 'pages-12.pdf');
  await find(page, 'page 1 of 12');
  await page.getByRole('button', { name: 'Page 1', exact: true }).click();
  await page.getByText('More page actions', { exact: true }).click();
  await page.getByRole('button', { name: 'Move to end', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Find text' }).press('Enter');
  await expect(
    page.getByRole('status', { name: 'Search results' }),
  ).toContainText('Page 12');
  await page
    .getByRole('button', { name: 'Insert blank page', exact: true })
    .click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByRole('combobox', { name: 'Insert position', exact: true })
    .selectOption('start');
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Find text' }).press('Enter');
  await expect(
    page.getByRole('status', { name: 'Search results' }),
  ).toContainText('Page 13');
  await page.getByRole('button', { name: 'First page', exact: true }).click();
  await expect(
    page.locator('.pdf-page[data-page="1"] [data-text-state=empty]'),
  ).toBeVisible();
});

test('search text and document content never leave the local workspace or enter persistent storage', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.method() + ' ' + r.url()));
  await open(page, 'reading-multilingual.pdf');
  await find(page, 'Bottom target');
  await expect(page.locator('.text-match.active')).toBeInViewport();
  expect(
    requests.every((r) => r.startsWith('GET http://127.0.0.1:4321/')),
  ).toBe(true);
  expect(requests.join('\n')).not.toContain('Bottom');
  expect(requests.join('\n')).not.toContain('reading-multilingual');
  const storage = await page.evaluate(() =>
    JSON.stringify([localStorage, sessionStorage]),
  );
  expect(storage).not.toContain('Bottom');
  expect(storage).not.toContain('reading-multilingual');
  await page.locator('.pdf-viewport').focus();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('searchbox')).toHaveCount(0);
});

test('native multiline and adjacent mounted page selection keeps the original strings', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page);
  await openViewOptions(page);
  await page.getByRole('textbox', { name: 'Zoom percentage' }).fill('25');
  await page.getByRole('textbox', { name: 'Zoom percentage' }).press('Enter');
  await expect(
    page.locator('.pdf-page[data-page="2"] [data-text-state=ready]'),
  ).toBeVisible();
  const selected = await page.evaluate(() => {
    const first = document.querySelector(
      '.pdf-page[data-page="1"] .textLayer span',
    )!.firstChild!;
    const last = document.querySelector(
      '.pdf-page[data-page="2"] .textLayer span',
    )!.firstChild!;
    const range = document.createRange();
    range.setStart(first, 0);
    range.setEnd(last, last.textContent!.length);
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(range);
    return getSelection()!.toString();
  });
  expect(selected).toContain('Local PDF fixture - page 1 of 12');
  expect(selected).toContain('Local PDF fixture - page 2 of 12');
  await page.evaluate(() =>
    navigator.clipboard.writeText('PDFNeko native-copy pending'),
  );
  await page.keyboard.press('Control+c');
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe(
      process.platform === 'win32'
        ? selected.replace(/\r?\n/g, '\r\n')
        : selected,
    );
  await expect(page.locator('.document-name')).not.toContainText(
    'Unsaved changes',
  );
});
