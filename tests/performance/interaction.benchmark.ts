import { expect, test } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';

test('thumbnail feedback, fit geometry and scroll under renderer throttling', async ({
  page,
  browser,
}, info) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const cdp = await page.context().newCDPSession(page);
  const path = resolve('tests/fixtures/generated/pages-100.pdf');
  const samples = [];
  for (const rate of [1, 4]) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.goto('/en/');
    const file = page.locator('.viewer input[type=file]');
    const toggle = page.getByRole('button', {
      name: 'Thumbnails',
      exact: true,
    });
    await expect(file).toBeEnabled();
    await file.setInputFiles(path);
    await expect(
      page.locator('.pdf-page[data-page="1"] [data-render-state=ready]'),
    ).toBeVisible();
    await expect(
      page.locator('.thumbnail [data-render-state=ready]').first(),
    ).toBeVisible();
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    samples.push({
      rate,
      ...(await toggle.evaluate(async (element) => {
        const control = element as HTMLButtonElement;
        const region = document.querySelector<HTMLElement>('.pdf-viewport')!;
        const firstPage = () =>
          document.querySelector<HTMLElement>('.pdf-page[data-page="1"]');
        const frame = () =>
          new Promise<void>((painted) =>
            requestAnimationFrame(() => painted()),
          );
        const longTasks: number[] = [];
        const observer = new PerformanceObserver((list) => {
          longTasks.push(...list.getEntries().map(({ duration }) => duration));
        });
        observer.observe({ entryTypes: ['longtask'] });
        const initialWidth = region.clientWidth;
        const initialScale = firstPage()?.dataset.pageScale;
        const initialSelection = control.getAttribute('aria-pressed');
        const legacyTwoFrames = [];
        for (let index = 0; index < 20; index++) {
          const start = performance.now();
          control.click();
          await frame();
          await frame();
          legacyTwoFrames.push(performance.now() - start);
        }
        const settleStart = performance.now();
        do {
          await frame();
        } while (
          (control.getAttribute('aria-pressed') !== initialSelection ||
            region.clientWidth !== initialWidth ||
            firstPage()?.dataset.pageScale !== initialScale) &&
          performance.now() - settleStart < 1500
        );
        if (
          control.getAttribute('aria-pressed') !== initialSelection ||
          region.clientWidth !== initialWidth ||
          firstPage()?.dataset.pageScale !== initialScale
        ) {
          throw new Error(
            'The even number of rapid toggles did not restore the initial viewport.',
          );
        }
        const firstSelectedFrame = [],
          fittedPanel = [];
        for (let index = 0; index < 12; index++) {
          const previousWidth = region.clientWidth;
          const previousScale = firstPage()?.dataset.pageScale;
          const selected =
            control.getAttribute('aria-pressed') === 'false' ? 'true' : 'false';
          const start = performance.now();
          control.click();
          do {
            await frame();
          } while (
            control.getAttribute('aria-pressed') !== selected &&
            performance.now() - start < 1500
          );
          firstSelectedFrame.push(performance.now() - start);
          while (
            (region.clientWidth === previousWidth ||
              firstPage()?.dataset.pageScale === previousScale) &&
            performance.now() - start < 1500
          )
            await frame();
          if (
            region.clientWidth === previousWidth ||
            firstPage()?.dataset.pageScale === previousScale
          ) {
            throw new Error(
              'The thumbnail toggle did not update Fit Width geometry.',
            );
          }
          fittedPanel.push(performance.now() - start);
        }
        const scrollFrames = [];
        let previous = performance.now();
        for (let index = 0; index < 60; index++) {
          region.scrollTop += 42;
          await frame();
          const now = performance.now();
          scrollFrames.push(now - previous);
          previous = now;
        }
        observer.disconnect();
        return {
          legacyTwoFrames,
          firstSelectedFrame,
          fittedPanel,
          scrollFrames,
          longTasks,
        };
      })),
    });
  }
  const output = info.outputPath('interaction.json');
  await mkdir(dirname(output), { recursive: true });
  await writeFile(
    output,
    JSON.stringify(
      {
        browser: browser.version(),
        fixture: createHash('sha256')
          .update(await readFile(path))
          .digest('hex'),
        samples,
      },
      null,
      2,
    ),
  );
});
