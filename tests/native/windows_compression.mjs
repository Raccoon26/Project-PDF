import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { performance } from 'node:perf_hooks';
import { isAbsolute, join, relative } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { chromium, expect } from '@playwright/test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { compressionFixture } from '../fixtures/compression-fixture.ts';

const exec = promisify(execFile);
const root = process.env.PDFNEKO_PROJECT_ROOT;
const development = process.env.PDFNEKO_DEV_ROOT;
const exe = process.env.PDFNEKO_NATIVE_EXE;
const profile = process.env.WEBVIEW2_USER_DATA_FOLDER;
assert.ok(
  process.platform === 'win32' && root && development && exe && profile,
);
for (const path of [development, exe, profile]) {
  const component = relative(root, path);
  assert.ok(
    isAbsolute(path) &&
      component &&
      !component.startsWith('..') &&
      !isAbsolute(component),
  );
}
const output = join(
  development,
  'test-output',
  'windows-compression',
  String(Date.now()),
);
await mkdir(output, { recursive: true });
const input = join(output, 'uncompressed.pdf');
const saved = join(output, 'compressed.pdf');
const edited = join(output, 'compressed-form-edit.pdf');
const original = await compressionFixture();
await writeFile(input, original);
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
  const control = (id) => page.locator(`[data-control="${id}"]`);
  async function picker(locator, file) {
    await locator.click();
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
  await control('workspace.compress').click();
  await picker(control('compression.open'), input);
  await expect(control('compression.analysis')).toBeVisible();
  await control('compression.preset').selectOption('balanced');
  const time = performance.now();
  await control('compression.start').click();
  await expect(control('compression.result')).toContainText(
    'Verified compressed PDF',
    { timeout: 30_000 },
  );
  report.runMilliseconds = performance.now() - time;
  await control('compression.after').click();
  await expect(
    control('compression.preview').locator('canvas'),
  ).toHaveAttribute('data-render-state', 'ready');
  await picker(control('compression.save'), saved);
  await expect(control('compression.save')).toBeEnabled({ timeout: 20_000 });
  const bytes = await readFile(saved);
  assert.ok(bytes.length < original.length / 3);
  await exec('qpdf', ['--check', saved], { windowsHide: true });
  const extracted = await exec('pdftotext', [saved, '-'], {
    windowsHide: true,
  });
  assert.match(extracted.stdout, /Persistent OCR 3051/);
  await exec(
    'pdftoppm',
    [
      '-png',
      '-singlefile',
      '-r',
      '72',
      saved,
      join(output, 'compressed-render'),
    ],
    { windowsHide: true },
  );
  const task = getDocument({ data: Uint8Array.from(bytes), verbosity: 0 });
  try {
    const pdf = await task.promise;
    assert.equal(pdf.numPages, 2);
    const fields = await (await pdf.getPage(1)).getAnnotations();
    assert.ok(
      fields.some(
        (field) =>
          field.fieldName === 'patient.reference' &&
          field.fieldValue === 'Sample 45' &&
          field.hasAppearance,
      ),
    );
  } finally {
    await task.destroy();
  }
  report.checks.push(
    'offline compression, native picker and Save As, QPDF, Poppler and PDF.js',
  );
  report.inputBytes = original.length;
  report.outputBytes = bytes.length;
  await control('workspace.viewer').click();
  await picker(
    page.getByRole('button', { name: 'Choose a PDF', exact: true }),
    saved,
  );
  await control('forms.open').click();
  await expect(control('forms.fill.text')).toHaveValue('Sample 45');
  await control('forms.fill.text').fill('Edited offline 15');
  await control('forms.fill.text').press('Enter');
  await picker(control('document.save'), edited);
  await expect(control('document.save')).toBeEnabled({ timeout: 20_000 });
  const review = getDocument({
    data: Uint8Array.from(await readFile(edited)),
    verbosity: 0,
  });
  try {
    const field = (
      await (await (await review.promise).getPage(1)).getAnnotations()
    ).find((annotation) => annotation.fieldName === 'patient.reference');
    assert.equal(field?.fieldValue, 'Edited offline 15');
  } finally {
    await review.destroy();
  }
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.externalRequests, []);
  report.checks.push(
    'reopen compressed output in WebView2 and fill its original form',
  );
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
