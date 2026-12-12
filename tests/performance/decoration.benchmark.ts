import { execFileSync } from 'node:child_process';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { cpus, totalmem } from 'node:os';
import { expect, test, type Worker } from '@playwright/test';
import {
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFDict,
  PDFRawStream,
} from 'pdf-lib';

test('DEV-11 mixed decoration latency, resource reuse and cleanup', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => {
    const live = new Set<string>();
    const create = URL.createObjectURL.bind(URL);
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (object) => {
      const url = create(object);
      live.add(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      live.delete(url);
      revoke(url);
    };
    Object.assign(window, { decorationBenchmarkUrls: live });
  });
  const workers = new Set<Worker>();
  let peak = 0;
  page.on('worker', (worker) => {
    workers.add(worker);
    peak = Math.max(peak, workers.size);
    worker.on('close', () => workers.delete(worker));
  });
  const cdp = await page.context().newCDPSession(page);
  const system = await browser.newBrowserCDPSession();
  await cdp.send('Performance.enable');
  const sample = async () => {
    const { metrics } = await cdp.send('Performance.getMetrics');
    const processInfo = (await system.send('SystemInfo.getProcessInfo'))
      .processInfo;
    const ids = processInfo.map((p) => p.id).filter(Number.isInteger);
    const workingSet =
      process.platform === 'win32' && ids.length
        ? Number(
            execFileSync(
              'powershell.exe',
              [
                '-NoProfile',
                '-NonInteractive',
                '-Command',
                `(Get-Process -Id ${ids.join(',')} -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum`,
              ],
              { encoding: 'utf8', windowsHide: true },
            ).trim(),
          )
        : null;
    return {
      workingSet,
      heap: metrics.find((metric) => metric.name === 'JSHeapUsedSize')?.value,
      cpu: processInfo.reduce((sum, p) => sum + p.cpuTime, 0),
      canvases: await page.locator('canvas').count(),
    };
  };
  await page.goto('/en/');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  const input = page.locator('input[type="file"]').first();
  const panel = page.getByRole('complementary', { name: 'Page decorations' });
  const tool = panel.getByRole('combobox', {
    name: 'Page decorations',
    exact: true,
  });
  const apply = () =>
    panel
      .getByRole('button', { name: 'Apply decoration', exact: true })
      .click();
  const add = async (kind: string) => {
    await tool.selectOption(kind);
    await panel
      .getByRole('button', { name: 'Add decoration', exact: true })
      .click();
  };
  const results = [];
  for (const count of [1, 100, 1000]) {
    const doc = await PDFDocument.create();
    for (let i = 0; i < count; i++) {
      const sheet = doc.addPage(i % 2 ? [440, 620] : [595, 842]);
      sheet.drawText(`Synthetic decoration benchmark page ${i + 1}`);
      sheet.node.addAnnot(
        doc.context.register(
          doc.context.obj({
            Type: 'Annot',
            Subtype: 'Text',
            Rect: [100, 300, 123, 323],
            P: sheet.ref,
            Contents: PDFHexString.fromText('Local note'),
          }),
        ),
      );
      if (i > 0)
        sheet.node.addAnnot(
          doc.context.register(
            doc.context.obj({
              Type: 'Annot',
              Subtype: 'Link',
              Rect: [72, 50, 180, 70],
              P: sheet.ref,
              Dest: [doc.getPage(0).ref, 'Fit'],
            }),
          ),
        );
    }
    const original = Buffer.from(await doc.save());
    const idle = await sample();
    peak = 0;
    const start = performance.now();
    await input.setInputFiles({
      name: 'benchmark.pdf',
      mimeType: 'application/pdf',
      buffer: original,
    });
    await expect(button('Page decorations')).toBeEnabled({ timeout: 20_000 });
    await expect(
      page.locator('.pdf-page[data-page="1"] [data-render-state="ready"]'),
    ).toBeVisible();
    const openMs = performance.now() - start;
    await button('Page decorations').click();
    await add('text');
    const previewStart = performance.now();
    await panel
      .getByRole('textbox', { name: 'Watermark text' })
      .fill('検証 한국어 PDF');
    await expect(
      page
        .locator('.pdf-page[data-page="1"] [data-decoration-group] path')
        .first(),
    ).toBeVisible();
    const previewMs = performance.now() - previewStart;
    const changeStart = performance.now();
    await panel
      .getByRole('spinbutton', { name: 'Horizontal offset', exact: true })
      .fill('12');
    await expect(
      page.locator('.pdf-page[data-page="1"] .decoration-drag').first(),
    ).toBeVisible();
    const editMs = performance.now() - changeStart;
    const applyStart = performance.now();
    await apply();
    await expect(panel.getByRole('listitem')).toHaveCount(1);
    const applyMs = performance.now() - applyStart;
    if (count > 1) {
      await add('image');
      await panel
        .getByLabel('Choose a watermark image')
        .setInputFiles('tests/fixtures/source/images/alpha.png');
      await expect(
        page
          .locator('.pdf-page[data-page="1"] [data-decoration-group] image')
          .first(),
      ).toBeAttached();
      await panel.getByLabel('Repeat across the page').check();
      await apply();
      await add('number');
      await panel.getByLabel('Number format').fill('{page} / {total}');
      await apply();
      await add('running');
      await panel.getByLabel('Header left').fill('Benchmark / {page}');
      await panel.getByLabel('Footer center').fill('文書 한국어');
      await apply();
      await expect(panel.getByRole('listitem')).toHaveCount(4);
      for (let i = 0; i < 3; i++) {
        await button('Undo').click();
        await expect(panel.getByRole('listitem')).toHaveCount(3);
        await button('Redo').click();
        await expect(panel.getByRole('listitem')).toHaveCount(4);
      }
      await button('Last page').click();
      await expect(
        page.locator(
          `.pdf-page[data-page="${count}"] [data-render-state="ready"]`,
        ),
      ).toBeVisible();
    }
    await panel.getByRole('button', { name: 'Close decorations' }).click();
    if (count === 1000) {
      await button('Save a copy').click();
      await button('Cancel export').click();
      await expect(button('Save a copy')).toBeEnabled();
      await expect(page.locator('.document-name strong')).toBeVisible();
    }
    const active = await sample();
    const begin = performance.now();
    const pending = page.waitForEvent('download');
    await button('Save a copy').click();
    const output = info.outputPath(`decorated-${count}.pdf`);
    await (await pending).saveAs(output);
    const saveMs = performance.now() - begin;
    await expect(button('Save a copy')).toBeEnabled();
    execFileSync('qpdf', ['--check', output]);
    const reopened = await PDFDocument.load(await readFile(output));
    expect(reopened.getPageCount()).toBe(count);
    const subtypes = (type: string) =>
      reopened.context
        .enumerateIndirectObjects()
        .filter(
          ([, object]) =>
            (object instanceof PDFRawStream
              ? object.dict
              : object instanceof PDFDict
                ? object
                : undefined
            )?.get(PDFName.of('Subtype')) === PDFName.of(type),
        ).length;
    const imageStreams = subtypes('Image'),
      subsetFonts = subtypes('Type0');
    expect(imageStreams).toBe(count === 1 ? 0 : 2);
    expect(subsetFonts).toBe(1);
    const reopenStart = performance.now();
    await input.setInputFiles(output);
    await expect(button('Page decorations')).toBeEnabled();
    const reopenMs = performance.now() - reopenStart;
    await button('Close document').click();
    await expect.poll(() => workers.size).toBe(0);
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (window as Window & { decorationBenchmarkUrls?: Set<string> })
              .decorationBenchmarkUrls?.size,
        ),
      )
      .toBe(0);
    results.push({
      pages: count,
      openMs,
      previewMs,
      editMs,
      applyMs,
      saveMs,
      reopenMs,
      idle,
      active,
      closed: await sample(),
      inputBytes: original.byteLength,
      outputBytes: (await stat(output)).size,
      peakWorkers: peak,
      imageStreams,
      subsetFonts,
    });
  }
  await writeFile(
    info.outputPath('decoration-benchmark.json'),
    JSON.stringify(
      {
        cpuModel: cpus()[0]?.model,
        ramBytes: totalmem(),
        results,
      },
      null,
      2,
    ),
  );
});
