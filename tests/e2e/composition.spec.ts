import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { messages } from '@pdf/i18n';
import { selectLocalFiles } from './file-selection';
const fixture = (name: string) => resolve('tests/fixtures/generated', name);
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
async function openTool(page: Page, tool: 'Merge' | 'Split', files: string[]) {
  await page.goto('/en/');
  await button(page, tool).click();
  const picker = page.waitForEvent('filechooser');
  await button(page, tool === 'Merge' ? 'Open PDFs' : 'Open PDF').click();
  await (await picker).setFiles(files.map(fixture));
  await expect(
    page.locator('.composition-preview canvas[data-render-state=ready]'),
  ).toBeVisible();
  await expect(
    button(page, tool === 'Merge' ? 'Merge and save' : 'Save split files'),
  ).toBeEnabled();
}
async function save(page: Page, label: string) {
  const downloaded = page.waitForEvent('download');
  await button(page, label).click();
  const download = await downloaded,
    path = (await download.path())!;
  await expect(
    page.getByText('Files validated. Download started.', { exact: true }),
  ).toBeVisible();
  return {
    path,
    name: download.suggestedFilename(),
    bytes: new Uint8Array(await readFile(path)),
  };
}
function unzip(
  path: string,
): { name: string; bytes: Uint8Array<ArrayBuffer> }[] {
  const json = execFileSync(
    'python3',
    [
      '-c',
      'import sys,zipfile,json,base64; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(json.dumps([(n,base64.b64encode(z.read(n)).decode()) for n in z.namelist()]))',
      path,
    ],
    { encoding: 'utf8' },
  );
  return (JSON.parse(json) as [string, string][]).map(([name, data]) => ({
    name,
    bytes: new Uint8Array(Buffer.from(data, 'base64')),
  }));
}
async function independent(bytes: Uint8Array<ArrayBuffer>) {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const pdf = await task.promise;
    const text: string[] = [],
      links: { page: number; target?: number; url?: string }[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const p = await pdf.getPage(i);
      text.push(
        (await p.getTextContent()).items
          .map((item) => ('str' in item ? item.str : ''))
          .join(''),
      );
      for (const link of await p.getAnnotations()) {
        const dest =
          typeof link.dest === 'string'
            ? await pdf.getDestination(link.dest)
            : link.dest;
        links.push({
          page: i,
          ...(dest ? { target: (await pdf.getPageIndex(dest[0])) + 1 } : {}),
          ...(link.url ? { url: link.url as string } : {}),
        });
      }
    }
    return {
      text,
      links,
      labels: await pdf.getPageLabels(),
      outlines: await pdf.getOutline(),
    };
  } finally {
    await task.destroy();
  }
}
test('Merge multiple sources, reorder files and interleave individual pages, save and reopen', async ({
  page,
}) => {
  const external: string[] = [],
    errors: string[] = [];
  page.on('request', (request) => {
    if (
      !request.url().startsWith('http://127.0.0.1:4321/') ||
      request.method() !== 'GET'
    )
      external.push(request.url());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await openTool(page, 'Merge', ['mixed.pdf', 'pages-12.pdf']);
  await page
    .locator('.composition-sources li')
    .nth(1)
    .getByRole('button', { name: 'Move up', exact: true })
    .click();
  await page.getByText('Arrange individual pages', { exact: true }).click();
  await page.getByRole('checkbox', { name: 'Pages 1', exact: true }).check();
  await page
    .getByLabel('Move selected pages before', { exact: true })
    .fill('14');
  await button(page, 'Move pages').click();
  await page
    .getByLabel('Output filename', { exact: true })
    .fill('Combined.pdf');
  const output = await save(page, 'Merge and save');
  expect(output.name).toBe('Combined.pdf');
  const pdf = await PDFDocument.load(output.bytes);
  expect(pdf.getPageCount()).toBe(17);
  const content = (await independent(output.bytes)).text;
  expect(content.slice(0, 11)).toEqual(
    Array.from(
      { length: 11 },
      (_, i) =>
        `Local PDF fixture - page ${i + 2} of 12Generated test content. No personal or external data.`,
    ),
  );
  expect(content[11]).toBe('Size 595 x 842, rotation 0');
  expect(content[12]).toContain('page 1 of 12');
  expect(pdf.getPages().map((p) => p.getWidth())).toEqual([
    ...Array(13).fill(595),
    842,
    420,
    800,
    300,
  ]);
  expect(
    pdf
      .getPages()
      .map((p) => p.getRotation().angle)
      .slice(-4),
  ).toEqual([0, 90, 0, 270]);
  await button(page, 'View / Edit').click();
  await selectLocalFiles(page.locator('input[type=file]'), output.path);
  await expect(page.locator('.page-form')).toContainText('of 17');
  await expect(button(page, 'Save a copy')).toBeEnabled();
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});
test('Office-like catalog, links, outlines and labels survive real Merge and Split with independent reopen', async ({
  page,
}) => {
  await openTool(page, 'Merge', ['office-like.pdf', 'pages-1.pdf']);
  const merged = await save(page, 'Merge and save');
  const checked = await independent(merged.bytes);
  expect(checked.text.slice(0, 3)).toEqual([
    'Office-like chapter 1',
    'Office-like chapter 2',
    'Office-like chapter 3',
  ]);
  expect(checked.links).toEqual([
    { page: 1, target: 3 },
    { page: 1, url: 'https://example.test/reference' },
  ]);
  expect(checked.labels?.slice(0, 3)).toEqual(['i', 'ii', 'iii']);
  expect(checked.outlines?.[0]?.items[0]?.title).toBe('Chapter 3');
  execFileSync('qpdf', ['--check', merged.path]);
  await button(page, 'Split').click();
  await selectLocalFiles(
    page.locator('input[type=file]'),
    fixture('office-like.pdf'),
  );
  await expect(button(page, 'Save split files')).toBeEnabled();
  await page.getByLabel('Custom ranges', { exact: true }).fill('3+1,2');
  const split = unzip((await save(page, 'Save split files')).path);
  const first = await independent(split[0]!.bytes);
  expect(first.text).toEqual([
    'Office-like chapter 3',
    'Office-like chapter 1',
  ]);
  expect(first.links).toEqual([
    { page: 2, target: 1 },
    { page: 2, url: 'https://example.test/reference' },
  ]);
  expect(first.labels).toEqual(['iii', 'i']);
  expect(first.outlines?.[0]?.title).toBe('Chapter 3');
  expect((await independent(split[1]!.bytes)).text).toEqual([
    'Office-like chapter 2',
  ]);
});
test('multiple file drop, native page drag, source removal/addition and bounded scrolled selection', async ({
  page,
}) => {
  await page.goto('/en/');
  await button(page, 'Merge').click();
  const values = await Promise.all(
    ['mixed.pdf', 'pages-100.pdf'].map(async (name) => ({
      name,
      bytes: [...(await readFile(fixture(name)))],
    })),
  );
  const transfer = await page.evaluateHandle((files) => {
    const data = new DataTransfer();
    for (const file of files)
      data.items.add(
        new File([new Uint8Array(file.bytes)], file.name, {
          type: 'application/pdf',
        }),
      );
    return data;
  }, values);
  await page
    .locator('.composition-workspace')
    .dispatchEvent('drop', { dataTransfer: transfer });
  await transfer.dispose();
  await expect(button(page, 'Merge and save')).toBeEnabled();
  await page.getByText('Arrange individual pages', { exact: true }).click();
  const rows = page.locator('.composition-page-row');
  await rows.nth(2).scrollIntoViewIfNeeded();
  await rows.nth(0).dragTo(rows.nth(2), { targetPosition: { x: 80, y: 15 } });
  await expect(rows.nth(0)).toContainText('Source page 2');
  await page.getByRole('checkbox', { name: 'Pages 1', exact: true }).check();
  await page.locator('.composition-page-list').evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect.poll(() => rows.count()).toBeLessThanOrEqual(12);
  await page
    .locator('.composition-sources li')
    .nth(1)
    .getByRole('button', { name: 'Remove file', exact: true })
    .click();
  await expect(rows.last()).toContainText('Source page 5');
  await selectLocalFiles(
    page.locator('input[type=file]'),
    fixture('pages-1.pdf'),
  );
  await expect(page.locator('.composition-sources li')).toHaveCount(2);
  const output = await save(page, 'Merge and save');
  expect(
    (await PDFDocument.load(output.bytes)).getPages().map((p) => p.getWidth()),
  ).toEqual([842, 595, 420, 800, 300, 595]);
});
test('cancel export terminates composition and ZIP Workers without download; clear releases preview', async ({
  page,
}) => {
  const live = new Set<unknown>();
  page.on('worker', (worker) => {
    live.add(worker);
    worker.on('close', () => live.delete(worker));
  });
  let downloads = 0;
  page.on('download', () => downloads++);
  await openTool(page, 'Split', ['pages-1000.pdf']);
  await page.getByLabel('Split method', { exact: true }).selectOption('page');
  await button(page, 'Save split files').click();
  await button(page, 'Cancel').click();
  await expect(page.getByRole('alert')).toContainText('cancel');
  await expect(button(page, 'Save split files')).toBeEnabled();
  await expect.poll(() => live.size).toBe(1); // only the PDF.js preview remains
  expect(downloads).toBe(0);
  await button(page, 'Clear workspace').click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Discard', exact: true })
    .click();
  await expect.poll(() => live.size).toBe(0);
  await expect(page.locator('canvas')).toHaveCount(0);
});
test('localized unsupported/password intake stays explicit and mixed supported inputs remain usable', async ({
  page,
}) => {
  for (const locale of ['ja', 'ko'] as const) {
    const t = messages[locale];
    await page.goto(`/${locale}/`);
    await button(page, t.composition.merge).click();
    await selectLocalFiles(page.locator('input[type=file]'), [
      fixture('forms.pdf'),
      resolve('tests/fixtures/source/password.pdf'),
      fixture('pages-1.pdf'),
    ]);
    await expect(button(page, t.composition.saveMerge)).toBeEnabled();
    await expect(page.locator('.composition-sources li')).toHaveCount(2);
    await expect(page.getByRole('alert')).toHaveCount(1);
    await expect(
      page.getByRole('alert').filter({ hasText: 'password.pdf' }),
    ).toContainText(t.viewer.management.errors.encrypted);
    await button(page, t.composition.saveMerge).focus();
    const download = page.waitForEvent('download');
    await page.keyboard.press('Enter');
    const result = await download;
    expect(result.suggestedFilename()).toBe('forms-merged.pdf');
    const pdf = await PDFDocument.load(await readFile((await result.path())!));
    expect(pdf.getPageCount()).toBe(2);
    expect(
      pdf.getForm().getTextField('synthetic').acroField.getWidgets(),
    ).toHaveLength(1);
    await button(page, t.composition.clear).click();
    await expect(page.locator('canvas')).toHaveCount(0);
  }
});
test('Split custom ranges into a Unicode ZIP with exact output counts and rotations', async ({
  page,
}) => {
  await openTool(page, 'Split', ['mixed.pdf']);
  await page.getByLabel('Custom ranges', { exact: true }).fill('1-2, 3+5');
  await page.getByLabel('Output filename', { exact: true }).fill('報告서.pdf');
  await expect(
    page.getByRole('heading', { name: 'Output files (2)', exact: true }),
  ).toBeVisible();
  const output = await save(page, 'Save split files'),
    files = unzip(output.path);
  expect(output.name).toBe('報告서-split.zip');
  expect(files.map((f) => f.name)).toEqual([
    '報告서-001.pdf',
    '報告서-002.pdf',
  ]);
  const docs = await Promise.all(files.map((f) => PDFDocument.load(f.bytes)));
  expect(docs.map((pdf) => pdf.getPageCount())).toEqual([2, 2]);
  expect(
    docs[1]!.getPages().map((p) => [p.getWidth(), p.getRotation().angle]),
  ).toEqual([
    [420, 90],
    [300, 270],
  ]);
});
test('Split every N and per-page outputs; invalid ranges prevent save', async ({
  page,
}) => {
  await openTool(page, 'Split', ['pages-12.pdf']);
  await page.getByLabel('Split method', { exact: true }).selectOption('every');
  await page.getByLabel('Pages per file', { exact: true }).fill('5');
  let result = await save(page, 'Save split files');
  expect(
    await Promise.all(
      unzip(result.path).map(async (file) =>
        (await PDFDocument.load(file.bytes)).getPageCount(),
      ),
    ),
  ).toEqual([5, 5, 2]);
  await page.getByLabel('Split method', { exact: true }).selectOption('page');
  result = await save(page, 'Save split files');
  expect(unzip(result.path)).toHaveLength(12);
  await page.getByLabel('Split method', { exact: true }).selectOption('ranges');
  await page.getByLabel('Custom ranges', { exact: true }).fill('13-14');
  await expect(button(page, 'Save split files')).toBeDisabled();
  await expect(page.getByRole('alert')).toContainText('Check the ranges');
});
test('Unsaved tool switch can cancel/discard, and selection plus narrow layout works', async ({
  page,
}) => {
  await openTool(page, 'Split', ['pages-12.pdf']);
  await button(page, 'Merge').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Cancel', exact: true })
    .click();
  await page
    .getByLabel('Split method', { exact: true })
    .selectOption('selected');
  await page.getByRole('checkbox', { name: 'Pages 1', exact: true }).check();
  await page
    .getByRole('checkbox', { name: 'Pages 3', exact: true })
    .click({ modifiers: ['Shift'] });
  await expect(
    page.getByText('3 pages selected', { exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  const output = await save(page, 'Save split files');
  expect((await PDFDocument.load(output.bytes)).getPageCount()).toBe(3);
  await button(page, 'Merge').click();
  await expect(button(page, 'Open PDFs')).toBeVisible();
});
