import { expect, test } from '@playwright/test';
import { locales, messages } from '@pdf/i18n';
import appConfig from '../../apps/desktop/src-tauri/tauri.conf.json' with { type: 'json' };
for (const locale of locales) {
  test(`static ${locale} page hydrates under CSP and supports language switching`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const response = await page.goto(`/${locale}/`);
    expect(response?.headers()['content-security-policy']).toContain(
      "default-src 'self'",
    );
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      messages[locale].privacy,
    );
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      new RegExp(`/${locale}/$`),
    );
    expect(await page.locator('link[hreflang]').count()).toBe(4);
    await page.waitForFunction(
      () => !document.querySelector('astro-island[ssr]'),
    );
    const next = locale === 'en' ? 'ja' : 'en';
    await page.getByRole('combobox').selectOption(next);
    await expect(page).toHaveURL(new RegExp(`/${next}/$`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      messages[next].privacy,
    );
    expect(errors).toEqual([]);
  });
}
test('detects browser locale at entry but respects explicit language routes', async ({
  browser,
}) => {
  const context = await browser.newContext({ locale: 'ko-KR' });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4321/');
  await expect(page).toHaveURL(/\/ko\/$/);
  await page.goto('http://127.0.0.1:4321/ja/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    messages.ja.privacy,
  );
  await context.close();
});
test('Desktop shared UI remains interactive offline without external requests', async ({
  page,
  context,
}) => {
  const external: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith('http://127.0.0.1:1420'))
      external.push(request.url());
  });
  await page.goto('http://127.0.0.1:1420');
  await expect(page.getByRole('combobox')).toBeVisible();
  await context.setOffline(true);
  for (const locale of locales) {
    await page.getByRole('combobox').selectOption(locale);
    await expect(page.getByText(messages[locale].offline)).toBeVisible();
    await expect(page.getByText(messages[locale].viewer.notice)).toBeVisible();
    await expect(
      page.locator('[data-control="workspace.app-version"]'),
    ).toHaveText(
      `· ${messages[locale].appVersion.replace('{version}', appConfig.version)}`,
    );
  }
  expect(external).toEqual([]);
});
test('static documents remain readable with JavaScript disabled and sitemap is localized', async ({
  browser,
  request,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4321/en/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    messages.en.privacy,
  );
  await expect(
    page.getByRole('button', { name: 'Images to PDF', exact: true }),
  ).toBeDisabled();
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.ok()).toBe(true);
  for (const locale of locales)
    expect(await sitemap.text()).toContain(`/${locale}/`);
  await context.close();
});
