import { expect, test } from '@playwright/test';
import { messages, locales } from '@pdf/i18n';
import { resolve } from 'node:path';
import { selectLocalFiles } from './file-selection';
for (const locale of locales) {
  test(`shared design ${locale}: narrow layouts, keyboard, local previews and no external document requests`, async ({
    page,
  }, testInfo) => {
    const text = messages[locale],
      external: string[] = [],
      errors: string[] = [];
    page.on('request', (request) => {
      if (
        /^https?:/.test(request.url()) &&
        !request.url().startsWith('http://127.0.0.1:4321/')
      )
        external.push(request.url());
    });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/${locale}/`);
    const button = (name: string) =>
      page
        .getByRole('button', { name, exact: true })
        .and(page.locator('button'));
    async function layout(name: string) {
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise<void>((painted) =>
          requestAnimationFrame(() => requestAnimationFrame(() => painted())),
        );
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth + 1,
        ),
      ).toBe(true);
      await page.screenshot({
        path: testInfo.outputPath(`${locale}-${name}.png`),
        animations: 'disabled',
        scale: 'css',
      });
    }
    await expect(button(text.viewer.choose)).toBeVisible();
    await expect(button(text.conversion.imagesToPdf)).toBeEnabled();
    await layout('home');
    await button(text.conversion.imagesToPdf).focus();
    await expect(button(text.conversion.imagesToPdf)).toBeFocused();
    await page.keyboard.press('Enter');
    await selectLocalFiles(
      page.locator('input[type=file]'),
      resolve('tests/fixtures/source/images/quadrants.png'),
    );
    await expect(page.locator('.conversion-preview img')).toBeVisible();
    await expect(button(text.conversion.save)).toBeEnabled();
    await layout('images');
    await button(text.composition.merge).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page
      .getByRole('dialog')
      .getByRole('button', {
        name: text.viewer.management.discard,
        exact: true,
      })
      .click();
    await layout('merge');
    await button(text.composition.viewer).click();
    await selectLocalFiles(
      page.locator('input[type=file]'),
      resolve('tests/fixtures/generated/geometry.pdf'),
    );
    await expect(
      page.locator('.pdf-page [data-render-state=ready]').first(),
    ).toBeVisible();
    await layout('viewer');
    const workspace = page.getByRole('combobox', {
      name: text.composition.tools,
      exact: true,
    });
    await expect(workspace).toHaveValue('viewer');
    await expect(workspace.locator('option')).toHaveText([
      text.composition.viewer,
      text.composition.merge,
      text.composition.split,
      text.conversion.imagesToPdf,
      text.conversion.pdfToImages,
      text.compression.title,
      text.security.title,
      text.redaction.title,
    ]);
    await workspace.focus();
    await expect(workspace).toBeFocused();
    await workspace.selectOption({ label: text.conversion.pdfToImages });
    await expect(workspace).toHaveValue('raster');
    await expect(
      page.getByRole('region', { name: text.conversion.pdfToImages }),
    ).toBeVisible();
    await expect(page.locator('.document-name')).toContainText('geometry.pdf');
    await layout('raster');
    expect(errors).toEqual([]);
    expect(external).toEqual([]);
  });
}

test('HiDPI and forced-colors keep conversion controls keyboard-operable', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 768, height: 900 },
    deviceScaleFactor: 2,
    forcedColors: 'active',
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  try {
    await page.goto('/en/');
    const tool = page.getByRole('button', {
      name: 'Images to PDF',
      exact: true,
    });
    await expect(tool).toBeEnabled();
    await tool.focus();
    await expect(tool).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('heading', { name: 'Images to PDF', exact: true }),
    ).toBeVisible();
    await selectLocalFiles(
      page.locator('input[type=file]'),
      resolve('tests/fixtures/source/images/alpha.png'),
    );
    const save = page.getByRole('button', { name: 'Create PDF', exact: true });
    await expect(save).toBeEnabled();
    await save.focus();
    await expect(save).toBeFocused();
    expect(
      await save.evaluate((e) => getComputedStyle(e).outlineStyle),
    ).not.toBe('none');
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
    expect(await page.evaluate(() => devicePixelRatio)).toBe(2);
  } finally {
    await context.close();
  }
});
