import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';

const dev = process.env.PDFNEKO_DEV_ROOT;
assert.ok(dev);
const name = process.env.PDFNEKO_LAYOUT_BENCHMARK_NAME ?? 'dev24-layout';
assert.ok(
  [
    'dev24-layout',
    'beta04-layout',
    'beta04-layout-baseline',
    'beta04-layout-repeat',
    'beta04-layout-diagnostic',
  ].includes(name),
);
const diagnostic = name === 'beta04-layout-diagnostic';
const directory = join(dev, 'benchmarks', name);
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});
const origin = 'http://127.0.0.1:4430';
const external = new Set();
const results = [];
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 },
  });
  await page.route('**/*', (route) => {
    if (route.request().url().startsWith(`${origin}/`)) return route.continue();
    external.add(new URL(route.request().url()).origin);
    return route.abort();
  });
  const tool = (id) => page.locator(`[data-control="ocr.${id}"]`);
  async function measure(id, selector, absent = false) {
    const button = tool(id);
    await button.evaluate(
      (element, { selector, absent }) => {
        globalThis.layoutFeedback = new Promise((resolve) => {
          element.addEventListener(
            'click',
            () => {
              const started = globalThis.performance.now();
              const frame = () => {
                const ms = globalThis.performance.now() - started;
                const visible = !!globalThis.document.querySelector(selector);
                if (visible !== absent || ms >= 3000) resolve(ms);
                else globalThis.requestAnimationFrame(frame);
              };
              globalThis.requestAnimationFrame(frame);
            },
            { once: true },
          );
        });
      },
      { selector, absent },
    );
    await button.click();
    return page.evaluate(() => globalThis.layoutFeedback);
  }
  for (const cpuRate of [1, 4]) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
    if (diagnostic) await cdp.send('Performance.enable');
    const metricSnapshot = async () => {
      const { metrics } = await cdp.send('Performance.getMetrics');
      return Object.fromEntries(
        metrics.map(({ name, value }) => [name, value]),
      );
    };
    const metricDelta = async (before) => {
      const after = await metricSnapshot();
      return Object.fromEntries(
        [
          'TaskDuration',
          'ScriptDuration',
          'LayoutDuration',
          'RecalcStyleDuration',
        ].map((key) => [key, 1000 * (after[key] - before[key])]),
      );
    };
    await page.goto(`${origin}/en/`);
    await page
      .locator('input[accept=".pdf,application/pdf"]')
      .setInputFiles(join(dev, 'benchmarks', 'dev24-layout', 'columns.pdf'));
    await expect(
      page.locator(
        '.pdf-page[data-page="1"] .canvas-surface[data-render-state=ready]',
      ),
    ).toBeVisible();
    await tool('open').click();
    await tool('layout.advanced').click();
    await tool('layout.enable').check();
    for (let i = 0; i < (diagnostic ? 4 : 12); i++) {
      const beforeStart = diagnostic ? await metricSnapshot() : undefined;
      const start = await measure(
        'start',
        '[data-ocr-stage="preparing"], [data-ocr-stage="optimizing"], [data-ocr-stage="initializing"], [data-ocr-stage="recognizing"]',
      );
      const startTasks = beforeStart
        ? await metricDelta(beforeStart)
        : undefined;
      await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
        timeout: 90000,
      });
      await tool('layout.region').selectOption('2');
      const reorder = await measure(
        'layout.up',
        '[data-control="ocr.layout.cancel"]',
      );
      const cancel = await measure(
        'layout.cancel',
        '[data-control="ocr.layout.cancel"]',
        true,
      );
      const download = page.waitForEvent('download');
      const beforeSave = diagnostic ? await metricSnapshot() : undefined;
      const save = await measure(
        'save-searchable',
        '[data-control="ocr.save-progress"]',
      );
      const saveTasks = beforeSave ? await metricDelta(beforeSave) : undefined;
      await (await download).delete();
      await expect(tool('save-searchable')).toBeEnabled();
      results.push({
        cpuRate,
        iteration: i + 1,
        start,
        reorder,
        cancel,
        save,
        ...(diagnostic ? { startTasks, saveTasks } : {}),
      });
    }
    await page.locator('[data-control="document.close"]').click();
    await expect.poll(() => page.workers().length).toBe(0);
    await cdp.detach();
  }
  assert.equal(external.size, 0);
  await writeFile(
    join(directory, 'feedback.json'),
    JSON.stringify(
      {
        browser: browser.version(),
        results,
        external: [...external],
      },
      null,
      2,
    ),
  );
  console.log(JSON.stringify(results));
} finally {
  await browser.close();
}
