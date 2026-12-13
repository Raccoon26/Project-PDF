import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { isAbsolute, join, relative } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { chromium, expect } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const exec = promisify(execFile);
const root = process.env.PDFNEKO_PROJECT_ROOT;
const development = process.env.PDFNEKO_DEV_ROOT;
const exe = process.env.PDFNEKO_NATIVE_EXE;
const profile = process.env.WEBVIEW2_USER_DATA_FOLDER;
assert.ok(
  process.platform === 'win32' && root && development && exe && profile,
);
for (const path of [development, exe, profile]) {
  assert.ok(isAbsolute(path));
  const fromRoot = relative(root, path);
  assert.ok(fromRoot && !fromRoot.startsWith('..') && !isAbsolute(fromRoot));
}
const output = join(
  development,
  'test-output',
  'windows-forms',
  String(Date.now()),
);
await mkdir(output, { recursive: true });
const input = join(output, 'form-test.pdf');
const saved = join(output, 'form-saved.pdf');
const structured = join(output, 'form-structured.pdf');
const exported = join(output, 'form-values.json');
const document = await PDFDocument.create();
const first = document.addPage([440, 590]);
first.drawText('Original native input', { x: 30, y: 530 });
const existing = document.getForm().createTextField('application.name');
existing.setText('Before');
existing.addToPage(first, { x: 42, y: 330, width: 220, height: 24 });
await writeFile(input, await document.save());
const server = createServer();
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const { port } = server.address();
await new Promise((done, reject) =>
  server.close((error) => (error ? reject(error) : done())),
);
const endpoint = `http://127.0.0.1:${port}`;
const child = spawn(exe, [], {
  cwd: root,
  stdio: 'ignore',
  env: {
    ...process.env,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
      `--remote-debugging-port=${port} --remote-debugging-address=127.0.0.1 ` +
      '--proxy-server=http://127.0.0.1:9 --proxy-bypass-list=<-loopback>;localhost;127.0.0.1;tauri.localhost;ipc.localhost ' +
      '--disable-background-networking --disable-component-update',
  },
});
const report = { passed: false, checks: [], externalRequests: [], errors: [] };
child.on('error', (error) => report.errors.push(error.name));
let browser;
try {
  for (let i = 0; i < 120; i++) {
    if (
      await globalThis.fetch(endpoint + '/json/list').then(
        (response) => response.ok,
        () => false,
      )
    )
      break;
    assert.equal(child.exitCode, null);
    await delay(150);
  }
  browser = await chromium.connectOverCDP(endpoint, { timeout: 15_000 });
  let page;
  for (let i = 0; !page && i < 100; i++) {
    page = browser
      .contexts()
      .flatMap((context) => context.pages())
      .find(
        (candidate) => new URL(candidate.url()).hostname === 'tauri.localhost',
      );
    if (!page) await delay(150);
  }
  assert.ok(page);
  page.on('pageerror', (error) => report.errors.push(error.name));
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (
      url.protocol.startsWith('http') &&
      !['tauri.localhost', 'ipc.localhost', 'localhost', '127.0.0.1'].includes(
        url.hostname,
      )
    )
      report.externalRequests.push(url.origin);
  });
  await page.locator('.locale-picker select').selectOption('en');
  const button = (name) => page.getByRole('button', { name, exact: true });
  const control = (id) => page.locator(`[data-control="${id}"]`);
  async function select(control, file) {
    await control.click();
    const { stdout } = await exec(
      'pwsh.exe',
      [
        '-NoProfile',
        '-File',
        join(root, 'tests', 'native', 'windows_picker.ps1'),
        '-AppPid',
        String(child.pid),
        '-FilePath',
        file,
      ],
      { timeout: 24_000, windowsHide: true },
    );
    assert.match(stdout, /Windows file dialog selected/);
  }
  await select(button('Choose a PDF'), input);
  await control('forms.open').click();
  const field = control('forms.fill.text');
  const value = 'WebView2 日本語 한국어';
  await expect(field).toHaveValue('Before');
  await field.fill(value);
  await field.press('Enter');
  await control('history.undo').click();
  await expect(field).toHaveValue('Before');
  await control('history.redo').click();
  await expect(field).toHaveValue(value);
  report.checks.push('native PDF picker, existing field, CJK, undo and redo');
  await control('forms.mode.design').click();
  await control('forms.kind').selectOption('checkbox');
  await control('forms.add.centered').click();
  await control('forms.mode.fill').click();
  await control('forms.fill.checkbox').check();
  await control('forms.actions').click();
  await select(control('forms.data.export'), exported);
  await expect
    .poll(
      async () => {
        const data = await readFile(exported, 'utf8').catch(() => '');
        return data ? JSON.parse(data).fields.length : 0;
      },
      { timeout: 12_000, message: 'Native JSON Save As finished writing' },
    )
    .toBe(2);
  await select(control('document.save'), saved);
  await expect(control('document.save')).toBeEnabled({ timeout: 25_000 });
  await exec('qpdf', ['--check', saved], { windowsHide: true });
  await exec(
    'pdftoppm',
    [
      '-f',
      '1',
      '-l',
      '1',
      '-png',
      '-singlefile',
      saved,
      join(output, 'native'),
    ],
    { windowsHide: true },
  );
  const engine = getDocument({
    data: Uint8Array.from(await readFile(saved)),
    verbosity: 0,
  });
  try {
    const pdf = await engine.promise;
    const annotations = await (await pdf.getPage(1)).getAnnotations();
    assert.equal(
      annotations.find((item) => item.fieldName === 'application.name')
        .fieldValue,
      value,
    );
    assert.equal(annotations.find((item) => item.checkBox).fieldValue, 'Yes');
    assert.ok(annotations.every((item) => item.hasAppearance));
  } finally {
    await engine.destroy();
  }
  report.checks.push(
    'new checkbox, native JSON and PDF Save As, qpdf, Poppler and PDF.js',
  );
  await select(button('Choose a PDF'), saved);
  await expect(page.locator('.document-name')).toContainText('form-saved.pdf');
  await expect(control('forms.open')).toHaveAttribute('aria-expanded', 'false');
  await control('forms.open').click();
  await expect(field).toHaveValue(value);
  await expect(control('forms.fill.checkbox')).toBeChecked();
  await button('Page 1').click();
  await control('pages.duplicate').click();
  await expect(page.locator('.page-form')).toContainText('of 2');
  await control('history.undo').click();
  await expect(page.locator('.page-form')).toContainText('of 1');
  await control('history.redo').click();
  await expect(page.locator('.page-form')).toContainText('of 2');
  const copyField = page.locator(
    '.pdf-page[data-page="2"] [data-control="forms.fill.text"]',
  );
  const copyValue = 'Saved copy 東京 복제';
  await expect(copyField).toHaveValue(value);
  await copyField.fill(copyValue);
  await copyField.press('Enter');
  await expect(copyField).toHaveValue(copyValue);
  await expect(
    page.locator('.pdf-page[data-page="1"] [data-control="forms.fill.text"]'),
  ).toHaveValue(value);
  await button('Insert blank page').click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByRole('combobox', { name: 'Insert position', exact: true })
    .selectOption('end');
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
  await button('Page 3').click();
  await control('forms.mode.design').click();
  await control('forms.kind').selectOption('text');
  await control('forms.add.centered').click();
  await control('forms.property.name').fill('application.newpage');
  await control('forms.property.apply').click();
  await control('forms.mode.fill').click();
  const blankValue = 'Blank page 서울';
  const blankField = page.locator(
    '.pdf-page[data-page="3"] [data-control="forms.fill.text"]',
  );
  await blankField.fill(blankValue);
  await blankField.press('Enter');
  await select(control('document.save'), structured);
  await expect(control('document.save')).toBeEnabled({ timeout: 25_000 });
  await exec('qpdf', ['--check', structured], { windowsHide: true });
  await exec('pdftoppm', ['-png', structured, join(output, 'structured')], {
    windowsHide: true,
  });
  const structuredPdf = getDocument({
    data: Uint8Array.from(await readFile(structured)),
    verbosity: 0,
  });
  try {
    const pdf = await structuredPdf.promise;
    assert.equal(pdf.numPages, 3);
    const annotations = await (await pdf.getPage(2)).getAnnotations();
    const duplicate = annotations.find((item) =>
      /\.application\.name$/u.test(item.fieldName),
    );
    assert.match(duplicate?.fieldName ?? '', /^PDFNekoCopy\d+\./u);
    assert.equal(duplicate.fieldValue, copyValue);
    assert.ok(duplicate.hasAppearance);
    assert.equal(annotations.find((item) => item.checkBox).fieldValue, 'Yes');
    const blankAnnotation = (
      await (await pdf.getPage(3)).getAnnotations()
    ).find((item) => item.fieldName === 'application.newpage');
    assert.equal(blankAnnotation?.fieldValue, blankValue);
    assert.ok(blankAnnotation.hasAppearance);
  } finally {
    await structuredPdf.destroy();
  }
  await select(button('Choose a PDF'), structured);
  await expect(page.locator('.document-name')).toContainText(
    'form-structured.pdf',
  );
  await expect(page.locator('.page-form')).toContainText('of 3');
  report.checks.push(
    'native page duplication, undo and redo, immediate independent values, field on new page, independent validation and reopen',
  );
  await button('Close document').click();
  await expect(page.locator('.pdf-page canvas')).toHaveCount(0);
  await expect.poll(() => page.workers().length).toBe(0);
  report.checks.push('native reopen, saved values and document cleanup');
  assert.deepEqual(report.externalRequests, []);
  assert.deepEqual(report.errors, []);
  report.passed = true;
} finally {
  await browser?.close().catch(() => {});
  if (child.exitCode === null) child.kill();
  await writeFile(
    join(output, 'results.json'),
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report));
}
