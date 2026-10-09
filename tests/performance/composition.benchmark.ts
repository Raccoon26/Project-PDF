import { expect, test } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { cpus, totalmem } from 'node:os';
import { execFileSync } from 'node:child_process';
import { PDFDocument } from 'pdf-lib';

test('real Merge/Split: multi-source, 100/500/1000 pages, per-page ZIP, memory and cleanup', async ({
  page,
  browser,
}) => {
  test.setTimeout(300000);
  const browserSession = await browser.newBrowserCDPSession(),
    session = await page.context().newCDPSession(page);
  let sampling = true,
    peakRss = 0;
  const sample = (async () => {
    while (sampling) {
      const info = await browserSession.send('SystemInfo.getProcessInfo');
      const rss = await Promise.all(
        info.processInfo.map(async (process) => {
          try {
            return (
              Number(
                /VmRSS:\s+(\d+)/.exec(
                  await readFile(`/proc/${process.id}/status`, 'utf8'),
                )?.[1] ?? 0,
              ) * 1024
            );
          } catch {
            return 0;
          }
        }),
      );
      peakRss = Math.max(
        peakRss,
        rss.reduce((a, b) => a + b, 0),
      );
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  })();
  const results: Record<string, unknown>[] = [];
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  try {
    for (const [files, sourcePages] of [
      [2, 50],
      [10, 50],
      [50, 20],
    ] as const) {
      await page.goto('/en/');
      await button('Merge').click();
      const input = await readFile(
        resolve(`tests/fixtures/generated/pages-${sourcePages}.pdf`),
      );
      const start = performance.now();
      await page.locator('input[type=file]').setInputFiles(
        Array.from({ length: files }, (_, i) => ({
          name: `source-${i + 1}.pdf`,
          mimeType: 'application/pdf',
          buffer: input,
        })),
      );
      await expect(page.locator('.composition-sources li')).toHaveCount(files);
      await expect(button('Merge and save')).toBeEnabled();
      const intakeReadyMs = performance.now() - start;
      await expect(
        page.locator('.composition-preview canvas[data-render-state=ready]'),
      ).toBeVisible();
      const previewReadyMs = performance.now() - start;
      const interactionMs = await page.evaluate(async () => {
        const start = performance.now();
        (
          document
            .querySelectorAll('.composition-sources li')[1]!
            .querySelector('button') as HTMLButtonElement
        ).click();
        await new Promise(requestAnimationFrame);
        return performance.now() - start;
      });
      await page.getByText('Arrange individual pages', { exact: true }).click();
      expect(
        await page.locator('.composition-page-row').count(),
      ).toBeLessThanOrEqual(12);
      const next = page.waitForEvent('download'),
        exportStart = performance.now();
      await button('Merge and save').click();
      const output = await next,
        bytes = new Uint8Array(await readFile((await output.path())!));
      const exportMs = performance.now() - exportStart;
      expect((await PDFDocument.load(bytes)).getPageCount()).toBe(
        files * sourcePages,
      );
      await expect(button('Merge and save')).toBeEnabled();
      await session.send('HeapProfiler.collectGarbage');
      const activeHeap = (await session.send('Runtime.getHeapUsage')).usedSize;
      await button('Clear workspace').click();
      await expect(page.locator('canvas')).toHaveCount(0);
      await expect.poll(() => page.workers().length).toBe(0);
      await session.send('HeapProfiler.collectGarbage');
      const closedHeap = (await session.send('Runtime.getHeapUsage')).usedSize;
      results.push({
        mode: 'merge',
        files,
        pages: files * sourcePages,
        intakeReadyMs,
        previewReadyMs,
        interactionMs,
        exportMs,
        outputBytes: bytes.length,
        activeMainHeapBytes: activeHeap,
        closedMainHeapBytes: closedHeap,
        workersAfterClear: page.workers().length,
      });
    }
    for (const pages of [100, 500, 1000]) {
      await page.goto('/en/');
      await button('Split').click();
      const start = performance.now();
      await page
        .locator('input[type=file]')
        .setInputFiles(resolve(`tests/fixtures/generated/pages-${pages}.pdf`));
      await expect(button('Save split files')).toBeEnabled();
      const intakeReadyMs = performance.now() - start;
      await expect(
        page.locator('.composition-preview canvas[data-render-state=ready]'),
      ).toBeVisible();
      const previewReadyMs = performance.now() - start;
      for (const method of ['every', 'ranges', 'page']) {
        await page
          .getByLabel('Split method', { exact: true })
          .selectOption(method);
        const expected =
          method === 'every'
            ? (Array(pages / 10).fill(10) as number[])
            : method === 'page'
              ? (Array(pages).fill(1) as number[])
              : [Math.floor(pages / 2), Math.ceil(pages / 2)];
        if (method === 'ranges')
          await page
            .getByLabel('Custom ranges', { exact: true })
            .fill(`1-${pages / 2}, ${pages / 2 + 1}-${pages}`);
        const next = page.waitForEvent('download'),
          exportStart = performance.now();
        await button('Save split files').click();
        const download = await next,
          path = (await download.path())!;
        const exportMs = performance.now() - exportStart;
        const parts = JSON.parse(
          execFileSync(
            'python3',
            [
              '-c',
              'import sys,zipfile,json,base64; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(json.dumps([base64.b64encode(z.read(n)).decode() for n in z.namelist()]))',
              path,
            ],
            { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
          ),
        ) as string[];
        expect(parts.length).toBe(expected.length);
        for (const [index, data] of parts.entries())
          expect(
            (
              await PDFDocument.load(Buffer.from(data, 'base64'))
            ).getPageCount(),
          ).toBe(expected[index]);
        await expect(button('Save split files')).toBeEnabled();
        expect(
          await page.locator('.composition-outputs li').count(),
        ).toBeLessThanOrEqual(20);
        await session.send('HeapProfiler.collectGarbage');
        results.push({
          mode: 'split',
          method,
          pages,
          outputs: parts.length,
          intakeReadyMs,
          previewReadyMs,
          exportMs,
          outputBytes: (await readFile(path)).length,
          activeMainHeapBytes: (await session.send('Runtime.getHeapUsage'))
            .usedSize,
        });
      }
      await button('Clear workspace').click();
      await expect(page.locator('canvas')).toHaveCount(0);
      await expect.poll(() => page.workers().length).toBe(0);
      await session.send('HeapProfiler.collectGarbage');
      results.push({
        mode: 'split-cleanup',
        pages,
        workers: page.workers().length,
        closedMainHeapBytes: (await session.send('Runtime.getHeapUsage'))
          .usedSize,
      });
    }
    await writeFile(
      'test-results/composition-benchmark.json',
      JSON.stringify(
        {
          date: new Date().toISOString(),
          browser: browser.version(),
          cpu: cpus()[0]?.model,
          cpuCount: cpus().length,
          hostMemoryBytes: totalmem(),
          results,
          peakBrowserProcessRssSumBytes: peakRss,
          limits:
            'Synthetic lightweight PDFs; one local Chromium run. Process RSS sum double-counts shared mappings and includes browser/GPU/Workers. Main JS heap excludes Worker/native memory. Download timing measures validated handoff, not disk persistence. This does not establish scanned/GB or Windows/macOS capacity.',
        },
        null,
        2,
      ) + '\n',
    );
  } finally {
    sampling = false;
    await sample;
    await browserSession.detach();
  }
});
