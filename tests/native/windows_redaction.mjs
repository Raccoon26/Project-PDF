import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { basename, isAbsolute, join, relative } from 'node:path';
import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { chromium, expect } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  privateTitle,
  redactionFixture,
  redactionTerm,
} from '../fixtures/redaction-fixture.ts';

const exec = promisify(execFile);
const {
  PDFNEKO_PROJECT_ROOT: root,
  PDFNEKO_DEV_ROOT: dev,
  PDFNEKO_NATIVE_EXE: exe,
  WEBVIEW2_USER_DATA_FOLDER: profile,
} = process.env;
assert.ok(process.platform === 'win32' && root && dev && exe && profile);
for (const path of [dev, exe, profile]) {
  const part = relative(root, path);
  assert.ok(
    isAbsolute(path) && part && !part.startsWith('..') && !isAbsolute(part),
  );
}
const traces = join(
  dev,
  'test-output',
  'windows-redaction',
  String(Date.now()),
);
await mkdir(traces, { recursive: true });
const input = join(traces, 'synthetic-墨消し-가림.pdf');
const output = join(traces, 'verified-output.pdf');
const source = await redactionFixture();
await writeFile(input, source);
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
  durationMs: 0,
};
child.on('error', (error) => report.errors.push(error.name));
const started = performance.now();
let browser;
try {
  for (let count = 0; count < 120; count++) {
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
  for (let count = 0; !page && count < 100; count++) {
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
  const control = (id) => page.locator(`[data-control="${id}"]`);
  const redact = (id) => control('redaction.' + id);
  async function picker(trigger, path) {
    await trigger.click();
    const { stdout } = await exec(
      'pwsh.exe',
      [
        '-NoProfile',
        '-File',
        join(root, 'tests/native/windows_picker.ps1'),
        '-AppPid',
        String(child.pid),
        '-FilePath',
        path,
      ],
      { timeout: 24_000, windowsHide: true },
    );
    assert.match(stdout, /Windows file dialog selected/u);
  }
  await page.locator('.locale-picker select').selectOption('en');
  await control('workspace.redact').click();
  await picker(redact('open'), input);
  await expect(page.locator('.redaction-name')).toHaveText(basename(input));
  await expect(redact('surface')).toHaveAttribute('data-render-state', 'ready');
  await page.getByText('Find redaction targets', { exact: true }).click();
  await redact('search-query').fill(redactionTerm);
  await redact('search-run').click();
  await redact('search-add-all').click();
  await redact('verify-terms').check();
  await page.getByText('Hidden information', { exact: true }).click();
  await redact('sanitize-metadata').check();
  await redact('apply').click();
  await redact('confirm').click();
  await expect(redact('save')).toBeEnabled({ timeout: 40_000 });
  await picker(redact('save'), output);
  await expect(
    page.getByText('Saved a redacted copy.', { exact: true }),
  ).toBeVisible();
  report.checks.push(
    'offline native select, PDFium redaction, local PDF.js reparse, and native Save As',
  );
  const { stdout } = await exec('qpdf', ['--check', output]);
  assert.match(stdout, /No syntax/u);
  const { stdout: extracted } = await exec('pdftotext', [output, '-']);
  assert.ok(
    !extracted.includes(redactionTerm) &&
      extracted.includes('Untouched second page'),
  );
  const stored = await readFile(output);
  const loading = getDocument({
    data: Uint8Array.from(stored),
    isEvalSupported: false,
  });
  try {
    const pdf = await loading.promise;
    const { info } = await pdf.getMetadata();
    assert.ok(info.Title !== privateTitle);
    assert.equal(pdf.numPages, 2);
  } finally {
    await loading.destroy();
  }
  assert.deepEqual(await readFile(input), Buffer.from(source));
  await picker(redact('open'), output);
  await expect(page.locator('.redaction-name')).toHaveText(basename(output));
  await expect(redact('surface')).toHaveAttribute('data-render-state', 'ready');
  report.checks.push(
    'QPDF and Poppler, independent PDF.js metadata inspection, source unchanged, and saved copy reopened natively',
  );

  const cancellation = await PDFDocument.create();
  for (let index = 0; index < 250; index++) {
    cancellation.addPage([440, 400]).drawText('PRIVATE', { x: 40, y: 260 });
  }
  const cancellationPath = join(traces, 'synthetic-cancel.pdf');
  await writeFile(cancellationPath, await cancellation.save());
  await picker(redact('open'), cancellationPath);
  await expect(page.locator('.redaction-name')).toHaveText(
    basename(cancellationPath),
  );
  await expect(redact('surface')).toHaveAttribute('data-render-state', 'ready');
  if (!(await redact('search-query').isVisible()))
    await page.getByText('Find redaction targets', { exact: true }).click();
  await redact('search-query').fill('PRIVATE');
  await redact('search-run').click();
  await redact('search-add-all').click();
  await expect(redact('mark-select').locator('option')).toHaveCount(250);
  await redact('apply').click();
  await redact('confirm').click();
  await redact('cancel-job').click();
  await expect(page.getByRole('alert')).toHaveText('Redaction cancelled.');
  await expect(redact('save')).toHaveCount(0);
  await expect(redact('apply')).toBeEnabled();
  await expect(redact('mark-select').locator('option')).toHaveCount(250);
  report.checks.push(
    'active Windows redaction cancelled without a save candidate or lost marks',
  );

  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.externalRequests, []);
  report.passed = true;
} finally {
  report.durationMs = Math.round(performance.now() - started);
  await browser?.close().catch(() => {});
  if (child.exitCode === null) child.kill();
  await writeFile(
    join(traces, 'results.json'),
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report));
}
