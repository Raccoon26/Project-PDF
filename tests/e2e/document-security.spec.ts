import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFString,
} from 'pdf-lib';
import { messages, locales } from '@pdf/i18n';
import { compressionFixture } from '../fixtures/compression-fixture';
import { selectLocalFiles } from './file-selection';

const control = (page: Page, id: string) =>
  page.locator(`[data-control="security.${id}"]`);
const owner = 'synthetic-owner-paper-neko';
const user = 'neko-test-한국-日本!';
const fixture = resolve('tests/fixtures/source/password.pdf');
const text = messages.en.security;
const qpdf = (args: string[]) =>
  execFileSync('qpdf', args, { encoding: 'utf8' });

async function open(page: Page, path: string) {
  await expect(control(page, 'open')).toBeEnabled();
  await selectLocalFiles(control(page, 'file'), path);
}
async function useTool(page: Page) {
  await page.goto('/en/');
  await page.locator('[data-control="workspace.security"]').click();
}
async function passwords(page: Page, opening = user, managing = owner) {
  await control(page, 'user').fill(opening);
  await control(page, 'repeat-user').fill(opening);
  await control(page, 'owner').fill(managing);
  await control(page, 'repeat-owner').fill(managing);
}
async function download(page: Page, trigger: string, path: string) {
  const output = page.waitForEvent('download');
  await control(page, trigger).click();
  await (await output).saveAs(path);
  await expect(page.getByRole('status')).toHaveText(text.saved);
}

test('AES-256 Save As uses independent credentials and permissions, preserves PDF content, and reopens in PDF.js', async ({
  page,
}, info) => {
  const external: string[] = [];
  page.context().on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.hostname !== '127.0.0.1')
      external.push(url.origin);
  });
  await useTool(page);
  const original = info.outputPath('source.pdf');
  await writeFile(original, await compressionFixture(100, 100, 1));
  await open(page, original);
  await expect(control(page, 'encrypt')).toBeVisible();
  await passwords(page);
  await control(page, 'repeat-user').fill('different');
  await control(page, 'encrypt').press('Enter');
  await expect(page.getByRole('alert')).toHaveText(text.mismatch);
  await control(page, 'repeat-user').fill(user);
  await control(page, 'reveal').press('Space');
  await expect(control(page, 'user')).toHaveAttribute('type', 'text');
  await control(page, 'user').press('Escape');
  await expect(control(page, 'user')).toHaveAttribute('type', 'password');
  await control(page, 'permissions').click();
  await control(page, 'permission-print').selectOption('low');
  await control(page, 'permission-extract').uncheck();
  await control(page, 'permission-annotate').uncheck();
  await control(page, 'permission-assemble').uncheck();
  await control(page, 'permission-modifyOther').uncheck();
  const encrypted = info.outputPath('encrypted.pdf');
  await download(page, 'encrypt', encrypted);
  const report = JSON.parse(
    qpdf([`--password=${owner}`, '--json', '--json-key=encrypt', encrypted]),
  ).encrypt;
  expect(report.parameters).toMatchObject({ R: 6, bits: 256, method: 'AESv3' });
  expect(report.capabilities).toMatchObject({
    printlow: true,
    printhigh: false,
    extract: false,
    modifyforms: true,
    modifyother: false,
  });
  expect(report.ownerpasswordmatched).toBe(true);
  qpdf([`--password=${user}`, '--check', encrypted]);
  expect(execFileSync('pdftotext', ['-upw', user, encrypted, '-'])).toEqual(
    execFileSync('pdftotext', [original, '-']),
  );
  await open(page, encrypted);
  await expect(page.getByRole('alert')).toHaveText(
    text.errors['password-required'],
  );
  await expect(control(page, 'current')).toBeFocused();
  await control(page, 'current').fill('synthetic-wrong-password');
  await control(page, 'current').dispatchEvent('keydown', {
    key: 'Enter',
    isComposing: true,
    bubbles: true,
  });
  await expect(control(page, 'current')).toHaveValue(
    'synthetic-wrong-password',
  );
  await control(page, 'current').press('Enter');
  await expect(page.getByRole('alert')).toHaveText(
    text.errors['wrong-password'],
  );
  await expect(control(page, 'current')).toBeFocused();
  await control(page, 'current').fill(user);
  await control(page, 'authenticate').click();
  await expect(page.getByRole('region', { name: text.title })).toContainText(
    text.roles.user,
  );
  await expect(control(page, 'decrypt')).toHaveCount(0);
  await page.locator('[data-control="workspace.viewer"]').click();
  await selectLocalFiles(
    page.locator('.viewer input[type=file]').first(),
    encrypted,
  );
  await page.locator('.viewer input[type=password]').fill(user);
  await page.locator('.viewer input[type=password]').press('Enter');
  await expect(
    page.locator('.pdf-page [data-render-state=ready]').first(),
  ).toBeVisible();
  await expect(page.locator('.pdf-page .textLayer').first()).toContainText(
    'Persistent OCR 3051',
  );
  expect(external).toEqual([]);
});

test('owner changes metadata without losing encryption, rotates credentials and removes encryption explicitly', async ({
  page,
}, info) => {
  await useTool(page);
  await open(page, fixture);
  await expect(control(page, 'authenticate')).toBeVisible();
  await control(page, 'current').fill('owner-test');
  await control(page, 'authenticate').click();
  await control(page, 'metadata').click();
  await control(page, 'metadata-title').fill('日本語 PDF 한국어');
  await control(page, 'metadata-author').fill('Synthetic owner');
  await control(page, 'metadata-language').fill('ko-KR');
  await control(page, 'metadata-created').fill('2026-12-14T08:00:01+09:00');
  await control(page, 'current').fill('owner-test');
  const edited = info.outputPath('protected-metadata.pdf');
  await download(page, 'save-metadata', edited);
  const json = JSON.parse(
    qpdf(['--password=owner-test', '--json', '--json-key=encrypt', edited]),
  ).encrypt;
  expect(json.ownerpasswordmatched).toBe(true);
  expect(json.parameters).toMatchObject({ R: 6, P: -4, method: 'AESv3' });
  const metadata = qpdf([
    '--password=viewer-test',
    '--show-object=trailer',
    edited,
  ]);
  expect(metadata).toContain('/Encrypt');
  const plainMetadata = info.outputPath('inspect-properties.pdf');
  qpdf(['--password=viewer-test', '--decrypt', edited, plainMetadata]);
  const plain = await PDFDocument.load(await readFile(plainMetadata), {
    updateMetadata: false,
  });
  expect(plain.getTitle()).toBe('日本語 PDF 한국어');
  expect(plain.catalog.lookup(PDFName.of('Metadata'))).toBeDefined();
  await open(page, edited);
  await control(page, 'current').fill('owner-test');
  await control(page, 'authenticate').click();
  await control(page, 'passwords').click();
  await passwords(page, 'rotated-user-test', 'rotated-owner-test');
  await control(page, 'current').fill('owner-test');
  const rotated = info.outputPath('rotated.pdf');
  await download(page, 'encrypt', rotated);
  qpdf(['--password=rotated-user-test', '--check', rotated]);
  expect(() =>
    execFileSync('qpdf', ['--password=viewer-test', '--check', rotated], {
      stdio: 'pipe',
    }),
  ).toThrow();
  await open(page, rotated);
  await control(page, 'current').fill('rotated-owner-test');
  await control(page, 'authenticate').click();
  await control(page, 'current').fill('rotated-owner-test');
  await control(page, 'decrypt').click();
  await control(page, 'confirm-cancel').click();
  await expect(control(page, 'decrypt')).toBeFocused();
  await control(page, 'decrypt').click();
  const decrypted = info.outputPath('decrypted.pdf');
  await download(page, 'confirm-apply', decrypted);
  expect(qpdf(['--show-encryption', decrypted])).toContain('not encrypted');
  qpdf(['--check', decrypted]);
  expect(
    execFileSync('pdftotext', ['-upw', 'viewer-test', fixture, '-']),
  ).toEqual(execFileSync('pdftotext', [decrypted, '-']));
});

test('migrates legacy encryption and can explicitly leave XMP readable without an opening password', async ({
  page,
}, info) => {
  await useTool(page);
  const original = resolve('tests/fixtures/generated/pages-100.pdf');
  const legacy = info.outputPath('rc4.pdf');
  qpdf([
    '--allow-weak-crypto',
    original,
    '--encrypt',
    'legacy-user-fixture',
    'legacy-owner-fixture',
    '40',
    '--',
    legacy,
  ]);
  await open(page, legacy);
  await control(page, 'current').fill('legacy-owner-fixture');
  await control(page, 'authenticate').click();
  await expect(page.getByRole('region', { name: text.title })).toContainText(
    text.rc4,
  );
  await control(page, 'metadata').click();
  await control(page, 'metadata-title').fill('Visible XMP fixture');
  await control(page, 'current').fill('legacy-owner-fixture');
  const metadata = info.outputPath('legacy-metadata.pdf');
  await download(page, 'save-metadata', metadata);
  await open(page, metadata);
  await control(page, 'current').fill('legacy-owner-fixture');
  await control(page, 'authenticate').click();
  await control(page, 'passwords').click();
  await control(page, 'empty-user').check();
  await expect(control(page, 'user')).toBeDisabled();
  await control(page, 'owner').fill(owner);
  await control(page, 'repeat-owner').fill(owner);
  await control(page, 'permissions').click();
  await control(page, 'clear-xmp').check();
  await control(page, 'permission-form').uncheck();
  await control(page, 'current').fill('legacy-owner-fixture');
  const result = info.outputPath('modern-open.pdf');
  await download(page, 'encrypt', result);
  expect(qpdf(['--show-encryption', result])).toContain('R = 6');
  expect(
    JSON.parse(qpdf(['--json', '--json-key=encrypt', result])).encrypt
      .capabilities.modifyforms,
  ).toBe(false);
  const trailer = qpdf([
    `--password=${owner}`,
    '--show-object=trailer',
    result,
  ]);
  const ref = /\/Encrypt\s+(\d+)\s+(\d+)\s+R/u.exec(trailer);
  expect(ref).not.toBeNull();
  expect(
    qpdf([
      `--password=${owner}`,
      `--show-object=${ref![1]},${ref![2]}`,
      result,
    ]),
  ).toContain('/EncryptMetadata false');
  expect(
    (await readFile(result)).includes(Buffer.from('Visible XMP fixture')),
  ).toBe(true);
  await open(page, result);
  await expect(page.getByRole('region', { name: text.title })).toContainText(
    text.roles.user,
  );
  await control(page, 'current-permissions').press('Enter');
  await expect(
    page.getByText(text.permissionLabels.form, { exact: true }),
  ).toBeVisible();
  await expect(control(page, 'decrypt')).toHaveCount(0);
});

test('metadata drafts, removal, keyboard and layout work at desktop sizes and high DPI', async ({
  browser,
}, info) => {
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
    forcedColors: 'active',
  });
  try {
    const page = await context.newPage();
    await page.goto('http://127.0.0.1:4321/en/');
    await page.locator('[data-control="workspace.security"]').click();
    const input = info.outputPath('info.pdf');
    const pdf = await PDFDocument.create();
    pdf.addPage().drawText('Synthetic scope marker');
    pdf.setTitle('Original title');
    pdf.setAuthor('Original author');
    pdf.context
      .lookup(pdf.context.trailerInfo.Info, PDFDict)
      .set(PDFName.of('FixtureCustom'), PDFName.of('Synthetic'));
    await writeFile(input, await pdf.save());
    await open(page, input);
    await control(page, 'advanced').press('Enter');
    await expect(page.getByText('FixtureCustom')).toBeVisible();
    await control(page, 'metadata').click();
    await control(page, 'metadata-title').fill('Before reset');
    await control(page, 'reset').press('Space');
    await expect(control(page, 'metadata-title')).toHaveValue('Original title');
    await control(page, 'metadata-author').clear();
    await control(page, 'metadata-subject').fill('Synthetic subject');
    await control(page, 'metadata-keywords').fill('한국, 日本, PDF');
    await control(page, 'metadata-creator').fill('Synthetic authoring app');
    await control(page, 'metadata-producer').fill('Synthetic producer');
    await control(page, 'metadata-modified').fill('2026-12-14');
    await control(page, 'clear-custom').press('Space');
    for (const [width, height] of [
      [683, 384],
      [1024, 768],
      [1280, 720],
      [1366, 768],
      [1920, 1080],
    ] as const) {
      await page.setViewportSize({ width, height });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await expect(control(page, 'save-metadata')).toBeEnabled();
    }
    const result = info.outputPath('metadata.pdf');
    await download(page, 'save-metadata', result);
    const revised = await PDFDocument.load(await readFile(result), {
      updateMetadata: false,
    });
    expect(revised.getAuthor()).toBeUndefined();
    expect(revised.getSubject()).toBe('Synthetic subject');
    expect(revised.getProducer()).toBe('Synthetic producer');
    const infoDict = revised.context.lookup(
      revised.context.trailerInfo.Info,
      PDFDict,
    );
    expect(infoDict.has(PDFName.of('FixtureCustom'))).toBe(false);
    expect(
      infoDict
        .lookup(PDFName.of('ModDate'), PDFString, PDFHexString)
        .decodeText(),
    ).toBe('D:20261214');
    await open(page, result);
    await expect(control(page, 'metadata-subject')).toHaveValue(
      'Synthetic subject',
    );
    await control(page, 'clear-all').click();
    const stripped = info.outputPath('metadata-removed.pdf');
    await download(page, 'confirm-apply', stripped);
    const cleared = await PDFDocument.load(await readFile(stripped), {
      updateMetadata: false,
    });
    expect(cleared.context.trailerInfo.Info).toBeUndefined();
    expect(cleared.catalog.has(PDFName.of('Metadata'))).toBe(false);
    expect(
      execFileSync('pdftotext', [stripped, '-'], { encoding: 'utf8' }),
    ).toContain('Synthetic scope marker');
  } finally {
    await context.close();
  }
});

test('supports cancelling a local job and blocks certified documents from security rewrites', async ({
  page,
}) => {
  await useTool(page);
  const runtimeAsset = '**/pdf-assets/security/qpdf-core.wasm';
  let resume = () => {};
  const held = new Promise<void>((done) => {
    resume = done;
  });
  await page.route(runtimeAsset, async (route) => {
    await held;
    await route.abort().catch(() => {});
  });
  await open(page, fixture);
  await control(page, 'cancel').press('Enter');
  await expect(page.getByRole('alert')).toHaveText(text.errors.cancelled);
  resume();
  await page.unroute(runtimeAsset);
  await open(page, resolve('tests/fixtures/source/signatures/certified.pdf'));
  await expect(page.getByRole('region', { name: text.title })).toContainText(
    messages.en.viewer.management.capabilities['signature-certified'],
  );
  await expect(control(page, 'encrypt')).toHaveCount(0);
});

for (const locale of locales) {
  test(`localized security mode works from a narrow workspace (${locale})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/${locale}/`);
    await page.locator('[data-control="workspace.security"]').click();
    const compact = page.locator('[data-control="workspace.switch"]');
    await expect(compact).toHaveValue('security');
    await open(page, fixture);
    await expect(page.getByRole('alert')).toHaveText(
      messages[locale].security.errors['password-required'],
    );
    await control(page, 'current').fill('owner-test');
    await control(page, 'authenticate').press('Enter');
    await expect(control(page, 'encrypt')).toBeVisible();
    await control(page, 'metadata').press('Space');
    await expect(control(page, 'metadata-title')).toHaveAccessibleName(
      messages[locale].security.fields.title,
    );
    const horizontal = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(horizontal).toBeLessThanOrEqual(390);
  });
}
