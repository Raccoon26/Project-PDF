import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  degrees,
} from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import fontkit from '@pdf-lib/fontkit';
import { selectLocalFiles } from './file-selection';

const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
const key = PDFName.of;
const note = '日本語メモ\n한국어 주석\nEnglish <script>plain text</script>';
async function fixture() {
  const pdf = await PDFDocument.create();
  const first = pdf.addPage([340, 390]);
  first.drawText('First selectable line', { x: 40, y: 320, size: 16 });
  first.drawText('Second selectable line', { x: 40, y: 290, size: 16 });
  first.drawText('Unselected right column', { x: 210, y: 290, size: 9 });
  const second = pdf.addPage([340, 390]);
  second.setMediaBox(-20, 10, 350, 390);
  second.setCropBox(-10, 25, 330, 350);
  second.setRotation(degrees(90));
  second.node.set(key('UserUnit'), PDFNumber.of(1.25));
  second.drawText('Rotated selection', { x: 55, y: 180, size: 15 });
  return Buffer.from(await pdf.save());
}
async function load(page: Page, buffer: Buffer) {
  await expect(page.locator('input[type=file]')).toBeEnabled();
  await selectLocalFiles(page.locator('input[type=file]'), {
    name: 'annotations-fixture.pdf',
    mimeType: 'application/pdf',
    buffer,
  });
  await expect(button(page, 'Save a copy')).toBeEnabled();
  await expect(
    page.locator('.pdf-page[data-page="1"] .text-clip'),
  ).toHaveAttribute('data-text-state', 'ready');
}
async function selectText(page: Page, start: string, end = start) {
  await page.evaluate(
    ({ start, end }) => {
      const spans = [...document.querySelectorAll('.pdf-page .textLayer span')];
      const from = spans.find((span) => span.textContent === start)?.firstChild;
      const to = spans.find((span) => span.textContent === end)?.firstChild;
      if (!from || !to) throw new Error('Missing PDF.js text spans');
      const range = document.createRange();
      range.setStart(from, 0);
      range.setEnd(to, to.textContent!.length);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
    },
    { start, end },
  );
}
async function save(page: Page, output: string) {
  const pending = page.waitForEvent('download');
  await button(page, 'Save a copy').click();
  await (await pending).saveAs(output);
  await expect(button(page, 'Save a copy')).toBeEnabled();
  execFileSync('qpdf', ['--check', output]);
  return readFile(output);
}

test('creates, saves, independently renders and re-edits all five annotation types', async ({
  page,
}, info) => {
  await page.goto('/en/');
  await load(page, await fixture());
  await button(page, 'Annotations').click();
  const inspector = page.getByRole('region', { name: 'Annotations' });
  const listing = inspector.getByRole('list', { name: 'Annotation list' });
  await selectText(page, 'First selectable line', 'Second selectable line');
  await button(page, 'Highlight').first().click();
  await expect(listing.getByRole('listitem')).toHaveCount(1);
  await selectText(page, 'Second selectable line');
  await button(page, 'Underline').first().click();
  await expect(listing.getByRole('listitem')).toHaveCount(2);
  await selectText(page, 'First selectable line');
  await button(page, 'Strikeout').first().click();
  await expect(listing.getByRole('listitem')).toHaveCount(3);
  const paper = page.locator('.pdf-page[data-page="1"]');
  await button(page, 'Freehand ink').click();
  const overlay = paper.locator('svg.annotation-surface');
  const rect = (await overlay.boundingBox())!;
  await page.mouse.move(rect.x + 70, rect.y + 175);
  await page.mouse.down();
  await page.mouse.move(rect.x + 140, rect.y + 200, { steps: 9 });
  await page.mouse.up();
  await expect(listing.getByRole('listitem')).toHaveCount(4);
  await button(page, 'Add note').click();
  await overlay.click({ position: { x: 100, y: 240 } });
  await inspector.getByLabel('Note text', { exact: true }).fill(note);
  await button(page, 'Apply annotation changes').click();
  await expect(listing.getByRole('listitem')).toHaveCount(5);
  await button(page, 'Undo').click();
  await expect(inspector.getByLabel('Note text', { exact: true })).toHaveValue(
    '',
  );
  await button(page, 'Redo').click();
  await expect(inspector.getByLabel('Note text', { exact: true })).toHaveValue(
    note,
  );
  const output = info.outputPath('annotations.pdf');
  const bytes = await save(page, output);
  const doc = getDocument({ data: new Uint8Array(bytes), verbosity: 0 });
  try {
    const document = await doc.promise;
    const first = await document.getPage(1);
    const annotations = await first.getAnnotations();
    expect(annotations.map((a) => a.subtype)).toEqual([
      'Highlight',
      'Underline',
      'StrikeOut',
      'Ink',
      'Text',
    ]);
    expect(annotations[0]!.quadPoints).toHaveLength(16);
    expect(annotations[4]!.contentsObj.str).toBe(note);
    expect(annotations.every((a) => a.hasAppearance)).toBe(true);
  } finally {
    await doc.destroy();
  }
  const png = info.outputPath('annotations-render');
  execFileSync('pdftoppm', [
    '-f',
    '1',
    '-l',
    '1',
    '-r',
    '96',
    '-png',
    '-singlefile',
    output,
    png,
  ]);
  expect((await readFile(`${png}.png`)).byteLength).toBeGreaterThan(1500);
  expect(
    execFileSync('pdftotext', [output, '-'], { encoding: 'utf8' }),
  ).toContain('First selectable line');

  await load(page, bytes);
  await button(page, 'Annotations').click();
  await expect(listing.getByRole('listitem')).toHaveCount(5);
  await listing.getByRole('button', { name: /Page 1 · Note/ }).click();
  await expect(inspector.getByLabel('Note text', { exact: true })).toHaveValue(
    note,
  );
  await inspector
    .getByLabel('Note text', { exact: true })
    .fill('Edited 다시 日本語');
  await button(page, 'Apply annotation changes').click();
  await listing.getByRole('button', { name: /Page 1 · Ink/ }).click();
  await button(page, 'Delete annotation').click();
  await expect(listing.getByRole('listitem')).toHaveCount(4);
  const changed = await PDFDocument.load(
    await save(page, info.outputPath('annotations-edited.pdf')),
  );
  const entries = changed.getPage(0).node.lookup(key('Annots'), PDFArray);
  expect(entries.size()).toBe(4);
  expect(
    entries
      .lookup(3, PDFDict)
      .lookup(key('Contents'), PDFHexString)
      .decodeText(),
  ).toBe('Edited 다시 日本語');
});

test('maps a selected PDF.js text span on a rotated page with CropBox, nonzero origin and UserUnit', async ({
  page,
}, info) => {
  await page.goto('/en/');
  await load(page, await fixture());
  await page.getByRole('button', { name: 'Last page', exact: true }).click();
  await expect(
    page.locator('.pdf-page[data-page="2"] .text-clip'),
  ).toHaveAttribute('data-text-state', 'ready');
  await button(page, 'Annotations').click();
  await selectText(page, 'Rotated selection');
  await button(page, 'Highlight').first().click();
  const pdf = await PDFDocument.load(
    await save(page, info.outputPath('rotated-highlight.pdf')),
  );
  expect(
    pdf.getPage(0).node.lookupMaybe(key('Annots'), PDFArray)?.size() ?? 0,
  ).toBe(0);
  const mark = pdf
    .getPage(1)
    .node.lookup(key('Annots'), PDFArray)
    .lookup(0, PDFDict);
  const [x0, y0, x1, y1] = mark
    .lookup(key('Rect'), PDFArray)
    .asArray()
    .map((n) => Number(n.toString()));
  expect(x0).toBeCloseTo(55, 0);
  expect(y0).toBeGreaterThan(169);
  expect(y1).toBeLessThan(201);
  expect(x1! - x0!).toBeGreaterThan(90);
});

test('bounds cross-page ranges, cancels touch ink and accepts CJK composition on a narrow screen', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    ...(baseURL ? { baseURL } : {}),
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  try {
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await page.goto('/en/');
    await load(page, await fixture());
    await button(page, 'Annotations').click();
    const panel = page.getByRole('region', { name: 'Annotations' });
    const paper = page.locator('.pdf-page[data-page="1"]');
    await expect(
      page.locator('.pdf-page[data-page="2"] .text-clip'),
    ).toHaveAttribute('data-text-state', 'ready');
    await selectText(page, 'First selectable line', 'Rotated selection');
    await panel.getByRole('button', { name: 'Highlight', exact: true }).click();
    await expect(panel.getByRole('alert')).toHaveText(
      'Select text on one page at a time.',
    );
    await button(page, 'Freehand ink').click();
    const bounds = (await paper.locator('.annotation-surface').boundingBox())!;
    const x = bounds.x + 72,
      y = bounds.y + 85;
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y }],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + 25, y: y + 10 }],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchCancel',
      touchPoints: [],
    });
    await expect(paper.locator('.annotation-mark')).toHaveCount(0);
    await page.touchscreen.tap(x, y);
    await expect(paper.locator('.annotation-mark')).toHaveCount(1);
    await button(page, 'Add note').click();
    await page.touchscreen.tap(x + 55, y + 25);
    const editor = panel.getByRole('textbox', { name: 'Note text' });
    await editor.focus();
    await cdp.send('Input.imeSetComposition', {
      text: 'にほんご',
      selectionStart: 4,
      selectionEnd: 4,
    });
    await cdp.send('Input.insertText', { text: '日本語' });
    await editor.press('End');
    await cdp.send('Input.imeSetComposition', {
      text: '한글',
      selectionStart: 2,
      selectionEnd: 2,
    });
    await cdp.send('Input.insertText', { text: '한국어' });
    await expect(editor).toHaveValue('日本語한국어');
    await button(page, 'Apply annotation changes').click();
    await expect(
      panel
        .getByRole('list', { name: 'Annotation list' })
        .getByRole('listitem'),
    ).toHaveCount(2);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
  } finally {
    await context.close();
  }
});

test('selects mixed CJK and Latin glyphs under all four page rotations', async ({
  page,
}, info) => {
  const source = await PDFDocument.create();
  source.registerFontkit(fontkit);
  const font = await source.embedFont(
    await readFile('assets/fonts/NotoSansCJKjp-Regular.ttf'),
    { subset: true },
  );
  const phrase = '日本語 한국어 English';
  for (const rotation of [0, 90, 180, 270]) {
    const item = source.addPage([320, 320]);
    item.setRotation(degrees(rotation));
    item.drawText(phrase, {
      x: 65,
      y: 150,
      size: 12,
      font,
      rotate: degrees(17),
    });
  }
  await page.goto('/en/');
  await load(page, Buffer.from(await source.save()));
  await button(page, 'Annotations').click();
  const panel = page.getByRole('region', { name: 'Annotations' });
  for (let i = 1; i <= 4; i++) {
    const text = page.locator(`.pdf-page[data-page="${i}"] .textLayer`);
    const field = page.locator('.page-form input');
    await field.fill(String(i));
    await field.press('Enter');
    await expect(text).toContainText(phrase);
    await text.evaluate((root) => {
      const range = document.createRange();
      range.selectNodeContents(root);
      const selection = getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
    });
    await panel.getByRole('button', { name: 'Underline', exact: true }).click();
    await expect(panel.getByRole('listitem')).toHaveCount(i);
  }
  const pdf = await PDFDocument.load(
    await save(page, info.outputPath('mixed-rotated-annotations.pdf')),
  );
  for (const markPage of pdf.getPages()) {
    const mark = markPage.node
      .lookup(key('Annots'), PDFArray)
      .lookup(0, PDFDict);
    const points = mark
      .lookup(key('QuadPoints'), PDFArray)
      .asArray()
      .map((n) => Number(n.toString()));
    const angle =
      (Math.atan2(points[3]! - points[1]!, points[2]! - points[0]!) * 180) /
      Math.PI;
    expect(angle).toBeCloseTo(17, 0);
  }
});

test('marks a vertical CID text run and an invisible OCR-like text layer without rewriting text', async ({
  page,
}, info) => {
  const source = await PDFDocument.create();
  source.registerFontkit(fontkit);
  const font = await source.embedFont(
    await readFile('assets/fonts/NotoSansCJKjp-Regular.ttf'),
    { subset: true },
  );
  const first = source.addPage([320, 360]);
  first.drawText('縦書き', { x: 170, y: 260, font, size: 24 });
  const ocrPage = source.addPage([320, 360]);
  ocrPage.drawRectangle({
    x: 20,
    y: 200,
    width: 280,
    height: 70,
    opacity: 0.2,
  });
  ocrPage.drawText('Invisible OCR transcript', {
    x: 40,
    y: 230,
    size: 16,
    opacity: 0,
  });
  const encoded = await PDFDocument.load(await source.save());
  encoded.context
    .lookup(font.ref, PDFDict)
    .set(key('Encoding'), key('Identity-V'));
  await page.goto('/en/');
  await load(page, Buffer.from(await encoded.save()));
  await button(page, 'Annotations').click();
  const panel = page.getByRole('region', { name: 'Annotations' });
  await selectText(page, '縦書き');
  await panel.getByRole('button', { name: 'Highlight', exact: true }).click();
  await expect(panel.getByRole('listitem')).toHaveCount(1);
  await button(page, 'Last page').click();
  const layer = page.locator('.pdf-page[data-page="2"] .textLayer');
  await expect(layer).toContainText('Invisible OCR transcript');
  await selectText(page, 'Invisible OCR transcript');
  await panel.getByRole('button', { name: 'Underline', exact: true }).click();
  await expect(panel.getByRole('listitem')).toHaveCount(2);
  const output = await save(
    page,
    info.outputPath('vertical-and-ocr-layer.pdf'),
  );
  const exported = await PDFDocument.load(output);
  const vertical = exported
    .getPage(0)
    .node.lookup(key('Annots'), PDFArray)
    .lookup(0, PDFDict);
  const [x0, y0, x1, y1] = vertical
    .lookup(key('QuadPoints'), PDFArray)
    .asArray()
    .map((v) => Number(v.toString()));
  expect(x1).toBeCloseTo(x0!, 0);
  expect(Math.abs(y1! - y0!)).toBeGreaterThan(35);
  expect(
    execFileSync(
      'pdftotext',
      [info.outputPath('vertical-and-ocr-layer.pdf'), '-'],
      { encoding: 'utf8' },
    ),
  ).toContain('Invisible OCR transcript');
});
