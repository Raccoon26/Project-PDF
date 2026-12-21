import { expect, test, type Page } from '@playwright/test';
import { messages } from '@pdf/i18n';
import { resolve } from 'node:path';
import { selectLocalFiles } from './file-selection';

const text = messages.en.viewer;
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });

async function open(page: Page) {
  await page.goto('/en/');
  const file = page.locator('.viewer input[type=file]');
  await expect(file).toBeEnabled();
  await selectLocalFiles(
    file,
    resolve('tests/fixtures/generated/pages-100.pdf'),
  );
  await expect(button(page, text.management.save)).toBeEnabled();
  await expect(
    page.locator('.pdf-page [data-render-state=ready]').first(),
  ).toBeVisible();
}

test('focusable toolbar groups, compact view options and modal focus work without horizontal clipping', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'active' });
  await open(page);
  const paging = page.getByRole('group', { name: text.controls.paging });
  await expect(paging.getByRole('button', { name: text.next })).toBeEnabled();
  const options = page
    .getByText(text.controls.viewOptions, { exact: true })
    .and(page.locator('summary'));
  await expect(options).toBeVisible();
  await expect(button(page, text.reading.printSize)).toBeHidden();
  await options.focus();
  await options.press('Enter');
  await expect(button(page, text.reading.printSize)).toBeVisible();
  await expect(button(page, text.reading.last)).toBeVisible();
  await button(page, text.reading.printSize).focus();
  await page.keyboard.press('Escape');
  await expect(options).toBeFocused();
  await expect(button(page, text.reading.printSize)).toBeHidden();
  const crop = button(page, text.management.geometry.crop);
  await crop.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(crop).toBeFocused();
  expect(
    await page
      .locator('.viewer-controls')
      .evaluate((element) => element.scrollWidth - element.clientWidth),
  ).toBeLessThanOrEqual(1);
  await expect(button(page, text.management.save)).toBeEnabled();
  expect(
    await button(page, text.management.save).evaluate(
      (element) => getComputedStyle(element).transitionDuration,
    ),
  ).toBe('0s');
});

test('file pickers expose one keyboard-operable button per workspace', async ({
  page,
}) => {
  await page.goto('/en/');
  const choose = button(page, text.choose);
  await expect(choose).toHaveCount(1);
  await expect(choose).toBeEnabled();
  await choose.focus();
  const pdfPicker = page.waitForEvent('filechooser');
  await choose.press('Enter');
  await (await pdfPicker).setFiles([]);
  await expect(page.locator('.file-welcome')).toBeVisible();
  await button(page, 'Images to PDF').click();
  const add = button(page, 'Add images');
  await expect(add).toHaveCount(1);
  await add.focus();
  const imagePicker = page.waitForEvent('filechooser');
  await add.press('Space');
  await (
    await imagePicker
  ).setFiles(resolve('tests/fixtures/source/images/alpha.png'));
  await expect(page.locator('.conversion-preview img')).toBeVisible();
});

test('compact workspace cancellation keeps the edited PDF and restores the current workspace choice', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const workspace = page.getByRole('combobox', {
    name: messages.en.composition.tools,
    exact: true,
  });
  const documentName = page.locator('.document-name');
  await button(page, text.management.selectAll).click();
  await button(page, text.management.rotateRight).click();
  await expect(documentName).toContainText(text.management.dirty);
  await workspace.focus();
  await workspace.selectOption('merge');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: text.management.cancel }).click();
  await expect(dialog).toHaveCount(0);
  await expect(workspace).toHaveValue('viewer');
  await expect(workspace).toBeFocused();
  await expect(documentName).toContainText('pages-100.pdf');
  await expect(documentName).toContainText(text.management.dirty);
  await button(page, text.management.undo).click();
  await expect(documentName).not.toContainText(text.management.dirty);
  await workspace.selectOption('raster');
  await expect(
    page.getByRole('region', { name: messages.en.conversion.pdfToImages }),
  ).toBeVisible();
  await expect(documentName).toContainText('pages-100.pdf');
});

test('pointer zoom preserves the PDF point and the thumbnail divider commits once', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await open(page);
  const pageInput = page.locator('.page-form input');
  await pageInput.fill('7');
  await pageInput.press('Enter');
  const surface = page.locator('.pdf-page[data-page="7"]');
  await expect(surface.locator('[data-render-state=ready]')).toBeVisible();
  const viewport = page.locator('.pdf-viewport');
  const region = (await viewport.boundingBox())!;
  const x = region.x + region.width * 0.57;
  const y = region.y + Math.min(110, region.height / 3);
  const point = () =>
    surface.evaluate(
      (element, position) => {
        const box = element.getBoundingClientRect();
        const scale = Number((element as HTMLElement).dataset.pageScale);
        return [
          (position.x - box.left) / scale,
          (position.y - box.top) / scale,
          scale,
        ];
      },
      { x, y },
    );
  const before = await point();
  await viewport.dispatchEvent('wheel', {
    ctrlKey: true,
    clientX: x,
    clientY: y,
    deltaY: -150,
    bubbles: true,
    cancelable: true,
  });
  await expect.poll(async () => (await point())[2]).toBeGreaterThan(before[2]!);
  const after = await point();
  expect(Math.abs(after[0]! - before[0]!)).toBeLessThan(1);
  expect(Math.abs(after[1]! - before[1]!)).toBeLessThan(1);
  const divider = page.getByRole('separator', {
    name: text.controls.thumbnailSize,
  });
  const width = (await viewport.boundingBox())!.width;
  const rail = (await divider.boundingBox())!;
  await page.mouse.move(rail.x + rail.width / 2, rail.y + 100);
  await page.mouse.down();
  await page.mouse.move(rail.x + 47, rail.y + 100, { steps: 8 });
  expect((await viewport.boundingBox())!.width).toBe(width);
  await page.mouse.up();
  await expect
    .poll(async () => (await viewport.boundingBox())!.width)
    .toBeLessThan(width - 30);
  const changed = Number(await divider.getAttribute('aria-valuenow'));
  await divider.focus();
  await divider.press('ArrowLeft');
  await expect(divider).toHaveAttribute('aria-valuenow', String(changed - 12));
  await expect(pageInput).toHaveValue('7');
  await button(page, text.annotation.open).click();
  const inspector = page.getByRole('separator', {
    name: text.controls.inspectorSize,
  });
  await expect(inspector).toBeVisible();
  const pane = page.locator('.annotation-panel');
  const paneWidth = (await pane.boundingBox())!.width;
  await inspector.press('ArrowLeft');
  await expect
    .poll(async () => (await pane.boundingBox())!.width)
    .toBe(paneWidth + 12);
  await expect(pageInput).toHaveValue('7');
});

test('IME keeps search open and defers work, focused viewer keyboard save remains local', async ({
  page,
}) => {
  await open(page);
  const viewport = page.locator('.pdf-viewport');
  await viewport.focus();
  await page.keyboard.press('Control+f');
  const search = page.getByRole('searchbox');
  await expect(search).toBeFocused();
  await search.dispatchEvent('compositionstart', { bubbles: true });
  await search.fill('fixture');
  await search.dispatchEvent('keydown', {
    key: 'Enter',
    isComposing: true,
    bubbles: true,
  });
  await search.dispatchEvent('keydown', {
    key: 'Escape',
    isComposing: true,
    bubbles: true,
  });
  await expect(search).toBeFocused();
  await expect(
    page.getByRole('status', { name: text.reading.results }),
  ).toHaveText(text.reading.enterQuery);
  await search.dispatchEvent('compositionend', { bubbles: true });
  await expect(page.locator('.text-match.active')).toBeInViewport();
  await search.press('Escape');
  await expect(viewport).toBeFocused();
  const download = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  const saved = await download;
  expect(saved.suggestedFilename()).toMatch(/\.pdf$/);
  expect(await saved.failure()).toBeNull();
});

test('scaled short windows keep the PDF entirely within the visible work area', async ({
  page,
}) => {
  for (const [width, height, minHeight] of [
    [1093, 614, 300],
    [683, 384, 145],
  ] as const) {
    await page.setViewportSize({ width, height });
    await open(page);
    const viewport = page.locator('.pdf-viewport');
    await expect
      .poll(async () => {
        const box = (await viewport.boundingBox())!;
        return box.y + box.height <= height + 1 && box.height >= minHeight;
      })
      .toBe(true);
    const toolbar = page.locator('.viewer-controls');
    expect(
      await toolbar.evaluate(
        (element) => element.scrollWidth - element.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);
    await button(page, text.fitPage).click();
    await expect(button(page, text.fitPage)).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  }
});
