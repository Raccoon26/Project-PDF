import { expect, test } from '@playwright/test';
import { messages, locales } from '@pdf/i18n';
import { resolve } from 'node:path';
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
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth + 1,
        ),
      ).toBe(true);
      await page.screenshot({
        path: testInfo.outputPath(`${locale}-${name}.png`),
        fullPage: true,
      });
    }
    await expect(button(text.viewer.choose)).toBeVisible();
    await layout('home');
    await button(text.conversion.imagesToPdf).focus();
    await expect(button(text.conversion.imagesToPdf)).toBeFocused();
    await page.keyboard.press('Enter');
    await page
      .locator('input[type=file]')
      .setInputFiles(resolve('tests/fixtures/source/images/quadrants.png'));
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
    await page
      .locator('input[type=file]')
      .setInputFiles(resolve('tests/fixtures/generated/geometry.pdf'));
    await expect(
      page.locator('.pdf-page [data-render-state=ready]').first(),
    ).toBeVisible();
    await layout('viewer');
    await button(text.conversion.pdfToImages).click();
    await layout('raster');
    expect(errors).toEqual([]);
    expect(external).toEqual([]);
  });
}
