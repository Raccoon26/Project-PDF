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
