import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { cpus, totalmem } from 'node:os';

test('diagnose real search task and stream latency without changing acceptance deadlines', async ({
  page,
  browser,
}) => {
  await page.addInitScript(() => {
    const timing = { readMs: 0, reads: 0, yieldMs: 0, yields: 0 };
    Reflect.set(window, 'searchTiming', timing);
    const Channel = MessageChannel;
    Reflect.set(
      window,
      'MessageChannel',
      class extends Channel {
        constructor() {
          super();
          const before = performance.now();
          this.port1.addEventListener(
            'message',
            () => {
              timing.yieldMs += performance.now() - before;
              timing.yields++;
            },
            { once: true },
          );
        }
      },
    );
    const read = ReadableStreamDefaultReader.prototype.read;
    ReadableStreamDefaultReader.prototype.read = async function () {
      const before = performance.now();
      const result = await read.call(this);
      if (
        !result.done &&
        result.value &&
        typeof result.value === 'object' &&
        'items' in result.value
      ) {
        timing.readMs += performance.now() - before;
        timing.reads++;
      }
      return result;
    };
  });
  await page.goto('/en/');
  await expect(page.locator('input[type=file]')).toBeEnabled();
  await page
    .locator('input[type=file]')
    .setInputFiles(resolve('tests/fixtures/generated/pages-1000.pdf'));
  await expect(
    page.getByRole('button', { name: 'Save a copy', exact: true }),
  ).toBeEnabled();
  await page
    .getByRole('button', { name: 'Search document', exact: true })
    .click();
  const before = performance.now();
  await page.getByRole('searchbox').fill('fixture');
  // Profiling only: the original acceptance tests retain their five-second assertions.
  await page.waitForFunction(() =>
    document
      .querySelector('[aria-label="Search results"]')
      ?.textContent?.includes('Search complete'),
  );
  const elapsedMs = performance.now() - before;
  const report = {
    date: new Date().toISOString(),
    browser: browser.version(),
    platform: process.platform,
    cpu: cpus()[0]?.model,
    cpuCount: cpus().length,
    hostMemoryBytes: totalmem(),
    browserHints: await page.evaluate(() => ({
      cores: navigator.hardwareConcurrency,
      memoryGiB: Reflect.get(navigator, 'deviceMemory') as number | undefined,
    })),
    fixtureSha256: createHash('sha256')
      .update(await readFile('tests/fixtures/generated/pages-1000.pdf'))
      .digest('hex'),
    elapsedMs,
    ...(await page.evaluate(
      () =>
        Reflect.get(window, 'searchTiming') as {
          readMs: number;
          reads: number;
          yieldMs: number;
          yields: number;
        },
    )),
  };
  console.log('search timing', report);
  await writeFile(
    'test-results/search-diagnostic.json',
    JSON.stringify(report, null, 2),
  );
});

test('profile search immediately after rotating a page and invalidating partial extraction', async ({
  page,
  browser,
}) => {
  await page.goto('/en/');
  await expect(page.locator('input[type=file]')).toBeEnabled();
  await page
    .locator('input[type=file]')
    .setInputFiles(resolve('tests/fixtures/generated/pages-1000.pdf'));
  await expect(
    page.locator('.pdf-page[data-page="1"] [data-text-state=ready]'),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Search document', exact: true })
    .click();
  await page.getByRole('searchbox').fill('not on any page');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(
    page.getByRole('status', { name: 'Search results' }),
  ).toContainText('Search stopped');
  await page.getByRole('searchbox').fill('page 1 of 1000');
  await expect(
    page.getByRole('status', { name: 'Search results' }),
  ).toContainText('1 / 1');
  await expect(
    page.getByRole('button', { name: 'Save a copy', exact: true }),
  ).toBeEnabled();
  await page.getByRole('button', { name: 'Page 1', exact: true }).click();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.start');
  const before = performance.now();
  await page.getByRole('button', { name: 'Rotate right', exact: true }).click();
  const atStart = await page
    .locator('.pdf-page[data-page="1"]')
    .evaluate((el) => ({
      canvas: el
        .querySelector('[data-render-state]')
        ?.getAttribute('data-render-state'),
      text: el
        .querySelector('[data-text-state]')
        ?.getAttribute('data-text-state'),
    }));
  await page.getByRole('searchbox').press('Enter');
  await page.waitForFunction(() =>
    document
      .querySelector('[aria-label="Search results"]')
      ?.textContent?.includes('Search complete'),
  );
  const elapsedMs = performance.now() - before;
  const { profile } = await cdp.send('Profiler.stop');
  const weights = new Map<number, number>();
  profile.samples?.forEach((id, index) =>
    weights.set(
      id,
      (weights.get(id) ?? 0) + (profile.timeDeltas?.[index] ?? 0) / 1000,
    ),
  );
  const topFunctions = profile.nodes
    .map((node) => ({
      function: node.callFrame.functionName,
      url: node.callFrame.url,
      ms: weights.get(node.id) ?? 0,
    }))
    .sort((a, b) => b.ms - a.ms)
    .slice(0, 25);
  const report = {
    date: new Date().toISOString(),
    browser: browser.version(),
    platform: process.platform,
    cpu: cpus()[0]?.model,
    elapsedMs,
    atStart,
    topFunctions,
  };
  console.log('post-edit search timing', report);
  await writeFile(
    'test-results/search-after-edit-diagnostic.json',
    JSON.stringify(report, null, 2),
  );
});
