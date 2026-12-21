import { expect, test } from '@playwright/test';
import { locales, messages } from '@pdf/i18n';
import { resolve } from 'node:path';
import { selectLocalFiles } from './file-selection';

for (const locale of locales) {
  test(`localized page controls ${locale} change document state and keep the canvas accessible`, async ({
    page,
  }) => {
    const t = messages[locale].viewer;
    const button = (name: string) =>
      page.getByRole('button', { name, exact: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/${locale}/`);
    const picker = page.waitForEvent('filechooser');
    await button(t.choose).click();
    await (
      await picker
    ).setFiles(resolve('tests/fixtures/generated/pages-12.pdf'));
    await expect(button(t.management.save)).toBeEnabled();
    const viewport = page.locator('.pdf-viewport');
    const file = page.locator('.document-name');
    const shownPage = page.getByRole('textbox', { name: t.page, exact: true });
    await expect(shownPage).toHaveValue('1');
    expect((await viewport.boundingBox())?.height).toBeGreaterThanOrEqual(470);

    const thumbnails = button(t.thumbnails);
    const rail = page.getByRole('complementary', { name: t.thumbnails });
    await thumbnails.press('Space');
    await expect(thumbnails).toHaveAttribute('aria-pressed', 'true');
    const pageTwo = rail.getByRole('button', {
      name: `${t.page} 2`,
      exact: true,
    });
    await pageTwo.click();
    await expect(shownPage).toHaveValue('2');
    await expect(pageTwo).toHaveAttribute('aria-current', 'page');
    await expect(pageTwo).toHaveAttribute('aria-pressed', 'true');
    if (locale === 'ja') {
      for (const index of [1, 3, 4, 5, 6]) {
        const row = rail.getByRole('button', {
          name: `${t.page} ${index}`,
          exact: true,
        });
        await row.click();
        await expect(shownPage).toHaveValue(String(index));
        await expect(row).toHaveAttribute('aria-current', 'page');
      }
      await shownPage.fill('2');
      await shownPage.press('Enter');
      await pageTwo.click();
    }
    await button(t.management.clear).click();
    await expect(pageTwo).toHaveAttribute('aria-pressed', 'false');
    await expect(button(t.management.rotateLeft)).toBeDisabled();
    await button(t.management.selectAll).click();
    await expect(pageTwo).toHaveAttribute('aria-pressed', 'true');
    await button(t.management.rotateLeft).click();
    await expect(file).toContainText(t.management.dirty);
    await button(t.management.undo).click();
    await expect(file).not.toContainText(t.management.dirty);
    await button(t.management.redo).click();
    await expect(file).toContainText(t.management.dirty);
    await button(t.management.undo).click();
    await expect(file).not.toContainText(t.management.dirty);

    const viewOptions = page.locator('.view-disclosure summary');
    await expect(viewOptions).toHaveAccessibleName(t.controls.viewOptions);
    await viewOptions.press('Enter');
    await button(t.reading.last).click();
    await expect(shownPage).toHaveValue('12');
    await button(t.reading.first).click();
    await expect(shownPage).toHaveValue('1');
    await button(t.reading.last).press('Escape');
    await expect(viewOptions).toBeFocused();
    await expect(button(t.reading.last)).toBeHidden();
    await thumbnails.click();
    await expect(thumbnails).toHaveAttribute('aria-pressed', 'false');
    await expect(rail).toBeHidden();
    const nextLocale = locale === 'en' ? 'ja' : locale === 'ja' ? 'ko' : 'en';
    await page
      .getByRole('combobox', { name: messages[locale].language, exact: true })
      .selectOption(nextLocale);
    await expect(page.locator('html')).toHaveAttribute('lang', nextLocale);
    await expect(
      page.getByRole('button', {
        name: messages[nextLocale].viewer.choose,
        exact: true,
      }),
    ).toBeEnabled();
  });

  test(`localized edit actions ${locale} activate, change a PDF and reset safely`, async ({
    page,
  }) => {
    const t = messages[locale].viewer;
    const button = (name: string) =>
      page.getByRole('button', { name, exact: true });
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto(`/${locale}/`);
    const input = page.locator('.viewer input[type=file]');
    await expect(input).toBeEnabled();
    await selectLocalFiles(
      input,
      resolve('tests/fixtures/generated/pages-12.pdf'),
    );
    await expect(button(t.management.save)).toBeEnabled();
    const pageNumber = page.getByRole('textbox', { name: t.page, exact: true });
    await button(t.fitPage).click();
    await expect(button(t.fitPage)).toHaveAttribute('aria-pressed', 'true');
    await button(t.fitWidth).click();
    await expect(button(t.fitWidth)).toHaveAttribute('aria-pressed', 'true');

    await button(`${t.page} 2`).click();
    await button(t.management.duplicate).click();
    await expect(page.locator('.page-form')).toContainText(`${t.of} 13`);
    await button(t.management.undo).click();
    await expect(page.locator('.page-form')).toContainText(`${t.of} 12`);
    await button(`${t.page} 2`).click();
    await button(t.management.delete).click();
    const confirm = page.getByRole('dialog', { name: t.management.delete });
    await confirm
      .getByRole('button', { name: t.management.cancel, exact: true })
      .click();
    await expect(page.locator('.page-form')).toContainText(`${t.of} 12`);
    await button(t.management.delete).click();
    await confirm
      .getByRole('button', { name: t.management.delete, exact: true })
      .click();
    await expect(page.locator('.page-form')).toContainText(`${t.of} 11`);
    await button(t.management.undo).click();

    await button(`${t.page} 2`).click();
    const more = page.locator('.page-more summary');
    await more.press('Enter');
    await page
      .getByRole('spinbutton', { name: t.management.moveBefore, exact: true })
      .fill('1');
    await button(t.management.move).click();
    await pageNumber.fill('1');
    await pageNumber.press('Enter');
    await expect(
      page.locator('.pdf-page[data-page="1"] .textLayer'),
    ).toContainText('page 2 of 12');
    await button(t.management.undo).click();
    await expect(
      page.locator('.pdf-page[data-page="1"] .textLayer'),
    ).toContainText('page 1 of 12');
    await more.press('Enter');

    const picker = page.waitForEvent('filechooser');
    await button(t.textEditor.image).click();
    await (
      await picker
    ).setFiles(resolve('tests/fixtures/source/images/alpha.png'));
    const image = page.locator('[data-kind=image][data-selected=true]');
    await expect(image.locator('image')).toHaveAttribute('href', /^blob:/u);
    await button(t.management.undo).click();
    await expect(image).toHaveCount(0);

    await button(t.decorations.tool).click();
    const decorations = page.getByRole('complementary', {
      name: t.decorations.tool,
    });
    const preview = decorations.getByRole('spinbutton', {
      name: t.decorations.previewPage,
      exact: true,
    });
    await preview.fill('3');
    await preview.press('Enter');
    await expect(pageNumber).toHaveValue('3');
    await preview.fill('0');
    await preview.press('Enter');
    await expect(preview).toHaveValue('3');
    await decorations
      .getByRole('button', { name: t.decorations.close, exact: true })
      .click();
    await expect(decorations).toHaveCount(0);

    const search = button(t.reading.search);
    await search.click();
    await expect(page.getByRole('searchbox')).toBeFocused();
    await button(t.reading.closeSearch).click();
    await expect(page.getByRole('searchbox')).toHaveCount(0);
    await expect(search).toBeFocused();
  });
}
