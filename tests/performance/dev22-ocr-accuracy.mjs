import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, expect } from '@playwright/test';
import {
  damagedOcrImage,
  damagedSamples,
} from '../fixtures/ocr-preprocessing-fixture.ts';
import { multilingualSamples } from '../fixtures/multilingual-ocr-fixture.ts';
import { accuracy } from './ocr-metrics.mjs';

const dev = process.env.PDFNEKO_DEV_ROOT;
if (!dev) throw new Error('Use the scoped development environment.');
const baseline = process.argv.includes('--baseline');
const output = resolve(dev, 'benchmarks/dev22-ocr');
const origin = process.env.PDFNEKO_OCR_BENCH_ORIGIN ?? 'http://127.0.0.1:4430';
const cases = [];
const samples = [...multilingualSamples, ...damagedSamples];
const control = (page, id) => page.locator(`[data-control="ocr.${id}"]`);
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});
const context = await browser.newContext({
  viewport: { width: 1366, height: 768 },
});
const outbound = [];
await context.route('**/*', (route) => {
  if (
    route
      .request()
      .url()
      .startsWith(origin + '/') &&
    route.request().method() === 'GET'
  )
    return route.continue();
  outbound.push(new URL(route.request().url()).origin);
  return route.abort();
});

async function configure(page, sample, mode) {
  if (sample.models === 'jpn_vert')
    await control(page, 'writing-direction').selectOption('vertical');
  else await control(page, 'language').selectOption(sample.models);
  if (baseline) return [];
  await control(page, 'preparation-options').click();
  await control(page, 'preparation-mode').selectOption(mode);
  if (mode !== 'custom') return [];
  const damage = sample.damage ?? sample.style;
  const controls = [];
  if (damage === 'quarter') {
    await control(page, 'turn').selectOption('270');
    return ['turn:270'];
  }
  if (damage === 'inverted') controls.push('invert');
  if (damage === 'shadow' || damage === 'faint') controls.push('flatten');
  if (damage === 'skew') controls.push('deskew');
  if (damage === 'small' || damage === 'tiny' || damage === 'low-resolution')
    controls.push('upscale', 'sharpen');
  if (damage === 'blur') controls.push('sharpen');
  if (damage === 'noise' || damage === 'specks') controls.push('denoise');
  for (const filter of controls) await control(page, filter).check();
  return controls;
}

try {
  await mkdir(output, { recursive: true });
  const page = await context.newPage();
  await page.goto(origin + '/en/');
  await control(page, 'open').click();
  await expect(control(page, 'preparation-options')).toHaveCount(
    baseline ? 0 : 1,
  );
  await control(page, 'close').click();
  for (const sample of samples) {
    const path = resolve(output, `${sample.id}.png`);
    if (baseline && 'damage' in sample)
      await writeFile(path, await damagedOcrImage(page, sample));
    const buffer = await readFile(
      'damage' in sample
        ? path
        : resolve(dev, 'benchmarks/dev21-ocr', `${sample.id}.png`),
    );
    for (const mode of baseline
      ? ['original']
      : ['original', 'auto', 'custom']) {
      await control(page, 'open').click();
      const settings = await configure(page, sample, mode);
      await page.locator('.ocr-panel').evaluate((panel) => {
        globalThis.dev22Stages = [];
        const observer = new globalThis.MutationObserver(() => {
          const stage = panel
            .querySelector('[data-ocr-stage]')
            ?.getAttribute('data-ocr-stage');
          const changes = globalThis.dev22Stages;
          if (stage && changes.at(-1)?.stage !== stage)
            changes.push({ stage, time: globalThis.performance.now() });
          if (stage === 'finished') observer.disconnect();
        });
        observer.observe(panel, {
          attributes: true,
          childList: true,
          subtree: true,
        });
      });
      const start = globalThis.performance.now();
      await page
        .locator('input[accept="image/png,image/jpeg,image/webp"]')
        .setInputFiles({
          name: `${sample.id}.png`,
          mimeType: 'image/png',
          buffer,
        });
      await expect(page.locator('[data-ocr-stage="finished"]')).toBeVisible({
        timeout: 45_000,
      });
      const wallMs = globalThis.performance.now() - start;
      const error = await page.locator('.ocr-panel [role="alert"]').count();
      if (error)
        throw new Error(
          `${sample.id} ${mode}: ${await page.locator('.ocr-panel [role="alert"]').first().textContent()}`,
        );
      const preview = control(page, 'preview');
      const observed = (await preview.count())
        ? await preview.inputValue()
        : '';
      const geometry = await page
        .locator('[data-ocr-overlay="image"] :is(rect,polygon)')
        .evaluateAll((nodes) =>
          nodes.map((node) => [
            node.tagName,
            node.getAttribute('points'),
            node.getAttribute('x'),
            node.getAttribute('y'),
            node.getAttribute('width'),
            node.getAttribute('height'),
          ]),
        );
      const stages = await page.evaluate(() => globalThis.dev22Stages);
      const first = stages[0]?.time ?? 0;
      const result = {
        name: sample.id,
        model: sample.models,
        split: sample.split,
        mode,
        settings,
        wallMs,
        stages: stages.map((event) => ({
          stage: event.stage,
          ms: event.time - first,
        })),
        expected: sample.lines,
        observed,
        geometry,
        ...accuracy(sample, observed),
      };
      cases.push(result);
      console.log(
        `${sample.id} ${mode}: ${result.characters.total}/${result.characters.referenceCount} edits, ${Math.round(wallMs)} ms`,
      );
      await control(page, 'close').click();
    }
    await writeFile(
      resolve(output, baseline ? 'dev21-accuracy.json' : 'dev22-accuracy.json'),
      JSON.stringify({ browser: browser.version(), outbound, cases }, null, 2),
    );
  }
  expect(outbound).toEqual([]);
} finally {
  await browser.close();
}
