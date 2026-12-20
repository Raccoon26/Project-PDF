import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFile,
  mkdir,
  readFile,
  realpath,
  stat,
  writeFile,
} from 'node:fs/promises';
import { isAbsolute, join, relative } from 'node:path';
import { promisify } from 'node:util';
import { expect } from '@playwright/test';
import { betaApp } from './windows_beta_app.mjs';

const exec = promisify(execFile);
const root = await realpath(process.env.PDFNEKO_PROJECT_ROOT);
const development = await realpath(process.env.PDFNEKO_DEV_ROOT);
const [oldPackage, newPackage] = await Promise.all(
  process.argv.slice(2).map((path) => realpath(path)),
);
for (const path of [development, oldPackage, newPackage]) {
  const part = relative(root, path);
  assert.ok(part && !part.startsWith('..') && !isAbsolute(part));
}
const evidence = join(
  development,
  'test-output',
  'windows-beta-upgrade',
  String(Date.now()),
);
const path = join(evidence, 'installed');
const executable = join(path, 'PDFNeko.exe');
const profile = join(evidence, 'webview2');
const synthetic = join(evidence, 'retained-user-pdf.pdf');
const ps = (argv) =>
  exec('pwsh.exe', ['-NoProfile', '-NonInteractive', ...argv], {
    timeout: 95000,
    windowsHide: true,
  });
const digest = async (file) =>
  createHash('sha256')
    .update(await readFile(file))
    .digest('hex');
const report = { checks: [], evidence };
await mkdir(evidence, { recursive: true });
await copyFile(
  join(root, 'tests', 'fixtures', 'generated', 'pages-12.pdf'),
  synthetic,
);
const original = await digest(synthetic);

const oldManifest = JSON.parse(
  await readFile(join(oldPackage, 'windows-beta.json'), 'utf8'),
);
const manifest = JSON.parse(
  await readFile(join(newPackage, 'windows-beta.json'), 'utf8'),
);
const predecessors = {
  '0.1.0-beta.3': {
    version: '0.1.0-beta.2',
    sha256: '3de12fffc6220c4ccbc3ddaa9aedcc5451b92f4edf84c9dee15dfb2ce3015a42',
  },
  '0.1.0-beta.4': {
    version: '0.1.0-beta.3',
    sha256: '6c6d86c19be1af110b1b20b081938985711849adf90a868e46b9a12ffb622a5a',
  },
};
const predecessor = predecessors[manifest.version];
assert.ok(predecessor, 'Unknown upgrade candidate');
assert.equal(oldManifest.version, predecessor.version);
assert.equal(oldManifest.sha256, predecessor.sha256);
assert.equal(manifest.file, `PDFNeko_${manifest.version}_x64-setup.exe`);
const installer = join(newPackage, manifest.file);
assert.equal(await digest(installer), manifest.sha256);
assert.equal((await stat(installer)).size, manifest.bytes);

const registration =
  'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\PDFNeko';
const getRegistration = async () => {
  const { stdout } = await ps([
    '-Command',
    "if (Test-Path -LiteralPath '" +
      registration +
      "') { Get-ItemProperty -LiteralPath '" +
      registration +
      "' | Select-Object InstallLocation,DisplayVersion | ConvertTo-Json -Compress }",
  ]);
  return stdout.trim() ? JSON.parse(stdout.trim()) : null;
};
assert.equal(
  await getRegistration(),
  null,
  'The host already has a PDFNeko installation',
);
try {
  await ps([
    '-File',
    join(root, 'tests', 'native', 'windows_beta_install.ps1'),
    '-PackageDirectory',
    oldPackage,
    '-ScratchDirectory',
    evidence,
    '-KeepInstalled',
    '-DocumentToPreserve',
    synthetic,
  ]);
  assert.equal((await getRegistration()).DisplayVersion, oldManifest.version);
  await betaApp({ executable, profile }, async ({ page }) => {
    await page.locator('.locale-picker select').selectOption('ja');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  });

  await exec(installer, ['/S', '/NS', '/D=' + path], {
    windowsHide: true,
    timeout: 95000,
  });
  const upgraded = await getRegistration();
  assert.equal(upgraded.DisplayVersion, manifest.version);
  assert.equal(upgraded.InstallLocation.replaceAll('"', ''), path);
  report.checks.push(
    `exact published ${oldManifest.version} upgraded to ${manifest.version} in the same per-user install directory`,
  );
  assert.equal(await digest(synthetic), original);
  await betaApp(
    { executable, profile },
    async ({ page, control, dialog, button }) => {
      await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
      if (manifest.version === '0.1.0-beta.4') {
        await expect(control('workspace.app-version')).toHaveText(
          `· バージョン ${manifest.version}`,
        );
      }
      await control('workspace.language').selectOption('ko');
      await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
      if (manifest.version === '0.1.0-beta.4') {
        await expect(control('workspace.app-version')).toHaveText(
          `· 버전 ${manifest.version}`,
        );
      }
      await control('workspace.language').selectOption('en');
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      if (manifest.version === '0.1.0-beta.4') {
        await expect(control('workspace.app-version')).toHaveText(
          `· Version ${manifest.version}`,
        );
      }
      await dialog(control('document.open'), synthetic);
      await expect(page.locator('.document-name')).toContainText(
        'retained-user-pdf.pdf',
      );
      await expect(
        page
          .locator('.pdf-page .canvas-surface[data-render-state="ready"]')
          .first(),
      ).toBeVisible();
      await button('Close document').click();
      await expect(page.locator('canvas')).toHaveCount(0);
    },
  );
  await betaApp({ executable, profile }, async ({ page }) => {
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
  report.checks.push(
    'Japanese preference retained across upgrade, Japanese/Korean/English exercised, offline open, close and relaunch',
  );
  report.installerSha256 = manifest.sha256;
  report.passed = true;
} finally {
  const current = await getRegistration();
  if (current?.InstallLocation.replaceAll('"', '') === path) {
    await exec(join(path, 'uninstall.exe'), ['/S'], {
      windowsHide: true,
      timeout: 45000,
    });
    assert.equal(await getRegistration(), null);
  }
  assert.equal(await digest(synthetic), original);
  report.checks.push('synthetic user PDF survived upgrade and uninstall');
  await writeFile(
    join(evidence, 'results.json'),
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log(JSON.stringify(report));
}
