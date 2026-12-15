import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { performance } from 'node:perf_hooks';
import { basename, isAbsolute, join, relative } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { chromium, expect } from '@playwright/test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { compressionFixture } from '../fixtures/compression-fixture.ts';

const exec = promisify(execFile);
const root = process.env.PDFNEKO_PROJECT_ROOT;
const dev = process.env.PDFNEKO_DEV_ROOT;
const exe = process.env.PDFNEKO_NATIVE_EXE;
const profile = process.env.WEBVIEW2_USER_DATA_FOLDER;
assert.ok(process.platform === 'win32' && root && dev && exe && profile);
for (const path of [dev, exe, profile]) {
  const part = relative(root, path);
  assert.ok(
    isAbsolute(path) && part && !part.startsWith('..') && !isAbsolute(part),
  );
}
const output = join(dev, 'test-output', 'windows-security', String(Date.now()));
await mkdir(output, { recursive: true });
const plain = join(output, 'plain.pdf');
const encrypted = join(output, 'protected.pdf');
const edited = join(output, 'metadata-protected.pdf');
const removed = join(output, 'metadata-removed.pdf');
const rotated = join(output, 'rotated.pdf');
const decrypted = join(output, 'decrypted.pdf');
const user = 'Windows-閲覧-한국-16';
const owner = 'Windows-synthetic-owner-16';
const newUser = 'Windows-synthetic-user-rotated';
const newOwner = 'Windows-synthetic-owner-rotated';
const original = await compressionFixture(240, 240, 2);
await writeFile(plain, original);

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
const report = {
  passed: false,
  checks: [],
  externalRequests: [],
  errors: [],
  timingMs: {},
};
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
  page.context().on('request', (request) => {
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
  const security = (id) => control(`security.${id}`);
  async function workspace(id) {
    const button = control(`workspace.${id}`);
    if (await button.isVisible()) await button.click();
    else await control('workspace.switch').selectOption(id);
  }
  async function picker(locator, file) {
    await locator.click();
    const { stdout } = await exec(
      'pwsh.exe',
      [
        '-NoProfile',
        '-File',
        join(root, 'tests/native/windows_picker.ps1'),
        '-AppPid',
        String(child.pid),
        '-FilePath',
        file,
      ],
      { timeout: 24_000, windowsHide: true },
    );
    assert.match(stdout, /Windows file dialog selected/u);
  }
  async function save(id, file, timing) {
    const before = performance.now();
    await picker(security(id), file);
    await expect(page.getByRole('status')).toHaveText(/Copy saved/, {
      timeout: 20_000,
    });
    report.timingMs[timing] = performance.now() - before;
  }
  async function open(file) {
    await picker(security('open'), file);
    await expect(page.locator('.security-workspace .document-name')).toHaveText(
      basename(file),
    );
    await expect(security('open')).toBeEnabled();
  }
  async function fill(opening, managing) {
    await security('user').fill(opening);
    await security('repeat-user').fill(opening);
    await security('owner').fill(managing);
    await security('repeat-owner').fill(managing);
  }
  async function auth(pass) {
    await security('current').fill(pass);
    await security('authenticate').click();
    await expect(security('decrypt')).toBeVisible({ timeout: 15_000 });
  }
  await workspace('security');
  await open(plain);
  await fill(user, owner);
  await security('permissions').click();
  await security('permission-print').selectOption('low');
  await security('permission-extract').uncheck();
  await save('encrypt', encrypted, 'encryptWithSaveAs');
  const initial = JSON.parse(
    (
      await exec(
        'qpdf',
        [`--password=${owner}`, '--json', '--json-key=encrypt', encrypted],
        { windowsHide: true },
      )
    ).stdout,
  ).encrypt;
  assert.equal(initial.parameters.R, 6);
  assert.equal(initial.capabilities.printhigh, false);
  assert.equal(initial.capabilities.extract, false);
  const task = getDocument({
    data: Uint8Array.from(await readFile(encrypted)),
    password: user,
    verbosity: 0,
  });
  try {
    const pdf = await task.promise;
    assert.equal(pdf.numPages, 2);
    const field = (await (await pdf.getPage(1)).getAnnotations()).find(
      (entry) => entry.fieldName === 'patient.reference',
    );
    assert.equal(field?.fieldValue, 'Sample 45');
  } finally {
    await task.destroy();
  }
  report.checks.push(
    'offline native open/Save As, AES-256 permissions, PDF.js CJK password and existing field value',
  );

  await open(encrypted);
  await security('current').fill('Windows-incorrect-synthetic');
  await security('authenticate').click();
  await expect(page.getByRole('alert')).toContainText('Try again');
  await auth(owner);
  await security('metadata').click();
  await security('metadata-title').fill('Windows 日本語 한국어');
  await security('metadata-author').fill('Synthetic metadata author');
  await security('current').fill(owner);
  await save('save-metadata', edited, 'encryptedMetadataWithSaveAs');
  await open(edited);
  await security('current').fill(owner);
  await security('authenticate').click();
  await expect(security('metadata-title')).toHaveValue('Windows 日本語 한국어');
  await security('current').fill(owner);
  await security('clear-all').click();
  await save('confirm-apply', removed, 'clearMetadataWithSaveAs');
  await open(removed);
  await security('current').fill(owner);
  await security('authenticate').click();
  await expect(security('metadata-title')).toHaveValue('');
  await security('passwords').click();
  await fill(newUser, newOwner);
  await security('current').fill(owner);
  await save('encrypt', rotated, 'rotatePasswordsWithSaveAs');
  await exec('qpdf', [`--password=${newUser}`, '--check', rotated], {
    windowsHide: true,
  });
  await assert.rejects(
    exec('qpdf', [`--password=${user}`, '--check', rotated], {
      windowsHide: true,
    }),
  );
  await open(rotated);
  await auth(newOwner);
  await security('current').fill(newOwner);
  await security('decrypt').click();
  await save('confirm-apply', decrypted, 'decryptWithSaveAs');
  await exec('qpdf', ['--check', decrypted], { windowsHide: true });
  assert.match(
    (
      await exec('qpdf', ['--show-encryption', decrypted], {
        windowsHide: true,
      })
    ).stdout,
    /not encrypted/,
  );
  assert.equal(
    (await exec('pdftotext', [decrypted, '-'], { windowsHide: true })).stdout,
    (await exec('pdftotext', [plain, '-'], { windowsHide: true })).stdout,
  );
  await workspace('viewer');
  await picker(
    page.getByRole('button', { name: 'Choose a PDF', exact: true }),
    decrypted,
  );
  await expect(
    page.locator('.pdf-page [data-render-state=ready]').first(),
  ).toBeVisible();
  await workspace('security');
  await open(join(root, 'tests/fixtures/source/signatures/certified.pdf'));
  await expect(
    page.getByRole('region', { name: 'PDF security' }),
  ).toContainText(/certif/i);
  await expect(security('encrypt')).toHaveCount(0);
  report.checks.push(
    'wrong password, owner reauthentication, encrypted CJK Info/XMP update, metadata removal, rotation, explicit decryption, Poppler text, reopen and signed-document protection',
  );
  report.inputBytes = original.length;
  report.outputBytes = (await readFile(encrypted)).length;
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.externalRequests, []);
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
