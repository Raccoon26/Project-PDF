import { expect, test, type Worker } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { cpus, totalmem } from 'node:os';
import { PDFDocument, PDFHexString, PDFName } from 'pdf-lib';
import { exportPages } from '../../packages/mutation/src/backend';
import type { LogicalPage, NavigationEdits } from '@pdf/pdf-core';

test('navigation documents stay virtual and release workers after save and reopen', async ({
  page,
  browser,
}, info) => {
  const active = new Set<Worker>();
  let peakWorkers = 0;
  page.on('worker', (worker) => {
    active.add(worker);
    peakWorkers = Math.max(peakWorkers, active.size);
    worker.on('close', () => active.delete(worker));
  });
  const renderer = await page.context().newCDPSession(page);
  const system = await browser.newBrowserCDPSession();
  await renderer.send('Performance.enable');
  await page.addInitScript(() => {
    const urls = new Set<string>();
    const create = URL.createObjectURL.bind(URL);
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (value) => {
      const url = create(value);
      urls.add(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      urls.delete(url);
      revoke(url);
    };
    Object.assign(window, { navigationBenchmarkUrls: urls });
  });
  const sample = async () => {
    const metrics = (await renderer.send('Performance.getMetrics')).metrics;
    const processes = (await system.send('SystemInfo.getProcessInfo'))
      .processInfo;
    const ids = processes.map((item) => item.id).filter(Number.isInteger);
    const ws =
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
      heap: metrics.find((metric) => metric.name === 'JSHeapUsedSize')?.value,
      cpu: processes.reduce((seconds, item) => seconds + item.cpuTime, 0),
      workingSet: ws,
      canvases: await page.locator('canvas').count(),
    };
  };
  await page.goto('/en/');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  const input = page.locator('input[type=file]');
  const results = [];
  for (const count of [1, 100, 1000]) {
    peakWorkers = 0;
    const pdf = await PDFDocument.create();
    const pages: LogicalPage[] = [];
    for (let i = 0; i < count; i++) {
      const sheet = pdf.addPage([595, 842]);
      sheet.drawText(`Synthetic navigation benchmark ${i + 1}`, {
        x: 72,
        y: 760,
      });
      sheet.node.addAnnot(
        pdf.context.register(
          pdf.context.obj({
            Type: 'Annot',
            Subtype: 'Text',
            Rect: [72, 430, 90, 448],
            P: sheet.ref,
            Contents: PDFHexString.fromText(`注釈 ${i + 1}`),
          }),
        ),
      );
      pages.push({
        kind: 'source',
        sourceIndex: i,
        id: String(i + 1),
        rotation: 0,
      });
    }
    const nav: Required<
      Pick<NavigationEdits, 'links' | 'bookmarks' | 'names' | 'labels'>
    > = {
      links: Object.fromEntries(
        pages.map((logical, i) => [
          logical.id,
          [
            {
              id: 'link',
              modified: true,
              rect: [72, 560, 170, 580],
              width: 1,
              color: [0, 0, 1],
              highlight: 'I',
              target: { kind: 'named', name: `章 ${i + 1}` },
            },
          ],
        ]),
      ),
      bookmarks: pages.map((logical, i) => ({
        id: logical.id,
        title: `장 ${i + 1}`,
        expanded: true,
        parent: i % 16 === 0 ? null : String(i),
        target: { kind: 'named', name: `章 ${i + 1}` },
      })),
      names: pages.map((logical, i) => ({
        name: `章 ${i + 1}`,
        target: { kind: 'page', pageId: logical.id, mode: 'Fit', values: [] },
      })),
      labels: pages
        .filter((_, i) => i % 5 === 0)
        .map((logical) => ({
          pageId: logical.id,
          style: 'D',
          prefix: '부-',
          start: 1,
        })),
    };
    const original = await exportPages(
      await pdf.save(),
      pages,
      () => {},
      undefined,
      undefined,
      nav,
    );
    const idle = await sample();
    const opened = performance.now();
    await input.setInputFiles({
      name: 'navigation-benchmark.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(original),
    });
    await expect(button('Document navigation')).toBeEnabled({
      timeout: 20_000,
    });
    await expect(
      page.locator('.pdf-page[data-page="1"] [data-render-state="ready"]'),
    ).toBeVisible();
    const readyMs = performance.now() - opened;
    const openedPanel = performance.now();
    await button('Document navigation').click();
    const panel = page.getByRole('complementary', {
      name: 'Document navigation',
    });
    await panel.getByRole('button', { name: 'Bookmarks', exact: true }).click();
    await expect(panel.locator('.navigation-row')).toHaveCount(
      Math.min(50, count),
    );
    const panelMs = performance.now() - openedPanel;
    await panel
      .locator('.navigation-row')
      .first()
      .getByRole('button', { name: 'Edit', exact: true })
      .click();
    const title = 'Updated benchmark chapter';
    await panel.getByRole('textbox', { name: 'Bookmark title' }).fill(title);
    const committing = performance.now();
    await panel.getByRole('button', { name: 'Apply', exact: true }).click();
    await expect(
      panel.getByRole('button', { name: title, exact: true }),
    ).toBeVisible();
    const commitMs = performance.now() - committing;
    await panel.getByRole('button', { name: 'Close navigation panel' }).click();
    if (count > 1) await button('Last page').click();
    await expect(
      page.locator(
        `.pdf-page[data-page="${count}"] [data-render-state="ready"]`,
      ),
    ).toBeVisible();
    const loaded = await sample();
    const saving = performance.now();
    const pending = page.waitForEvent('download');
    await button('Save a copy').click();
    const output = info.outputPath(`navigation-${count}.pdf`);
    await (await pending).saveAs(output);
    const saveMs = performance.now() - saving;
    await expect(button('Save a copy')).toBeEnabled();
    execFileSync('qpdf', ['--check', output]);
    const outputBytes = await readFile(output);
    const exported = await PDFDocument.load(outputBytes);
    expect(exported.getPageCount()).toBe(count);
    expect(exported.catalog.has(PDFName.of('Outlines'))).toBe(true);
    const reopening = performance.now();
    await input.setInputFiles(output);
    await expect(button('Document navigation')).toBeEnabled({
      timeout: 20_000,
    });
    const reopenMs = performance.now() - reopening;
    await button('Close document').click();
    await expect.poll(() => active.size).toBe(0);
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (window as Window & { navigationBenchmarkUrls?: Set<string> })
              .navigationBenchmarkUrls?.size,
        ),
      )
      .toBe(0);
    const closed = await sample();
    results.push({
      pages: count,
      inputBytes: original.byteLength,
      outputBytes: outputBytes.byteLength,
      readyMs,
      panelMs,
      commitMs,
      saveMs,
      reopenMs,
      peakWorkers,
      idle,
      loaded,
      closed,
    });
  }
  await writeFile(
    info.outputPath('navigation-benchmark.json'),
    JSON.stringify(
      {
        cpu: cpus()[0]?.model,
        hostRamBytes: totalmem(),
        results,
      },
      null,
      2,
    ),
  );
});
