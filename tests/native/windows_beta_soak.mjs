import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { promisify } from 'node:util';
import { expect } from '@playwright/test';
import { betaApp } from './windows_beta_app.mjs';

const exec = promisify(execFile);
const root = process.env.PDFNEKO_PROJECT_ROOT;
const executable = process.env.PDFNEKO_NATIVE_EXE;
const traces = join(
  process.env.PDFNEKO_DEV_ROOT,
  'test-output',
  'dev19-native-lifecycle',
  String(Date.now()),
);
await mkdir(traces, { recursive: true });
const report = await betaApp(
  { executable, profile: join(traces, 'webview2') },
  async ({ page, dialog, control, app }) => {
    await control('workspace.language').selectOption('en');
    await page.evaluate(() => {
      const tracked = { workers: 0, peakWorkers: 0, urls: new Set() };
      globalThis.betaResources = tracked;
      const Original = globalThis.Worker;
      globalThis.Worker = class extends Original {
        live = true;
        constructor(...args) {
          super(...args);
          tracked.peakWorkers = Math.max(
            tracked.peakWorkers,
            ++tracked.workers,
          );
        }
        terminate() {
          if (this.live) {
            this.live = false;
            tracked.workers--;
          }
          super.terminate();
        }
      };
      const create = URL.createObjectURL.bind(URL);
      const revoke = URL.revokeObjectURL.bind(URL);
      URL.createObjectURL = (blob) => {
        const url = create(blob);
        tracked.urls.add(url);
        return url;
      };
      URL.revokeObjectURL = (url) => {
        tracked.urls.delete(url);
        revoke(url);
      };
    });
    const session = await page.context().newCDPSession(page);
    assert.ok(Number.isSafeInteger(app.pid));
    const memory = String.raw`
$rootPid = ${app.pid}
$all=@(Get-CimInstance Win32_Process)
$family=@($rootPid)
for($depth=0;$depth -lt 5;$depth++) {$family+=@($all | Where-Object {$_.ParentProcessId -in $family -and $_.ProcessId -notin $family} | ForEach-Object ProcessId)}
$result=foreach($owner in $family | Select-Object -Unique){
  $process=Get-Process -Id $owner -ErrorAction SilentlyContinue
  if(!$process){continue}
  $entry=$all | Where-Object ProcessId -eq $owner
  $type=if($owner -eq $rootPid){'native-app'} elseif($entry.CommandLine -match '--type=(\S+)'){$Matches[1]} else {'webview'}
  [ordered]@{type=$type;working=$process.WorkingSet64;private=$process.PrivateMemorySize64;handles=$process.Handles;cpu=$process.CPU}
}
ConvertTo-Json -InputObject @($result) -Compress
`;
    const getResources = () =>
      page.evaluate(() => ({
        workers: globalThis.betaResources.workers,
        peakWorkers: globalThis.betaResources.peakWorkers,
        blobs: globalThis.betaResources.urls.size,
        canvas: globalThis.document.querySelectorAll('canvas').length,
        canvasPixels: [
          ...globalThis.document.querySelectorAll('canvas'),
        ].reduce((sum, element) => sum + element.width * element.height, 0),
      }));
    const snapshot = async (cycle) => {
      const [{ stdout }, heap, resources] = await Promise.all([
        exec(
          'pwsh.exe',
          ['-NoProfile', '-NonInteractive', '-Command', memory],
          { windowsHide: true, timeout: 12000 },
        ),
        session.send('Runtime.getHeapUsage'),
        getResources(),
      ]);
      return {
        cycle,
        ...resources,
        rendererHeap: heap,
        processes: JSON.parse(stdout),
      };
    };
    const first = page
      .locator(
        '.pdf-page[data-page="1"] .canvas-surface[data-render-state="ready"]',
      )
      .first();
    const open = control('document.open');
    const close = control('document.close');
    const closed = () =>
      expect
        .poll(async () => {
          const { workers, blobs, canvas } = await getResources();
          return { workers, blobs, canvas };
        })
        .toEqual({ workers: 0, blobs: 0, canvas: 0 });
    const samples = [await snapshot(0)];
    const intervals = [];
    const start = performance.now();
    let cycle = 0,
      openClose = 0,
      replacements = 0;
    while (
      performance.now() - start < 30 * 60 * 1000 ||
      openClose < 100 ||
      replacements < 100
    ) {
      assert.ok(
        performance.now() - start < 45 * 60 * 1000,
        'Native soak exceeded the time budget',
      );
      cycle++;
      const phase = ((cycle - 1) % 201) + 1;
      const name = cycle % 2 ? 'pages-1.pdf' : 'mixed.pdf';
      const file = join(root, 'tests', 'fixtures', 'generated', name);
      const begin = performance.now();
      await dialog(open, file);
      await expect(page.locator('.document-name')).toHaveText(basename(file));
      await expect(first).toBeVisible();
      intervals.push({ cycle, openMs: performance.now() - begin, phase });
      if (phase <= 100) {
        await close.click();
        await closed();
        openClose++;
      } else if (phase > 101) replacements++;
      if (cycle % 20 === 0) {
        samples.push(await snapshot(cycle));
        console.log(
          JSON.stringify({
            cycle,
            openClose,
            replacements,
            elapsed: Math.round((performance.now() - start) / 1000),
          }),
        );
      }
    }
    if (await close.isVisible()) await close.click();
    await closed();
    samples.push(await snapshot(cycle + 1));
    await session.detach();
    return {
      durationMs: performance.now() - start,
      cycle,
      openClose,
      replacements,
      samples,
      intervals,
      limitations:
        'Renderer JS and embedder heap via CDP. Native app and WebView subprocess working set, CPU and private bytes via Windows. GPU-process memory is not dedicated VRAM. Wasm linear memory was not exposed separately.',
    };
  },
);
await writeFile(
  join(traces, 'results.json'),
  JSON.stringify({ traces, ...report }, null, 2) + '\n',
);
console.log(
  JSON.stringify({
    traces,
    cycles: report.outcome.cycle,
    openClose: report.outcome.openClose,
    replacements: report.outcome.replacements,
    final: report.outcome.samples.at(-1),
  }),
);
