import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const dev = process.env.PDFNEKO_DEV_ROOT;
assert.ok(dev && process.argv[2]);
const source = resolve(process.argv[2]);
const query = process.argv[3] ?? 'Invoice 2048';
const fold = (text) => text.replace(/\s/gu, '');
const extracted = execFileSync('pdftotext', ['-enc', 'UTF-8', source, '-'], {
  encoding: 'utf8',
  windowsHide: true,
});
const expected = fold(extracted);
const raw = fold(
  execFileSync('pdftotext', ['-enc', 'UTF-8', '-raw', source, '-'], {
    encoding: 'utf8',
    windowsHide: true,
  }),
);
const reversed = fold(extracted.trim().split(/\r?\n/u).reverse().join(''));
const destination = join(
  dev,
  'test-output',
  'external-searchable-viewers',
  String(Date.now()),
);
await mkdir(destination, { recursive: true });
const powershell = (code, vars = {}) =>
  execFileSync(
    'pwsh.exe',
    ['-NoProfile', '-NonInteractive', '-Command', code],
    { encoding: 'utf8', windowsHide: true, env: { ...process.env, ...vars } },
  );
const results = [];
for (const [name, executablePath] of [
  ['chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'],
  ['edge', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'],
]) {
  const profile = join(
    dev,
    'temp',
    'runs',
    process.env.PDFNEKO_DEV_SESSION,
    'external-' + name,
  );
  await mkdir(profile, { recursive: true });
  const context = await chromium.launchPersistentContext(profile, {
    executablePath,
    headless: false,
    viewport: { width: 1366, height: 768 },
    ignoreDefaultArgs: ['--disable-extensions'],
    args: [
      '--no-first-run',
      '--disable-background-networking',
      '--disable-component-update',
      '--proxy-server=http://127.0.0.1:9',
    ],
  });
  try {
    const page = context.pages()[0];
    await page.goto(pathToFileURL(source).href + '#zoom=page-fit', {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });
    // The built-in PDF viewer is an extension/plugin, with no common ready DOM hook.
    await page.waitForTimeout(1800);
    await page.mouse.click(650, 350);
    powershell("Set-Clipboard -Value 'PDFNeko synthetic selection sentinel'");
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Control+c');
    await page.waitForTimeout(250);
    const copied = powershell(
      '[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false); [Console]::Write((Get-Clipboard -Raw))',
    );
    assert.ok(fold(copied).includes(fold(query)));
    await page.screenshot({ path: join(destination, name + '-selection.png') });
    await page.mouse.click(650, 440);
    const ui = powershell(
      String.raw`$process=Get-CimInstance Win32_Process | Where-Object {$_.CommandLine -and $_.CommandLine.Contains($env:PDFNEKO_EXTERNAL_PROFILE,[StringComparison]::OrdinalIgnoreCase) -and $_.CommandLine -notmatch ' --type='} | Select-Object -First 1
if(!$process){throw 'Isolated browser process unavailable'}
$shell=New-Object -ComObject WScript.Shell
if(!$shell.AppActivate([int]$process.ProcessId)){throw 'Unable to activate the isolated viewer'}
Start-Sleep -Milliseconds 300
$shell.SendKeys('^f');Start-Sleep -Milliseconds 550;Set-Clipboard -Value $env:PDFNEKO_EXTERNAL_QUERY;Start-Sleep -Milliseconds 250;$shell.SendKeys('^a');Start-Sleep -Milliseconds 150;$shell.SendKeys('^v');Start-Sleep -Milliseconds 750
Add-Type -AssemblyName UIAutomationClient
$window=Get-Process -Id $process.ProcessId
$root=[Windows.Automation.AutomationElement]::FromHandle($window.MainWindowHandle)
$items=$root.FindAll([Windows.Automation.TreeScope]::Descendants,[Windows.Automation.Condition]::TrueCondition)
foreach($item in $items){if($item.Current.Name -eq $env:PDFNEKO_EXTERNAL_QUERY -or $item.Current.Name -match '^1\s*(of|/)\s*1$|^1\s*개'){ $item.Current.Name }; if($item.Current.ControlType -eq [Windows.Automation.ControlType]::Edit){ $value=$null; if($item.TryGetCurrentPattern([Windows.Automation.ValuePattern]::Pattern,[ref]$value) -and $value.Current.Value -eq $env:PDFNEKO_EXTERNAL_QUERY){'Search query confirmed'} }}`,
      { PDFNEKO_EXTERNAL_PROFILE: profile, PDFNEKO_EXTERNAL_QUERY: query },
    );
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(destination, name + '-find.png') });
    results.push({
      viewer: name,
      copied: true,
      fullOrderMatchesPoppler: fold(copied) === expected,
      fullOrderMatchesPopplerRaw: fold(copied) === raw,
      characterMultisetMatchesPoppler:
        [...fold(copied)].sort().join('') === [...expected].sort().join(''),
      reversedLineOrderMatchesPoppler: fold(copied) === reversed,
      searchAction: true,
      uiEvidence: ui.trim(),
    });
  } finally {
    await context.close();
  }
}
await writeFile(
  join(destination, 'report.json'),
  JSON.stringify(results, null, 2),
);
console.log(JSON.stringify({ results, destination }, null, 2));
