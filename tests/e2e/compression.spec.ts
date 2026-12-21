import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import {
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFString,
  PDFRawStream,
} from 'pdf-lib';
import { messages } from '@pdf/i18n';
import { compressionFixture } from '../fixtures/compression-fixture';
import { selectLocalFiles } from './file-selection';

const control = (page: Page, id: string) =>
  page.locator(`[data-control="${id}"]`);
const key = PDFName.of;

test('lossless compression saves a real PDF with identical Poppler rendering and survives reopening', async ({
  page,
}, info) => {
  const outbound: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.hostname !== '127.0.0.1')
      outbound.push(url.origin);
  });
  await page.goto('/en/pdf/compress/');
  await expect(page).toHaveTitle('Compress PDF · PDFNeko');
  const bytes = Buffer.from(await compressionFixture(420, 330));
  const fixture = info.outputPath('fixture.pdf');
  const original = info.outputPath('uncompressed.pdf');
  const result = info.outputPath('optimized.pdf');
  await writeFile(fixture, bytes);
  execFileSync('qpdf', [
    '--linearize',
    '--stream-data=preserve',
    fixture,
    original,
  ]);
  execFileSync('qpdf', ['--check-linearization', original]);
  await expect(control(page, 'compression.open')).toBeEnabled();
  await selectLocalFiles(control(page, 'compression.file'), original);
  await expect(control(page, 'compression.analysis')).toContainText(
    'Matching resources',
  );
  await control(page, 'compression.start').press('Enter');
  await expect(control(page, 'compression.result')).toContainText(
    'Verified compressed PDF',
  );
  await control(page, 'compression.exclusions').press('Enter');
  await expect(control(page, 'compression.result')).toContainText(
    'Original image retained',
  );
  await control(page, 'compression.after').click();
  await expect(
    control(page, 'compression.preview').locator('canvas'),
  ).toHaveAttribute('data-render-state', 'ready');
  await control(page, 'compression.next').press('Space');
  await control(page, 'compression.zoom-in').click();
  const pending = page.waitForEvent('download');
  await control(page, 'compression.save').click();
  await (await pending).saveAs(result);
  execFileSync('qpdf', ['--check', result]);
  const expectedText = execFileSync('pdftotext', [original, '-']);
  expect(execFileSync('pdftotext', [result, '-'])).toEqual(expectedText);
  for (const [file, output] of [
    [original, 'original'],
    [result, 'compressed'],
  ])
    execFileSync('pdftoppm', [
      '-png',
      '-singlefile',
      '-r',
      '72',
      file!,
      info.outputPath(output!),
    ]);
  expect(await readFile(info.outputPath('compressed.png'))).toEqual(
    await readFile(info.outputPath('original.png')),
  );
  const actual = await readFile(result);
  expect(actual.length).toBeLessThan(bytes.length / 2);
  await control(page, 'workspace.viewer').click();
  await selectLocalFiles(
    page.locator('.viewer input[type=file]').first(),
    result,
  );
  await expect(page.locator('.pdf-page canvas').first()).toBeVisible();
  await control(page, 'forms.open').click();
  await expect(control(page, 'forms.fill.text')).toHaveValue('Sample 45');
  expect(outbound).toEqual([]);
});

test('applies real lossy image settings, shows target results and saves a bounded batch', async ({
  page,
}, info) => {
  await page.goto('/en/');
  await control(page, 'workspace.compress').click();
  const bytes = Buffer.from(await compressionFixture(1200, 900, 1));
  await expect(control(page, 'compression.open')).toBeEnabled();
  await selectLocalFiles(control(page, 'compression.file'), [
    { name: 'one.pdf', mimeType: 'application/pdf', buffer: bytes },
    { name: 'two.pdf', mimeType: 'application/pdf', buffer: bytes },
  ]);
  await expect(control(page, 'compression.analysis')).toBeVisible();
  await control(page, 'compression.preset').selectOption('custom');
  await control(page, 'compression.dpi').fill('120');
  await control(page, 'compression.quality').fill('70');
  await control(page, 'compression.target').fill('1');
  await control(page, 'compression.start').click();
  await expect(control(page, 'compression.target-result')).toHaveText(
    'The target size could not be reached within these settings.',
  );
  await expect(control(page, 'compression.save-all')).toBeEnabled();
  const archive = page.waitForEvent('download');
  await control(page, 'compression.save-all').press('Enter');
  expect((await archive).suggestedFilename()).toBe('pdfneko-compressed.zip');
  const item = page.waitForEvent('download');
  await control(page, 'compression.save').click();
  const result = info.outputPath('lossy.pdf');
  await (await item).saveAs(result);
  const output = await readFile(result);
  expect(output.length).toBeLessThan(bytes.length / 4);
  execFileSync('qpdf', ['--check', result]);
  const pdf = await PDFDocument.load(output);
  const image = pdf.context
    .enumerateIndirectObjects()
    .map(([, value]) => value)
    .find(
      (value) =>
        value instanceof PDFRawStream &&
        value.dict.get(key('Subtype')) === key('Image'),
    ) as PDFRawStream;
  expect(image.dict.lookup(key('Width'), PDFNumber).asNumber()).toBeLessThan(
    1200,
  );
  expect(image.dict.get(key('Filter'))).toBe(key('DCTDecode'));
  expect(pdf.getForm().getTextField('patient.reference').getText()).toBe(
    'Sample 45',
  );
  expect(execFileSync('pdftotext', [result, '-']).toString()).toContain(
    'Persistent OCR 3051',
  );
  await control(page, 'compression.target').fill('200');
  await control(page, 'compression.start').click();
  await expect(control(page, 'compression.target-result')).toHaveText(
    'Target size reached.',
  );
});

test('hides fields on inactive layers and requires explicit inclusion in form design', async ({
  page,
}) => {
  const pdf = await PDFDocument.create();
  const sheet = pdf.addPage([440, 520]);
  const layer = pdf.context.register(
    pdf.context.obj({
      Type: 'OCG',
      Name: PDFString.of('Hidden example layer'),
    }),
  );
  pdf.catalog.set(
    key('OCProperties'),
    pdf.context.obj({ OCGs: [layer], D: { BaseState: 'ON', OFF: [layer] } }),
  );
  const open = pdf.getForm().createTextField('Visible');
  open.addToPage(sheet, { x: 60, y: 290, width: 150, height: 28 });
  const hidden = pdf.getForm().createTextField('Hidden');
  hidden.setText('Private example');
  hidden.addToPage(sheet, { x: 60, y: 360, width: 150, height: 28 });
  hidden.acroField.getWidgets()[0]!.dict.set(key('OC'), layer);
  await page.goto('/en/');
  await selectLocalFiles(page.locator('.viewer input[type=file]').first(), {
    name: 'layers.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await pdf.save()),
  });
  await control(page, 'forms.open').click();
  await expect(control(page, 'forms.fill.text')).toHaveCount(1);
  await expect(control(page, 'forms.field.select')).toHaveCount(1);
  await control(page, 'forms.mode.design').click();
  await expect(control(page, 'forms.widget.select')).toHaveCount(1);
  await control(page, 'forms.layers.show-hidden').check();
  await expect(control(page, 'forms.widget.select')).toHaveCount(2);
  await control(page, 'forms.field.select')
    .filter({ hasText: 'Hidden' })
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: 'hidden or unresolved layer' }),
  ).toBeVisible();
  await control(page, 'forms.mode.fill').click();
  await expect(control(page, 'forms.fill.text')).toHaveCount(1);
  await expect(control(page, 'forms.field.select')).toHaveCount(1);
});

test('cancels and releases an active compression worker and retries in a mixed batch', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const probe = { held: false, terminated: 0, pause: true };
    Object.assign(window, { compressionCancellation: probe });
    const NativeWorker = Worker;
    window.Worker = class extends NativeWorker {
      private readonly tracked: boolean;
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        this.tracked = String(url).includes('compression-worker');
      }
      override postMessage(
        message: { kind: string },
        transfer?: Transferable[] | StructuredSerializeOptions,
      ) {
        if (this.tracked && message.kind === 'run' && probe.pause) {
          probe.held = true;
          return;
        }
        if (Array.isArray(transfer)) super.postMessage(message, transfer);
        else super.postMessage(message, transfer);
      }
      override terminate() {
        if (this.tracked) probe.terminated++;
        super.terminate();
      }
    };
  });
  const state = () =>
    page.evaluate(() => {
      const probe = Reflect.get(window, 'compressionCancellation');
      return {
        held: probe.held as boolean,
        terminated: probe.terminated as number,
      };
    });
  await page.goto('/en/pdf/compress/');
  const pdf = Buffer.from(await compressionFixture(420, 330));
  await expect(control(page, 'compression.open')).toBeEnabled();
  const [picker] = await Promise.all([
    page.waitForEvent('filechooser'),
    control(page, 'compression.open').click(),
  ]);
  await picker.setFiles([
    { name: 'valid.pdf', mimeType: 'application/pdf', buffer: pdf },
    {
      name: 'broken.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('invalid file'),
    },
  ]);
  await expect(control(page, 'compression.analysis')).toBeVisible();
  await control(page, 'compression.start').press('Space');
  await expect.poll(async () => (await state()).held).toBe(true);
  await expect(control(page, 'compression.start')).toBeDisabled();
  await control(page, 'compression.cancel').press('Enter');
  await expect(control(page, 'compression.retry')).toBeEnabled();
  await expect.poll(async () => (await state()).terminated).toBe(1);
  await expect(control(page, 'compression.result')).toHaveCount(0);
  await page.evaluate(() => {
    Reflect.get(window, 'compressionCancellation').held = false;
  });
  await control(page, 'compression.start').click();
  await expect.poll(async () => (await state()).held).toBe(true);
  await control(page, 'compression.cancel-item').first().click();
  await expect(control(page, 'compression.retry')).toBeEnabled();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect
    .poll(async () => (await state()).terminated)
    .toBeGreaterThanOrEqual(2);
  await page.evaluate(() => {
    Reflect.get(window, 'compressionCancellation').pause = false;
  });
  await control(page, 'compression.retry').click();
  await expect(control(page, 'compression.result')).toContainText(
    'Verified compressed PDF',
  );
  await control(page, 'compression.start').click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(control(page, 'compression.save')).toBeEnabled();
  await control(page, 'compression.select')
    .filter({ hasText: 'broken.pdf' })
    .click();
  await control(page, 'compression.remove').nth(1).click();
  await expect(control(page, 'compression.select')).toHaveCount(1);
  await control(page, 'workspace.viewer').click();
  await control(page, 'compression.leave').press('Enter');
  await expect(page.locator('.viewer')).toBeVisible();
});

test('checks compression controls across locales and window sizes before a keyboard save', async ({
  page,
}, info) => {
  const sizes = [
    [390, 844],
    [683, 384],
    [1024, 768],
    [1280, 720],
    [1366, 768],
    [1920, 1080],
  ];
  const locales = ['ja', 'ko', 'en'] as const;
  for (const [index, [width, height]] of sizes.entries()) {
    const locale = locales[index % locales.length]!;
    await page.setViewportSize({ width: width!, height: height! });
    await page.goto(`/${locale}/pdf/compress/`);
    await expect(control(page, 'compression.open')).toHaveAccessibleName(
      messages[locale].compression.open,
    );
    await expect(control(page, 'compression.start')).toHaveAccessibleName(
      messages[locale].compression.start,
    );
    expect(
      await page
        .locator('.compression-workspace')
        .evaluate((element) => element.scrollWidth),
    ).toBeLessThanOrEqual(width!);
    await page.screenshot({
      path: info.outputPath(`compression-${width}-${locale}.png`),
    });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/en/pdf/compress/');
  const bytes = Buffer.from(await compressionFixture(420, 330));
  await expect(control(page, 'compression.open')).toBeEnabled();
  await selectLocalFiles(control(page, 'compression.file'), {
    name: 'preview.pdf',
    mimeType: 'application/pdf',
    buffer: bytes,
  });
  await expect(control(page, 'compression.analysis')).toBeVisible();
  await control(page, 'compression.advanced').press('Enter');
  await expect(control(page, 'compression.target')).toBeVisible();
  await control(page, 'compression.preset').selectOption('custom');
  await control(page, 'compression.color').selectOption('gray');
  await control(page, 'compression.jpeg').uncheck();
  await control(page, 'compression.optimize').uncheck();
  await control(page, 'compression.target').fill('128');
  await control(page, 'compression.min-quality').fill('65');
  await control(page, 'compression.start').press('Enter');
  await expect(control(page, 'compression.result')).toContainText(
    'Verified compressed PDF',
  );
  await control(page, 'compression.next').click();
  await control(page, 'compression.previous').press('Space');
  await control(page, 'compression.zoom-out').click();
  await control(page, 'compression.after').click();
  await expect(
    control(page, 'compression.preview').locator('canvas'),
  ).toHaveAttribute('data-render-state', 'ready');
  await control(page, 'compression.before').press('Enter');
  await expect(control(page, 'compression.before')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await control(page, 'workspace.switch').selectOption('viewer');
  await expect(control(page, 'compression.leave')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(control(page, 'compression.save')).toBeEnabled();
  const saved = page.waitForEvent('download');
  await control(page, 'compression.save').press('Enter');
  const pdf = await saved;
  const actual = await PDFDocument.load(await readFile((await pdf.path())!));
  expect(
    actual.context
      .enumerateIndirectObjects()
      .some(
        ([, item]) =>
          item instanceof PDFRawStream &&
          item.dict.lookup(key('Subtype')) === key('Image') &&
          item.dict.lookup(key('ColorSpace')) === key('DeviceGray'),
      ),
  ).toBe(true);
  await control(page, 'compression.reset').click();
  await expect(control(page, 'compression.result')).toHaveCount(0);
});

test.describe('high DPI compression preview', () => {
  test.use({
    viewport: { width: 683, height: 384 },
    deviceScaleFactor: 2,
    hasTouch: true,
    forcedColors: 'active',
    reducedMotion: 'reduce',
  });

  test('keeps the same display size before and after compression and applies zoom in CSS pixels', async ({
    page,
  }, info) => {
    await page.goto('/ko/pdf/compress/');
    const fixture = Buffer.from(await compressionFixture(420, 330));
    const [picker] = await Promise.all([
      page.waitForEvent('filechooser'),
      control(page, 'compression.open').tap(),
    ]);
    await picker.setFiles({
      name: 'preview.pdf',
      mimeType: 'application/pdf',
      buffer: fixture,
    });
    const canvas = control(page, 'compression.preview').locator('canvas');
    async function geometry() {
      await expect(canvas).toHaveAttribute('data-render-state', 'ready');
      return canvas.evaluate((element: HTMLCanvasElement) => ({
        css: element.getBoundingClientRect().width,
        pixels: element.width,
      }));
    }
    const before = await geometry();
    await control(page, 'compression.start').press('Enter');
    await control(page, 'compression.after').tap();
    const after = await geometry();
    expect(after.css).toBeCloseTo(before.css, 1);
    expect(after.pixels / after.css).toBeCloseTo(2, 1);
    await control(page, 'compression.zoom-in').tap();
    const zoomed = await geometry();
    expect(zoomed.css / after.css).toBeCloseTo(1.25, 2);
    expect(zoomed.pixels / zoomed.css).toBeCloseTo(2, 1);
    expect(
      await page.locator('html').evaluate((element) => element.scrollWidth),
    ).toBeLessThanOrEqual(683);
    await page.screenshot({
      path: info.outputPath('compression-highdpi-ko.png'),
    });
  });
});
