import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, realpath } from 'node:fs/promises';
import { createServer } from 'node:net';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { promisify } from 'node:util';
import { chromium, expect } from '@playwright/test';

const exec = promisify(execFile);

export async function betaApp({ executable, profile }, inspect) {
  assert.equal(process.platform, 'win32');
  const root = await realpath(process.env.PDFNEKO_PROJECT_ROOT);
  const profilePath = relative(root, resolve(profile));
  assert.ok(
    profilePath && !profilePath.startsWith('..') && !isAbsolute(profilePath),
  );
  await mkdir(profile, { recursive: true });
  for (const path of [executable, profile]) {
    const part = relative(root, await realpath(path));
    assert.ok(part && !part.startsWith('..') && !isAbsolute(part));
  }
  const socket = createServer();
  await new Promise((done) => socket.listen(0, '127.0.0.1', done));
  const { port } = socket.address();
  await new Promise((done) => socket.close(done));
  const endpoint = `http://127.0.0.1:${port}`;
  const app = spawn(executable, [], {
    cwd: root,
    stdio: 'ignore',
    env: {
      ...process.env,
      WEBVIEW2_USER_DATA_FOLDER: profile,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
        `--remote-debugging-port=${port} --remote-debugging-address=127.0.0.1 ` +
        '--proxy-server=http://127.0.0.1:9 --proxy-bypass-list=<-loopback>;localhost;127.0.0.1;tauri.localhost;ipc.localhost ' +
        '--disable-background-networking --disable-component-update',
    },
  });
  const exited = once(app, 'exit');
  void exited.catch(() => {});
  const external = new Set();
  const errors = [];
  let browser;
  try {
    for (let attempt = 0; attempt < 120; attempt++) {
      if (
        await globalThis.fetch(`${endpoint}/json/list`).then(
          (r) => r.ok,
          () => false,
        )
      )
        break;
      assert.equal(app.exitCode, null);
      await pause(125);
    }
    browser = await chromium.connectOverCDP(endpoint, { timeout: 15000 });
    let page;
    for (let attempt = 0; !page && attempt < 120; attempt++) {
      page = browser
        .contexts()
        .flatMap((c) => c.pages())
        .find((tab) => new URL(tab.url()).hostname === 'tauri.localhost');
      if (!page) await pause(125);
    }
    assert.ok(page);
    page.setDefaultTimeout(15000);
    page.context().on('request', (request) => {
      const url = new URL(request.url());
      if (
        /^(?:https?|wss?):$/u.test(url.protocol) &&
        ![
          'tauri.localhost',
          'ipc.localhost',
          'localhost',
          '127.0.0.1',
        ].includes(url.hostname)
      )
        external.add(url.origin);
    });
    page.on('pageerror', (error) => errors.push(error.name));
    const control = (id) => page.locator(`[data-control="${id}"]`);
    const button = (name) =>
      page
        .getByRole('button', { name, exact: true })
        .and(page.locator('button'));
    const dialog = async (trigger, path) => {
      await trigger.click();
      const selection = path === undefined ? ['-Cancel'] : ['-FilePath', path];
      const { stdout } = await exec(
        'pwsh.exe',
        [
          '-NoProfile',
          '-File',
          join(root, 'tests', 'native', 'windows_picker.ps1'),
          '-AppPid',
          String(app.pid),
          ...selection,
        ],
        { timeout: 24000, windowsHide: true },
      );
      assert.match(stdout, /Windows file dialog (?:selected|cancelled)/u);
    };
    const workspace = async (id) => {
      const item = control(`workspace.${id}`);
      if (await item.isVisible()) await item.click();
      else await control('workspace.switch').selectOption(id);
    };
    await expect(page.locator('.locale-picker select')).toBeEnabled();
    const outcome = await inspect({
      page,
      button,
      control,
      dialog,
      workspace,
      app,
    });
    assert.deepEqual([...external], []);
    assert.deepEqual(errors, []);
    if (app.exitCode === null && app.signalCode === null) {
      assert.ok(Number.isSafeInteger(app.pid));
      await exec(
        'pwsh.exe',
        [
          '-NoProfile',
          '-Command',
          `$process=Get-Process -Id ${app.pid}; if (!$process.CloseMainWindow()) { exit 1 }`,
        ],
        { windowsHide: true, timeout: 8000 },
      );
      await expect.poll(() => app.exitCode, { timeout: 10000 }).toBe(0);
    }
    await browser.close().catch(() => {});
    await expect
      .poll(
        async () => {
          const { stdout } = await exec(
            'pwsh.exe',
            [
              '-NoProfile',
              '-NonInteractive',
              '-Command',
              `@(Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:PDFNEKO_QA_PROFILE, [StringComparison]::OrdinalIgnoreCase) }).Count`,
            ],
            {
              windowsHide: true,
              timeout: 8000,
              env: { ...process.env, PDFNEKO_QA_PROFILE: profile },
            },
          );
          return Number(stdout.trim());
        },
        { timeout: 12000 },
      )
      .toBe(0);
    return {
      outcome,
      externalRequests: [],
      errors,
      profileProcessesAfterExit: 0,
    };
  } finally {
    if (app.exitCode === null && app.signalCode === null) app.kill();
    await exited.catch(() => {});
    await browser?.close().catch(() => {});
  }
}
