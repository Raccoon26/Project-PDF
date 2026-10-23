import { expect, test } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { cpus, totalmem } from 'node:os';
import { resolve } from 'node:path';
import {
  PDFDocument,
  PDFDict,
  PDFArray,
  PDFName,
  PDFRawStream,
  decodePDFRawStream,
} from 'pdf-lib';

test('DEV-07 real edit/output with 1/25/100 objects and 100/500/1000 pages, bounded DOM and cleanup', async ({
  page,
  browser,
}) => {
  test.setTimeout(300000);
  const session = await page.context().newCDPSession(page);
  const system = await browser.newBrowserCDPSession();
  const rss = async () => {
    if (process.platform !== 'linux') return null;
    const info = await system.send('SystemInfo.getProcessInfo');
    return (
      await Promise.all(
        info.processInfo.map(async (p) => {
          try {
            return (
              Number(
                /VmRSS:\s+(\d+)/.exec(
                  await readFile(`/proc/${p.id}/status`, 'utf8'),
                )?.[1] ?? 0,
              ) * 1024
            );
          } catch {
            return 0;
          }
        }),
      )
    ).reduce((a, b) => a + b, 0);
  };
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await page.goto('/en/');
  await page.waitForFunction(
    () => !document.querySelector('astro-island[ssr]'),
  );
  await page.evaluate(() => {
    const gaps: number[] = [];
    let before = performance.now();
    Object.assign(window, { textGaps: gaps });
    setInterval(() => {
      const now = performance.now();
      gaps.push(now - before);
      before = now;
      if (gaps.length > 20000) gaps.shift();
    }, 16);
  });
  const results = [];
  for (const [pages, count] of [
    [100, 1],
    [500, 25],
    [1000, 100],
  ] as const) {
    const start = performance.now();
    await page
      .locator('input[type=file]')
      .setInputFiles(resolve(`tests/fixtures/generated/pages-${pages}.pdf`));
    await expect(
      page.locator('.pdf-page[data-page="1"] [data-render-state=ready]'),
    ).toBeVisible();
    const firstPageMs = performance.now() - start;
    const entry = performance.now();
    await button('Add text').click();
    await expect(page.locator('.text-placement').first()).toBeVisible();
    const toolEntryMs = performance.now() - entry;
    await page
      .locator('.pdf-page[data-page="1"] .text-placement')
      .press('Enter');
    const inputStart = performance.now();
    await page
      .getByRole('textbox', { name: 'Text content', exact: true })
      .fill('日本語 한국어 English 123');
    await expect(button('Apply text')).toBeEnabled();
    const firstInputMs = performance.now() - inputStart;
    await button('Apply text').click();
    const duplicateStart = performance.now();
    for (let i = 1; i < count; i++) {
      await button('Duplicate text').click();
      await expect(
        page.locator('.pdf-page[data-page="1"] .text-object'),
      ).toHaveCount(i + 1);
    }
    await expect(
      page.locator('.pdf-page[data-page="1"] .text-object path[d=""]'),
    ).toHaveCount(0);
    const populateMs = performance.now() - duplicateStart;
    const object = page
      .locator('.pdf-page[data-page="1"] .text-object')
      .first();
    await object.scrollIntoViewIfNeeded();
    await object.focus();
    const position = await object.getAttribute('style'),
      move = performance.now();
    await page.keyboard.press('ArrowRight');
    await expect(object).not.toHaveAttribute('style', position!);
    const moveMs = performance.now() - move;
    const zoom = performance.now();
    await button('Zoom in').click();
    await expect(
      page.locator('.pdf-page[data-page="1"] [data-render-state=ready]'),
    ).toBeVisible();
    const zoomMs = performance.now() - zoom;
    await button('Select PDF text').click();
    const saving = performance.now(),
      download = page.waitForEvent('download');
    await button('Save a copy').click();
    const output = await download;
    const bytes = await readFile((await output.path())!);
    await expect(button('Save a copy')).toBeEnabled();
    const exportMs = performance.now() - saving;
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(pages);
    const key = PDFName.of;
    const fonts = pdf.getPage(0).node.Resources()!.lookup(key('Font'), PDFDict);
    let fontBytes = 0;
    const seen = new Set<string>();
    for (const [, ref] of fonts.entries()) {
      if (seen.has(ref.toString())) continue;
      seen.add(ref.toString());
      const f = pdf.context.lookup(ref, PDFDict);
      if (!f.has(key('DescendantFonts'))) continue;
      const d = f
        .lookup(key('DescendantFonts'), PDFArray)
        .lookup(0, PDFDict)
        .lookup(key('FontDescriptor'), PDFDict);
      const stream = d.lookup(key('FontFile2'));
      if (!(stream instanceof PDFRawStream))
        throw new Error('Missing embedded font');
      fontBytes += decodePDFRawStream(stream).decode().length;
    }
    await session.send('HeapProfiler.collectGarbage');
    const heap = (await session.send('Runtime.getHeapUsage')).usedSize,
      processRss = await rss();
    const retained = await page.evaluate(() => ({
      dom: document.querySelectorAll('*').length,
      objects: document.querySelectorAll('.text-object').length,
      canvas: document.querySelectorAll('canvas').length,
      text: document.querySelectorAll('.textLayer').length,
    }));
    expect(retained.objects).toBe(count);
    expect(retained.canvas).toBeLessThanOrEqual(26);
    await button('Close document').click();
    await expect(page.locator('.text-object,.textLayer,canvas')).toHaveCount(0);
    await expect.poll(() => page.workers().length).toBe(0);
    await session.send('HeapProfiler.collectGarbage');
    const closedHeap = (await session.send('Runtime.getHeapUsage')).usedSize;
    expect(
      await page.evaluate(
        () =>
          [...document.fonts].filter((f) =>
            f.family.startsWith('PDFNekoEditor'),
          ).length,
      ),
    ).toBe(0);
    results.push({
      pages,
      count,
      firstPageMs,
      toolEntryMs,
      firstInputMs,
      populateMs,
      moveMs,
      zoomMs,
      exportMs,
      outputBytes: bytes.length,
      fontBytes,
      heap,
      processRss,
      closedHeap,
      retained,
    });
  }
  const gaps = await page.evaluate(
    () => Reflect.get(window, 'textGaps') as number[],
  );
  gaps.sort((a, b) => a - b);
  await writeFile(
    'test-results/text-editing-benchmark.json',
    JSON.stringify(
      {
        date: new Date().toISOString(),
        cpu: cpus()[0]?.model,
        cpuCount: cpus().length,
        hostMemoryBytes: totalmem(),
        browser: browser.version(),
        platform: process.platform,
        rssMethod:
          process.platform === 'linux' ? 'linux-proc-status' : 'unavailable',
        results,
        heartbeat: {
          p95: gaps[Math.floor(gaps.length * 0.95)],
          max: gaps.at(-1),
        },
        limits:
          'Synthetic fixtures and automation latency. Main heap excludes Worker/native/GPU memory; Linux process RSS is aggregate sampled after output, Windows RSS is unavailable. Chromium is not native WebView2 evidence.',
      },
      null,
      2,
    ) + '\n',
  );
});

test('conservative device hints and repeated same-document text sessions release owned resources', async ({
  browser,
}) => {
  test.setTimeout(300000);
  const context = await browser.newContext();
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'deviceMemory', { value: 2 });
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 2 });
  });
  const page = await context.newPage(),
    cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const button = (name: string) =>
      page.getByRole('button', { name, exact: true }),
    cycles = [];
  try {
    await page.goto('/en/');
    await page.waitForFunction(
      () => !document.querySelector('astro-island[ssr]'),
    );
    for (let i = 0; i < 5; i++) {
      const start = performance.now();
      await page
        .locator('input[type=file]')
        .setInputFiles(resolve('tests/fixtures/generated/pages-100.pdf'));
      await expect(
        page.locator('.pdf-page[data-page="1"] [data-render-state=ready]'),
      ).toBeVisible();
      const firstPageMs = performance.now() - start;
      await button('Add text').click();
      await page
        .locator('.pdf-page[data-page="1"] .text-placement')
        .press('Enter');
      const input = performance.now();
      await page
        .getByRole('textbox', { name: 'Text content', exact: true })
        .fill('Repeated 日本語 한국어 123');
      await expect(button('Apply text')).toBeEnabled();
      await button('Apply text').click();
      await expect(page.locator('.text-object path')).toHaveAttribute(
        'd',
        /.+/,
      );
      const inputMs = performance.now() - input;
      for (let n = 1; n < 25; n++) {
        await button('Duplicate text').click();
        await expect(page.locator('.text-object')).toHaveCount(n + 1);
      }
      const liveWorkers = page.workers().length;
      await button('Close document').click();
      await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Discard changes', exact: true })
        .click();
      await expect(page.locator('.text-object,.textLayer,canvas')).toHaveCount(
        0,
      );
      await expect.poll(() => page.workers().length).toBe(0);
      expect(
        await page.evaluate(
          () =>
            [...document.fonts].filter((f) =>
              f.family.startsWith('PDFNekoEditor'),
            ).length,
        ),
      ).toBe(0);
      await cdp.send('HeapProfiler.collectGarbage');
      const heap = (await cdp.send('Runtime.getHeapUsage')).usedSize;
      cycles.push({
        cycle: i + 1,
        firstPageMs,
        inputMs,
        liveWorkers,
        closedHeap: heap,
      });
    }
    const warmed = cycles.slice(2).map((c) => c.closedHeap);
    expect(Math.max(...warmed) - Math.min(...warmed)).toBeLessThan(
      2 * 1024 * 1024,
    );
    await writeFile(
      'test-results/text-editing-conservative.json',
      JSON.stringify(
        {
          date: new Date().toISOString(),
          browser: browser.version(),
          cpu: cpus()[0]?.model,
          hints: { logicalCpus: 2, deviceMemoryGiB: 2, cpuThrottle: 4 },
          cycles,
          limits:
            'CPU throttling and conservative device hints, not a physical RAM cgroup or native WebView2 test. Main heap excludes native/Worker/GPU. Five-cycle bounded check is not a long-term leak guarantee.',
        },
        null,
        2,
      ) + '\n',
    );
  } finally {
    await context.close();
  }
});
