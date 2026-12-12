import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const run = promisify(execFile);
const root = process.env.PDFNEKO_PROJECT_ROOT;
const development = process.env.PDFNEKO_DEV_ROOT;
const picker =
  process.env.PDFNEKO_NATIVE_PICKER ??
  fileURLToPath(new URL('./windows_picker.ps1', import.meta.url));
const executable = process.env.PDFNEKO_NATIVE_EXE;
const profile = process.env.WEBVIEW2_USER_DATA_FOLDER;
assert.ok(
  process.platform === 'win32' &&
    root &&
    development &&
    picker &&
    executable &&
    profile,
);
for (const path of [development, executable, profile]) {
  assert.ok(isAbsolute(path));
  const pathFromRoot = relative(root, path);
  assert.ok(
    pathFromRoot && !pathFromRoot.startsWith('..') && !isAbsolute(pathFromRoot),
  );
}
const server = createServer();
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const { port } = server.address();
await new Promise((done, reject) =>
  server.close((error) => (error ? reject(error) : done())),
);
const endpoint = `http://127.0.0.1:${port}`;
const outputDir = join(
  development,
  'test-output',
  'dev09-native',
  String(Date.now()),
);
await mkdir(outputDir, { recursive: true });
const output = join(outputDir, 'annotations-native.pdf');
const report = { passed: false, externalRequests: [], errors: [], checks: [] };
const completion = [];
const child = spawn(executable, [], {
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
child.on('error', (error) => report.errors.push(error.message));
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
    assert.equal(
      child.exitCode,
      null,
      'Tauri process exited before WebView2 became ready',
    );
    await delay(150);
  }
  browser = await chromium.connectOverCDP(endpoint, { timeout: 15_000 });
  let page;
  for (let i = 0; i < 120 && !page; i++) {
    page = browser
      .contexts()
      .flatMap((context) => context.pages())
      .find(
        (candidate) => new URL(candidate.url()).hostname === 'tauri.localhost',
      );
    if (!page) await delay(150);
  }
  assert.ok(page, 'Production assets are served by the local Tauri WebView');
  page.on('pageerror', (error) => report.errors.push(error.message));
  page.on('request', (request) => {
    const { protocol, hostname, origin } = new URL(request.url());
    if (
      ['http:', 'https:'].includes(protocol) &&
      !['tauri.localhost', 'ipc.localhost', 'localhost', '127.0.0.1'].includes(
        hostname,
      )
    )
      report.externalRequests.push(origin);
  });
  await page.locator('.locale-picker select').selectOption('en');
  const button = (name) => page.getByRole('button', { name, exact: true });
  async function selectFile(label, path) {
    await button(label).click();
    const result = await run(
      'pwsh.exe',
      [
        '-NoProfile',
        '-File',
        picker,
        '-AppPid',
        String(child.pid),
        '-FilePath',
        path,
      ],
      { timeout: 24_000, windowsHide: true },
    );
    assert.match(result.stdout, /Windows file dialog selected/);
  }
  await selectFile(
    'Choose a PDF',
    resolve(root, 'tests/fixtures/generated/pages-1.pdf'),
  );
  await expect(button('Save a copy')).toBeEnabled({ timeout: 20_000 });
  completion.push('Windows native picker opened local PDF');
  await selectFile(
    'Add image',
    resolve(root, 'tests/fixtures/source/images/alpha.png'),
  );
  await expect(
    page.locator('.pdf-page[data-page="1"] [data-kind=image]'),
  ).toHaveCount(1);
  completion.push('BETA-02 image picker placed one image');
  await button('Annotations').click();
  const panel = page.getByRole('region', { name: 'Annotations' });
  const paper = page.locator('.pdf-page[data-page="1"]');
  await expect(paper.locator('.text-clip')).toHaveAttribute(
    'data-text-state',
    'ready',
  );
  for (const label of ['Highlight', 'Underline', 'Strikeout']) {
    await paper
      .locator('.textLayer span')
      .first()
      .evaluate((span) => {
        const range = globalThis.document.createRange();
        range.selectNodeContents(span);
        globalThis.getSelection()?.removeAllRanges();
        globalThis.getSelection()?.addRange(range);
      });
    await panel.getByRole('button', { name: label, exact: true }).click();
  }
  await button('Freehand ink').click();
  const surface = paper.locator('.annotation-surface');
  const rect = await surface.boundingBox();
  assert.ok(rect);
  await page.mouse.move(rect.x + 95, rect.y + 140);
  await page.mouse.down();
  await page.mouse.move(rect.x + 150, rect.y + 155, { steps: 6 });
  await page.mouse.up();
  await button('Add note').click();
  await surface.click({ position: { x: 120, y: 195 } });
  const note = 'Windows offline\n日本語\n한국어';
  const editor = panel.getByRole('textbox', { name: 'Note text' });
  await editor.fill(note);
  await button('Apply annotation changes').click();
  await button('Undo').click();
  await expect(editor).toHaveValue('');
  await button('Redo').click();
  await expect(editor).toHaveValue(note);
  await selectFile('Save a copy', output);
  await expect(button('Save a copy')).toBeEnabled({ timeout: 20_000 });
  await run('qpdf', ['--check', output], { windowsHide: true });
  await run(
    'pdftoppm',
    [
      '-f',
      '1',
      '-l',
      '1',
      '-r',
      '96',
      '-png',
      '-singlefile',
      output,
      join(outputDir, 'annotations-native-render'),
    ],
    { windowsHide: true },
  );
  const parser = getDocument({
    data: new Uint8Array(await readFile(output)),
    verbosity: 0,
  });
  try {
    const doc = await parser.promise;
    const annotations = await (await doc.getPage(1)).getAnnotations();
    assert.deepEqual(
      annotations.map((item) => item.subtype),
      ['Highlight', 'Underline', 'StrikeOut', 'Ink', 'Text'],
    );
    assert.ok(annotations.every((item) => item.hasAppearance));
    assert.equal(annotations.at(-1).contentsObj.str, note);
  } finally {
    await parser.destroy();
  }
  completion.push(
    'Five standard appearances, Unicode note and native Save As verified by PDF.js, qpdf and Poppler',
  );
  await selectFile('Choose a PDF', output);
  await expect(page.locator('.document-name')).toContainText(
    'annotations-native.pdf',
  );
  await expect(button('Save a copy')).toBeEnabled();
  await button('Annotations').click();
  const listing = panel.getByRole('list', { name: 'Annotation list' });
  await expect(listing.getByRole('listitem')).toHaveCount(5);
  await listing.getByRole('button', { name: /Page 1 · Note/ }).click();
  await expect(editor).toHaveValue(note);
  await page.locator('.locale-picker select').selectOption('ko');
  await expect(button('주석')).toBeVisible();
  await page.locator('.locale-picker select').selectOption('ja');
  await expect(button('注釈')).toBeVisible();
  await page.locator('.locale-picker select').selectOption('en');
  await button('Close document').click();
  await expect(page.locator('.pdf-page')).toHaveCount(0);
  completion.push('Native reopen, JA/EN/KO tool labels and canvas release');
  assert.deepEqual(report.externalRequests, []);
  assert.deepEqual(report.errors, []);
  report.passed = true;
} catch (error) {
  report.failure = String(error);
  throw error;
} finally {
  report.checks = completion;
  await browser?.close();
  if (child.exitCode === null) child.kill();
  await writeFile(
    join(outputDir, 'native-results.json'),
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify({ outputDir, ...report }, null, 2));
}
