import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { promisify } from 'node:util';
import { expect } from '@playwright/test';
import { betaApp } from './windows_beta_app.mjs';

const dev = process.env.PDFNEKO_DEV_ROOT;
const executable = process.env.PDFNEKO_NATIVE_EXE;
assert.ok(dev && executable);
const evidence = join(
  dev,
  'test-output',
  'beta04-ocr-soak',
  String(Date.now()),
);
await mkdir(evidence, { recursive: true });
const run = promisify(execFile);
const hash = async (path) =>
  createHash('sha256')
    .update(await readFile(path))
    .digest('hex');
const cases = [
  ['columns', 'eng', 'dev24-layout/columns.pdf', 1, 'Alpha evidence'],
  ['table', 'eng', 'dev24-layout/table.pdf', 1, 'SECRET'],
  ['mixed', 'jpn+eng', 'dev24-layout/mixed.pdf', 1, 'Archive notice'],
  ['range', 'eng', 'dev20-ocr/pages-10.pdf', 10, 'Invoice 2048'],
  ['shadow', 'jpn', 'dev22-ocr/shadow-100.pdf', 100, '書'],
];
const samples = [];
const cycles = [];
const checkpoint = async (extra = {}) =>
  writeFile(
    join(evidence, 'report.json'),
    JSON.stringify({ evidence, cycles, samples, ...extra }, null, 2),
  );
const report = await betaApp(
  { executable, profile: join(evidence, 'webview2') },
  async ({ page, control, dialog, app }) => {
    await control('workspace.language').selectOption('en');
    await page.evaluate(() => {
      const urls = new Set();
      const create = URL.createObjectURL.bind(URL);
      const revoke = URL.revokeObjectURL.bind(URL);
      URL.createObjectURL = (blob) => {
        const url = create(blob);
        urls.add(url);
        return url;
      };
      URL.revokeObjectURL = (url) => {
        urls.delete(url);
        revoke(url);
      };
      globalThis.beta04BlobCount = () => urls.size;
    });
    const renderer = await page.context().newCDPSession(page);
    assert.ok(Number.isSafeInteger(app.pid));
    const started = performance.now();
    const resources = async () => ({
      workers: page.workers().length,
      ...(await page.evaluate(() => ({
        canvas: globalThis.document.querySelectorAll('canvas').length,
        blobs: globalThis.beta04BlobCount(),
      }))),
    });
    const snapshot = async (cycle, phase) => {
      const [{ stdout }, rendererHeap, dom] = await Promise.all([
        run(
          'pwsh.exe',
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            String.raw`$rootPid=${app.pid}
$all=@(Get-CimInstance Win32_Process)
$family=@($rootPid)
for($depth=0;$depth -lt 5;$depth++) {$family+=@($all | Where-Object {$_.ParentProcessId -in $family -and $_.ProcessId -notin $family} | ForEach-Object ProcessId)}
$rows=foreach($id in ($family|Select-Object -Unique)) {$p=Get-Process -Id $id -ErrorAction SilentlyContinue; if($p){[ordered]@{id=$id;working=$p.WorkingSet64;private=$p.PrivateMemorySize64;cpu=$p.CPU;handles=$p.Handles}}}
ConvertTo-Json -InputObject @($rows) -Compress`,
          ],
          { windowsHide: true, timeout: 15000 },
        ),
        renderer.send('Runtime.getHeapUsage'),
        resources(),
      ]);
      samples.push({
        cycle,
        phase,
        elapsedMs: performance.now() - started,
        ...dom,
        rendererHeap,
        processes: JSON.parse(stdout),
      });
    };
    await snapshot(0, 'idle');
    while (performance.now() - started < 30 * 60 * 1000) {
      const cycle = cycles.length + 1;
      const [variant, model, relative, pages, query] =
        cases[(cycle - 1) % cases.length];
      const source = join(dev, 'benchmarks', relative);
      const digest = await hash(source);
      await dialog(control('document.open'), source);
      await expect(page.locator('.document-name')).toHaveText(basename(source));
      await expect(
        page.locator(
          '.pdf-page[data-page="1"] .canvas-surface[data-render-state="ready"]',
        ),
      ).toBeVisible();
      await control('ocr.open').click();
      await control('ocr.language').selectOption(model);
      if (pages === 1) {
        await control('ocr.layout.advanced').click();
        await control('ocr.layout.enable').check();
      } else {
        await control('ocr.scope').selectOption('range');
        await control('ocr.range-end').fill(String(pages));
      }
      const begin = performance.now();
      await control('ocr.start').click();
      await snapshot(cycle, 'recognizing');
      const done = page.locator('[data-ocr-stage="finished"]');
      while (!(await done.isVisible())) {
        assert.ok(
          performance.now() - begin < 240000,
          `OCR timeout: ${variant}`,
        );
        await page.waitForTimeout(2000);
        await snapshot(cycle, 'recognizing');
      }
      const ocrMs = performance.now() - begin;
      await expect(control('ocr.preview')).not.toHaveValue('');
      const output = join(evidence, `${cycle}-${variant}.pdf`);
      const save = performance.now();
      await dialog(control('ocr.save-searchable'), output);
      await expect
        .poll(
          () =>
            stat(output).then(
              (value) => value.size,
              () => 0,
            ),
          { timeout: 30000 },
        )
        .toBeGreaterThan(0);
      await expect(control('ocr.save-searchable')).toBeEnabled({
        timeout: 30000,
      });
      const saveMs = performance.now() - save;
      execFileSync('qpdf', ['--check', output], { windowsHide: true });
      const extracted = execFileSync(
        'pdftotext',
        ['-enc', 'UTF-8', output, '-'],
        { encoding: 'utf8', windowsHide: true },
      );
      assert.ok(
        extracted.replace(/\s/gu, '').includes(query.replace(/\s/gu, '')),
        variant,
      );
      assert.equal(await hash(source), digest);
      if (cycle % 2 === 0) {
        await dialog(control('document.open'), output);
        await expect(page.locator('.document-name')).toHaveText(
          basename(output),
        );
        await expect(
          page.locator('.pdf-page[data-page="1"] [data-text-state="ready"]'),
        ).toBeVisible();
      }
      await control('document.close').click();
      await expect
        .poll(resources, { timeout: 15000 })
        .toEqual({ workers: 0, canvas: 0, blobs: 0 });
      await snapshot(cycle, 'closed');
      cycles.push({
        cycle,
        variant,
        pages,
        ocrMs,
        saveMs,
        outputBytes: (await stat(output)).size,
        elapsedMs: performance.now() - started,
      });
      await checkpoint();
      console.log(JSON.stringify(cycles.at(-1)));
    }
    await renderer.detach();
    return {
      durationMs: performance.now() - started,
      cycles: cycles.length,
      wasmMeasurement:
        'CDP backing storage includes WASM and other ArrayBuffers; per-worker WASM linear memory is not separately exposed.',
    };
  },
);
await checkpoint(report);
console.log(JSON.stringify({ evidence, ...report }));
