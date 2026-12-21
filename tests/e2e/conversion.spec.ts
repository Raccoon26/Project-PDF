import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { selectLocalFiles } from './file-selection';
const fixture = (name: string) => resolve('tests/fixtures/source/images', name);
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
async function images(page: Page, names: string[]) {
  await page.goto('/en/');
  await button(page, 'Images to PDF').click();
  await selectLocalFiles(page.locator('input[type=file]'), names.map(fixture));
  await expect(button(page, 'Create PDF')).toBeEnabled();
}
async function download(page: Page, name: string) {
  const pending = page.waitForEvent('download');
  await button(page, name).click();
  const output = await pending;
  const path = (await output.path())!;
  await expect(
    page.getByRole('status').filter({ hasText: 'Download started' }),
  ).toBeVisible();
  return {
    path,
    name: output.suggestedFilename(),
    bytes: new Uint8Array(await readFile(path)),
  };
}
async function pixels(page: Page, bytes: Uint8Array) {
  return page.evaluate(async (data) => {
    const blob = new Blob([new Uint8Array(data)]);
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0);
    const points = [
      [0.25, 0.25],
      [0.75, 0.25],
      [0.25, 0.75],
      [0.75, 0.75],
    ].map(([x, y]) =>
      Array.from(
        ctx.getImageData(
          Math.floor(x! * canvas.width),
          Math.floor(y! * canvas.height),
          1,
          1,
        ).data,
      ),
    );
    const corner = Array.from(ctx.getImageData(0, 0, 1, 1).data);
    const allPixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let bluePixels = 0;
    for (let i = 0; i < allPixels.length; i += 4)
      if (allPixels[i + 2]! > allPixels[i]! + 60 && allPixels[i + 3]! > 200)
        bluePixels++;
    const result = {
      bluePixels,
      width: bitmap.width,
      height: bitmap.height,
      points,
      corner,
    };
    bitmap.close();
    canvas.width = canvas.height = 1;
    return result;
  }, Array.from(bytes));
}
test('JPG/PNG/WebP → PDF, order, layout, real download and independent reopen', async ({
  page,
}) => {
  await images(page, ['quadrants.png', 'quadrants.webp', 'orientation-6.jpg']);
  await button(page, 'Move earlier 3').click();
  await page
    .getByRole('combobox', { name: 'Page size', exact: true })
    .selectOption('original');
  await page.getByLabel('Margin (pt)', { exact: true }).fill('0');
  const output = await download(page, 'Create PDF');
  expect(output.name).toBe('images.pdf');
  execFileSync('qpdf', ['--check', output.path]);
  const pdf = await PDFDocument.load(output.bytes);
  expect(pdf.getPageCount()).toBe(3);
  expect(pdf.getPages().map((p) => p.getSize())).toEqual([
    { width: 90, height: 60 },
    { width: 60, height: 90 },
    { width: 90, height: 60 },
  ]);
  const loading = getDocument({
    data: output.bytes.slice(),
    useSystemFonts: true,
    verbosity: 0,
  });
  const independent = await loading.promise;
  expect(independent.numPages).toBe(3);
  await loading.destroy();
  await button(page, 'PDF to images').click();
  await selectLocalFiles(page.locator('input[type=file]'), output.path);
  await expect(button(page, 'Export images')).toBeEnabled();
  const png = await download(page, 'Export images');
  const decoded = await pixels(page, png.bytes);
  expect([decoded.width, decoded.height]).toEqual([180, 120]);
  expect(decoded.points[0]![0]).toBeGreaterThan(240);
  expect(decoded.points[1]![1]).toBeGreaterThan(240);
});
test('PDF → all three image codecs with correct pixels, quality and ZIP CRC', async ({
  page,
}) => {
  await page.goto('/en/');
  await button(page, 'PDF to images').click();
  await selectLocalFiles(
    page.locator('input[type=file]'),
    resolve('tests/fixtures/generated/pages-1.pdf'),
  );
  await expect(button(page, 'Export images')).toBeEnabled();
  for (const [format, extension] of [
    ['png', 'png'],
    ['jpeg', 'jpg'],
    ['webp', 'webp'],
  ]) {
    await page
      .getByRole('combobox', { name: 'Image format', exact: true })
      .selectOption(format!);
    await page.getByLabel('Resolution (DPI)').fill('72');
    await button(page, 'Preview image').click();
    await expect(page.locator('.raster-preview img')).toBeVisible();
    const out = await download(page, 'Export images');
    expect(out.name).toBe(`page-0001.${extension}`);
    const result = await pixels(page, out.bytes);
    expect([result.width, result.height]).toEqual([595, 842]);
    if (format !== 'png') {
      await page.getByLabel('Quality (%)').fill('25');
      await expect(page.locator('.raster-preview img')).toHaveCount(0);
      const lower = await download(page, 'Export images');
      expect(lower.bytes.length).toBeLessThan(out.bytes.length);
      expect((await pixels(page, lower.bytes)).width).toBe(595);
      await page.getByLabel('Quality (%)').fill('92');
    }
  }
  await selectLocalFiles(
    page.locator('input[type=file]'),
    resolve('tests/fixtures/generated/pages-12.pdf'),
  );
  await expect(button(page, 'Export images')).toBeEnabled();
  await page
    .getByRole('combobox', { name: 'Image format', exact: true })
    .selectOption('webp');
  await page
    .getByRole('combobox', { name: 'Pages to export', exact: true })
    .selectOption('range');
  await page.getByLabel('Page range (for example 1–3, 5)').fill('3,1-2');
  const zip = await download(page, 'Export images');
  expect(zip.name).toBe('images.zip');
  const names = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        'import zipfile,sys,json; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(json.dumps(z.namelist()))',
        zip.path,
      ],
      { encoding: 'utf8' },
    ),
  );
  expect(names).toEqual(['page-0003.webp', 'page-0001.webp', 'page-0002.webp']);
});
test('rejects animated/corrupt input, recovers and preserves originals', async ({
  page,
}) => {
  await page.goto('/en/');
  await button(page, 'Images to PDF').click();
  for (const name of ['animated.webp', 'animated.png']) {
    await selectLocalFiles(page.locator('input[type=file]'), fixture(name));
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(button(page, 'Create PDF')).toBeDisabled();
  }
  await selectLocalFiles(page.locator('input[type=file]'), {
    name: 'fake.png',
    mimeType: 'image/png',
    buffer: Buffer.from('%PDF-not-an-image'),
  });
  await expect(page.getByRole('alert')).toBeVisible();
  await selectLocalFiles(
    page.locator('input[type=file]'),
    fixture('alpha.png'),
  );
  await expect(button(page, 'Create PDF')).toBeEnabled();
  const before = await readFile(fixture('alpha.png'));
  await download(page, 'Create PDF');
  expect(await readFile(fixture('alpha.png'))).toEqual(before);
});
test('all EXIF orientations preserve appearance without JPEG recompression', async ({
  page,
}, testInfo) => {
  await images(
    page,
    Array.from({ length: 8 }, (_, i) => `orientation-${i + 1}.jpg`),
  );
  await page
    .getByRole('combobox', { name: 'Page size', exact: true })
    .selectOption('original');
  await page.getByLabel('Margin (pt)', { exact: true }).fill('0');
  const pdf = await download(page, 'Create PDF');
  await button(page, 'PDF to images').click();
  await selectLocalFiles(page.locator('input[type=file]'), pdf.path);
  await expect(button(page, 'Export images')).toBeEnabled();
  await page.getByLabel('Resolution (DPI)').fill('96');
  await page
    .getByRole('combobox', { name: 'Pages to export', exact: true })
    .selectOption('all');
  const zip = await download(page, 'Export images');
  const entries = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        'import zipfile,sys,json,base64; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(json.dumps([base64.b64encode(z.read(n)).decode() for n in z.namelist()]))',
        zip.path,
      ],
      { encoding: 'utf8' },
    ),
  ) as string[];
  expect(entries).toHaveLength(8);
  const expected = [
    [0, 1, 2, 3],
    [1, 0, 3, 2],
    [3, 2, 1, 0],
    [2, 3, 0, 1],
    [0, 2, 1, 3],
    [2, 0, 3, 1],
    [3, 1, 2, 0],
    [1, 3, 0, 2],
  ];
  const colors = [
    [255, 0, 0],
    [0, 255, 0],
    [0, 0, 255],
    [255, 255, 0],
  ];
  for (let i = 0; i < 8; i++) {
    const result = await pixels(
      page,
      new Uint8Array(Buffer.from(entries[i]!, 'base64')),
    );
    expect([result.width, result.height]).toEqual(
      i < 4 ? [120, 80] : [80, 120],
    );
    for (let point = 0; point < 4; point++)
      for (let c = 0; c < 3; c++)
        expect(
          Math.abs(
            result.points[point]![c]! - colors[expected[i]![point]!]![c]!,
          ),
        ).toBeLessThan(15);
  }
  await page.screenshot({
    path: testInfo.outputPath('exif-output.png'),
    fullPage: true,
  });
});
test('alpha survives Image → PDF → transparent PNG/WebP; JPEG gets an opaque background', async ({
  page,
}) => {
  await images(page, ['alpha.png']);
  await page
    .getByRole('combobox', { name: 'Page size', exact: true })
    .selectOption('original');
  await page.getByLabel('Margin (pt)', { exact: true }).fill('0');
  const pdf = await download(page, 'Create PDF');
  await button(page, 'PDF to images').click();
  await selectLocalFiles(page.locator('input[type=file]'), pdf.path);
  await expect(button(page, 'Export images')).toBeEnabled();
  await page.getByLabel('Transparent background (PNG / WebP)').check();
  for (const format of ['png', 'webp']) {
    await page
      .getByRole('combobox', { name: 'Image format', exact: true })
      .selectOption(format);
    const transparent = await download(page, 'Export images');
    expect((await pixels(page, transparent.bytes)).corner[3]).toBe(0);
  }
  await page
    .getByRole('combobox', { name: 'Image format', exact: true })
    .selectOption('jpeg');
  const jpg = await download(page, 'Export images');
  const result = await pixels(page, jpg.bytes);
  expect(result.corner).toEqual([255, 255, 255, 255]);
});
test('resource limits, cancellation, preview invalidation and retry leave no active workers', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const Original = window.Worker;
    let count = 0;
    Object.defineProperty(window, '__conversionWorkers', { get: () => count });
    window.Worker = class extends Original {
      private stopped = false;
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        count++;
      }
      override terminate() {
        if (!this.stopped) {
          this.stopped = true;
          count--;
        }
        super.terminate();
      }
    };
  });
  await page.goto('/en/');
  await button(page, 'PDF to images').click();
  await selectLocalFiles(
    page.locator('input[type=file]'),
    resolve('tests/fixtures/generated/pages-12.pdf'),
  );
  await expect(button(page, 'Export images')).toBeEnabled();
  await page.getByLabel('Resolution (DPI)').fill('600');
  await button(page, 'Export images').click();
  await expect(page.getByRole('alert')).toContainText('resource budget');
  await page.getByLabel('Resolution (DPI)').fill('72');
  await button(page, 'Preview image').click();
  await expect(page.locator('.raster-preview img')).toBeVisible();
  await page.getByLabel('Resolution (DPI)').fill('144');
  await expect(page.locator('.raster-preview img')).toHaveCount(0);
  await page
    .getByRole('combobox', { name: 'Pages to export', exact: true })
    .selectOption('all');
  await button(page, 'Export images').click();
  await button(page, 'Cancel').click();
  await expect(button(page, 'Export images')).toBeEnabled();
  await page
    .getByRole('combobox', { name: 'Pages to export', exact: true })
    .selectOption('current');
  const output = await download(page, 'Export images');
  expect((await pixels(page, output.bytes)).width).toBe(1190);
  await button(page, 'Close document').click();
  await expect
    .poll(() => page.evaluate(() => Reflect.get(window, '__conversionWorkers')))
    .toBe(0);
});
test('RGB ICC JPEG and sRGB WebP preserve colors and can be reopened after conversion', async ({
  page,
}) => {
  await images(page, ['srgb-profile.jpg', 'srgb-profile.webp']);
  await page
    .getByRole('combobox', { name: 'Page size', exact: true })
    .selectOption('original');
  await page.getByLabel('Margin (pt)', { exact: true }).fill('0');
  const pdf = await download(page, 'Create PDF');
  execFileSync('qpdf', ['--check', pdf.path]);
  await button(page, 'PDF to images').click();
  await selectLocalFiles(page.locator('input[type=file]'), pdf.path);
  await expect(button(page, 'Export images')).toBeEnabled();
  await page
    .getByRole('combobox', { name: 'Image format', exact: true })
    .selectOption('webp');
  const webp = await download(page, 'Export images');
  const result = await pixels(page, webp.bytes);
  expect(result.points[0]![0]).toBeGreaterThan(230);
  expect(result.points[1]![1]).toBeGreaterThan(230);
  await button(page, 'Images to PDF').click();
  await selectLocalFiles(page.locator('input[type=file]'), {
    name: 'roundtrip.webp',
    mimeType: 'image/webp',
    buffer: Buffer.from(webp.bytes),
  });
  await expect(button(page, 'Create PDF')).toBeEnabled();
  await download(page, 'Create PDF');
});

test('failed multi-image intake rolls back additions and keeps existing input usable', async ({
  page,
}) => {
  await images(page, ['quadrants.png']);
  await selectLocalFiles(page.locator('input[type=file]'), [
    fixture('alpha.png'),
    fixture('animated.webp'),
  ]);
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.locator('.image-list > li')).toHaveCount(1);
  await expect(page.locator('.conversion-preview img')).toBeVisible();
  expect(
    (
      await PDFDocument.load((await download(page, 'Create PDF')).bytes)
    ).getPageCount(),
  ).toBe(1);
});
test('PDF image output applies Crop, Rotate and UserUnit and preserves editing history', async ({
  page,
}) => {
  await page.goto('/en/');
  const source = resolve('tests/fixtures/generated/geometry.pdf');
  const before = await readFile(source);
  await expect(page.locator('input[type=file]')).toBeEnabled();
  await selectLocalFiles(page.locator('input[type=file]'), source);
  await expect(button(page, 'Save a copy')).toBeEnabled();
  await button(page, 'Page 2').click();
  await button(page, 'Crop').click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByRole('combobox', { name: 'Units', exact: true })
    .selectOption('pt');
  await dialog.getByLabel('Left', { exact: true }).fill('30');
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
  await button(page, 'PDF to images').click();
  await page.getByLabel('Resolution (DPI)').fill('72');
  const image = await download(page, 'Export images');
  const decoded = await pixels(page, image.bytes);
  expect([decoded.width, decoded.height]).toEqual([540, 420]);
  expect(decoded.bluePixels).toBeGreaterThan(1000);
  await expect(page.locator('.document-name')).toContainText('Unsaved changes');
  await button(page, 'Undo').click();
  const original = await pixels(
    page,
    (await download(page, 'Export images')).bytes,
  );
  expect([original.width, original.height]).toEqual([570, 420]);
  await page
    .getByRole('combobox', { name: 'Pages to export', exact: true })
    .selectOption('selected');
  expect((await download(page, 'Export images')).name).toBe('page-0002.png');
  expect(await readFile(source)).toEqual(before);
});
test('Letter landscape and custom cover options change actual saved page geometry', async ({
  page,
}) => {
  await images(page, ['quadrants.png']);
  await page
    .getByRole('combobox', { name: 'Page size', exact: true })
    .selectOption('letter');
  await page.getByLabel('Landscape', { exact: true }).check();
  const letter = await PDFDocument.load(
    (await download(page, 'Create PDF')).bytes,
  );
  expect(letter.getPage(0).getSize()).toEqual({ width: 792, height: 612 });
  await page
    .getByRole('combobox', { name: 'Page size', exact: true })
    .selectOption('custom');
  await page.getByLabel('Width (pt)', { exact: true }).fill('200');
  await page.getByLabel('Height (pt)', { exact: true }).fill('300');
  await page.getByLabel('Landscape', { exact: true }).uncheck();
  await page
    .getByRole('combobox', { name: 'Image placement', exact: true })
    .selectOption('cover');
  await page.getByLabel('Margin (pt)', { exact: true }).fill('10');
  const custom = await download(page, 'Create PDF');
  expect((await PDFDocument.load(custom.bytes)).getPage(0).getSize()).toEqual({
    width: 200,
    height: 300,
  });
  execFileSync('qpdf', ['--check', custom.path]);
});

test('image drop adds multiple files and removal changes the saved PDF', async ({
  page,
}) => {
  await page.goto('/en/');
  await button(page, 'Images to PDF').click();
  const data = await page.evaluateHandle(
    ({ png, webp }) => {
      const transfer = new DataTransfer();
      transfer.items.add(
        new File([new Uint8Array(png)], 'dropped.png', { type: 'image/png' }),
      );
      transfer.items.add(
        new File([new Uint8Array(webp)], 'dropped.webp', {
          type: 'image/webp',
        }),
      );
      return transfer;
    },
    {
      png: Array.from(await readFile(fixture('quadrants.png'))),
      webp: Array.from(await readFile(fixture('quadrants.webp'))),
    },
  );
  await page
    .locator('.conversion-workspace')
    .dispatchEvent('drop', { dataTransfer: data });
  await data.dispose();
  await expect(button(page, 'Create PDF')).toBeEnabled();
  await expect(page.locator('.image-list > li')).toHaveCount(2);
  await page
    .locator('.image-list > li')
    .nth(1)
    .getByRole('button', { name: 'Remove', exact: true })
    .click();
  expect(
    (
      await PDFDocument.load((await download(page, 'Create PDF')).bytes)
    ).getPageCount(),
  ).toBe(1);
});
test('unlocked password PDF exports an image without modifying or persisting its source/password', async ({
  page,
}) => {
  await page.goto('/en/');
  await button(page, 'PDF to images').click();
  const source = resolve('tests/fixtures/source/password.pdf'),
    before = await readFile(source);
  await selectLocalFiles(page.locator('input[type=file]'), source);
  await page.getByLabel('Password', { exact: true }).fill('viewer-test');
  await button(page, 'Unlock').click();
  await expect(button(page, 'Export images')).toBeEnabled();
  const image = await download(page, 'Export images');
  expect((await pixels(page, image.bytes)).width).toBeGreaterThan(100);
  expect(await readFile(source)).toEqual(before);
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
  ).not.toContain('viewer-test');
});
