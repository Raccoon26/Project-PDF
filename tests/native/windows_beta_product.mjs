import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { expect } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { betaApp } from './windows_beta_app.mjs';

const root = process.env.PDFNEKO_PROJECT_ROOT;
const executable = process.env.PDFNEKO_NATIVE_EXE;
const traces = join(
  process.env.PDFNEKO_DEV_ROOT,
  'test-output',
  'dev19-installed',
  String(Date.now()),
);
const fixture = (name) => join(root, 'tests', 'fixtures', 'generated', name);
const image = (name) =>
  join(root, 'tests', 'fixtures', 'source', 'images', name);
const sha = async (file) =>
  createHash('sha256')
    .update(await readFile(file))
    .digest('hex');

function verifyStructure(file) {
  assert.match(
    execFileSync('qpdf', ['--check', file], {
      encoding: 'utf8',
      windowsHide: true,
    }),
    /No syntax/u,
  );
}
async function output(file, verify) {
  verifyStructure(file);
  const task = getDocument({
    data: new Uint8Array(await readFile(file)),
    verbosity: 0,
  });
  try {
    await verify(await task.promise);
  } finally {
    await task.destroy();
  }
}
const verifyText = (file) =>
  execFileSync('pdftotext', ['-enc', 'UTF-8', file, '-'], {
    encoding: 'utf8',
    windowsHide: true,
  });
const pdfPageText = async (doc, index = 1) =>
  (await (await doc.getPage(index)).getTextContent()).items
    .map((item) => item.str ?? '')
    .join(' ');

function viewer({ page, button, control, dialog }) {
  const rendered = page
    .locator('.pdf-page .canvas-surface[data-render-state="ready"]')
    .first();
  const open = async (path) => {
    await dialog(control('document.open'), path);
    await expect(page.locator('.document-name')).toContainText(basename(path));
    await expect(rendered).toBeVisible();
  };
  const save = async (path) => {
    await dialog(button('Save a copy'), path);
    await expect
      .poll(async () =>
        stat(path).then(
          (file) => file.size,
          () => 0,
        ),
      )
      .toBeGreaterThan(0);
    await expect(button('Save a copy')).toBeEnabled();
  };
  const navigate = async (number) => {
    const field = page.getByRole('textbox', { name: 'Page', exact: true });
    await field.fill(String(number));
    await field.press('Enter');
    await expect(
      page
        .locator(
          '.pdf-page[data-page="' +
            number +
            '"] .canvas-surface[data-render-state="ready"]',
        )
        .first(),
    ).toBeVisible();
  };
  return { open, save, navigate };
}

const scenarios = {
  async editing(context, dir) {
    const { page, button, control, dialog } = context;
    const { open, save, navigate } = viewer(context);
    await dialog(control('document.open'));
    await expect(page.locator('.pdf-page')).toHaveCount(0);
    const input = fixture('pages-12.pdf');
    const hash = await sha(input);
    await open(input);
    const span = page
      .locator('.pdf-page[data-page="1"] .textLayer span')
      .filter({ hasText: 'Local PDF fixture' });
    await expect(span).toContainText('page 1 of 12');
    await span.evaluate((element) => {
      const selection = globalThis.getSelection();
      const range = globalThis.document.createRange();
      range.selectNodeContents(element);
      selection.removeAllRanges();
      selection.addRange(range);
    });
    assert.match(
      await page.evaluate(() => globalThis.getSelection().toString()),
      /page 1 of 12/u,
    );
    await button('Zoom in').click();
    await button('Zoom out').click();
    await button('Search document').click();
    const search = page.getByRole('searchbox', { name: 'Find text' });
    await search.fill('Local PDF fixture');
    await expect(
      page.getByRole('status', { name: 'Search results' }),
    ).toContainText('Search complete');
    await search.press('Enter');
    await expect(
      page.getByRole('textbox', { name: 'Page', exact: true }),
    ).toHaveValue('2');
    await search.press('Escape');
    await navigate(12);
    await navigate(1);

    for (const name of ['srgb-profile.jpg', 'alpha.png', 'quadrants.webp']) {
      await dialog(button('Add image'), image(name));
      await expect(
        page.locator('[data-kind="image"][data-selected="true"]'),
      ).toBeVisible();
    }
    await page
      .getByRole('combobox', { name: 'Add shape', exact: true })
      .selectOption('rectangle');
    const placement = () =>
      page.locator('.pdf-page[data-page="1"] .text-placement');
    await placement().click({ position: { x: 100, y: 145 } });
    await page.getByLabel('No fill', { exact: true }).uncheck();
    await page.getByLabel('Fill color', { exact: true }).fill('#ee2200');
    await button('Apply changes').click();
    await button('Send to back').click();
    await button('Undo').click();
    await button('Redo').click();
    await button('Select PDF text').click();
    await button('Add text').click();
    await placement().click({ position: { x: 76, y: 225 } });
    await page
      .getByRole('textbox', { name: 'Text content', exact: true })
      .fill('Beta 3 日本語 한국어');
    await button('Apply text').click();
    await dialog(button('Save a copy'));
    await expect(button('Save a copy')).toBeEnabled();
    await expect(page.locator('.document-name')).toContainText(
      'Unsaved changes',
    );

    async function selectPage(number) {
      const thumbnail = button(`Page ${number}`);
      if (!(await page.locator('.thumbnail-sidebar').isVisible()))
        await button('Thumbnails').click();
      await thumbnail.click();
    }
    await selectPage(2);
    await button('Rotate right').click();
    await button('Crop').click();
    const modal = page.getByRole('dialog');
    await modal
      .getByRole('combobox', { name: 'Units', exact: true })
      .selectOption('pt');
    await modal.getByLabel('Top', { exact: true }).fill('10');
    await modal.getByRole('button', { name: 'Apply', exact: true }).click();
    await selectPage(3);
    await button('Resize page').click();
    await modal
      .getByRole('combobox', { name: 'Units', exact: true })
      .selectOption('pt');
    await modal.getByLabel('Width', { exact: true }).fill('500');
    await modal.getByLabel('Height', { exact: true }).fill('700');
    await modal.getByRole('button', { name: 'Apply', exact: true }).click();
    await selectPage(4);
    await button('Duplicate').click();
    await expect(page.locator('.page-form')).toContainText('of 13');
    await button('Undo').click();
    await expect(page.locator('.page-form')).toContainText('of 12');
    await button('Redo').click();
    await expect(page.locator('.page-form')).toContainText('of 13');
    await button('Delete').click();
    await modal.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.locator('.page-form')).toContainText('of 12');
    await selectPage(4);
    const more = page.getByText('More page actions', { exact: true });
    if (!(await button('Move to end').isVisible())) await more.click();
    await button('Move to end').click();
    if (!(await button('Extract selected').isVisible())) await more.click();
    const extracted = join(dir, 'extracted.pdf');
    await dialog(button('Extract selected'), extracted);
    await expect
      .poll(() =>
        stat(extracted).then(
          (file) => file.size,
          () => 0,
        ),
      )
      .toBeGreaterThan(0);
    await output(extracted, (pdf) => assert.equal(pdf.numPages, 1));

    await button('Close document').click();
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
    await dialog(control('document.open'), fixture('pages-1.pdf'));
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(page.locator('.document-name')).toContainText('pages-12.pdf');
    await expect(page.locator('.document-name')).toContainText(
      'Unsaved changes',
    );
    const saved = join(dir, 'edited.pdf');
    await save(saved);
    assert.equal(await sha(input), hash);
    assert.match(verifyText(saved), /Beta 3 日本語 한국어/u);
    await output(saved, async (pdf) => {
      assert.equal(pdf.numPages, 12);
      const cropped = await pdf.getPage(2);
      assert.equal(cropped.rotate, 90);
      assert.ok(
        (cropped.view[2] - cropped.view[0]) *
          (cropped.view[3] - cropped.view[1]) <
          595 * 842,
      );
      const resized = await pdf.getPage(3);
      assert.equal(resized.view[2] - resized.view[0], 500);
      assert.equal(resized.view[3] - resized.view[1], 700);
      const operators = (await (await pdf.getPage(1)).getOperatorList())
        .fnArray;
      assert.equal(
        operators.filter((op) =>
          [OPS.paintImageXObject, OPS.paintInlineImageXObject].includes(op),
        ).length,
        3,
      );
      assert.match(await pdfPageText(pdf), /Beta 3 日本語 한국어/u);
    });
    await open(saved);
    await expect(
      page.locator('.pdf-page[data-page="1"] .textLayer'),
    ).toContainText('Beta 3 日本語 한국어');
    await button('Close document').click();
    await expect(page.locator('canvas')).toHaveCount(0);
    return [
      'native picker and Save As cancellation',
      'cancelling close and replacement retained unsaved edits',
      'text selection, zoom, search and page navigation',
      'PNG, JPEG, WebP, shape, CJK text, Undo/Redo and retained source',
      'page rotate, crop, resize, duplicate, delete, reorder and extracted PDF',
      'independent PDF checks and native reopen',
    ];
  },
  async publishing(context, dir) {
    const { page, button, dialog, workspace } = context;
    const { open } = viewer(context);
    await workspace('merge');
    await dialog(button('Open PDFs'), fixture('pages-1.pdf'));
    await dialog(button('Open PDFs'), fixture('pages-12.pdf'));
    await expect(page.locator('.composition-sources li')).toHaveCount(2);
    const merged = join(dir, 'merged.pdf');
    await dialog(button('Merge and save'), merged);
    await expect(
      page.getByText('Files validated and saved.', { exact: true }),
    ).toBeVisible();
    await output(merged, (pdf) => assert.equal(pdf.numPages, 13));

    await workspace('split');
    await dialog(button('Open PDF'), merged);
    await page
      .getByRole('combobox', { name: 'Split method', exact: true })
      .selectOption('page');
    const mergedDigest = await sha(merged);
    const blocked = join(dir, 'write-denied');
    await mkdir(blocked);
    const user = execFileSync('whoami.exe', ['/user', '/fo', 'csv', '/nh'], {
      encoding: 'utf8',
      windowsHide: true,
    }).match(/S-1-[0-9-]+/u)?.[0];
    assert.ok(user);
    const acl = (...args) =>
      execFileSync('icacls.exe', [blocked, ...args], { windowsHide: true });
    acl('/deny', `*${user}:(WD,AD)`);
    try {
      await dialog(button('Save split files'), blocked);
      await expect(page.getByRole('alert')).toContainText('writable folder');
      assert.deepEqual(await readdir(blocked), []);
      assert.equal(await sha(merged), mergedDigest);
    } finally {
      acl('/remove:d', `*${user}`);
    }
    const split = join(dir, 'split');
    await mkdir(split);
    await dialog(button('Save split files'), split);
    await expect(
      page.getByText('Files validated and saved.', { exact: true }),
    ).toBeVisible({ timeout: 20000 });
    const results = (await readdir(split)).filter((name) =>
      name.endsWith('.pdf'),
    );
    assert.equal(results.length, 13);
    for (const name of results)
      await output(join(split, name), (pdf) => assert.equal(pdf.numPages, 1));

    await workspace('images');
    await dialog(button('Add images'), image('quadrants.png'));
    const raster = join(dir, 'image.pdf');
    await dialog(button('Create PDF'), raster);
    await expect(
      page.getByText('Output saved.', { exact: true }),
    ).toBeVisible();
    await output(raster, (pdf) => assert.equal(pdf.numPages, 1));
    await workspace('raster');
    await dialog(button('Choose a PDF'), raster);
    for (const [format, extension, magic] of [
      ['png', 'png', '89504e470d0a1a0a'],
      ['jpeg', 'jpg', 'ffd8ff'],
      ['webp', 'webp', '52494646'],
    ]) {
      await page
        .getByRole('combobox', { name: 'Image format', exact: true })
        .selectOption(format);
      const extracted = join(dir, 'converted.' + extension);
      await dialog(button('Export images'), extracted);
      await expect(
        page.getByText('Output saved.', { exact: true }),
      ).toBeVisible();
      const bytes = await readFile(extracted);
      assert.ok(bytes.length > 16);
      assert.ok(bytes.toString('hex', 0, magic.length / 2) === magic);
      if (format === 'webp')
        assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    }
    await workspace('viewer');
    await open(merged);
    await expect(page.locator('.page-form')).toContainText('of 13');
    await button('Close document').click();
    return [
      'native Merge and Split directory picker and thirteen checked PDFs',
      'write-denied destination rejected; source preserved and retry saved files',
      'PNG to PDF to PNG/JPEG/WebP with exact signatures',
      'native reopen of composed output',
    ];
  },
  async documentTools(context, dir) {
    const { page, button, dialog } = context;
    const { open, save, navigate } = viewer(context);
    const source = await PDFDocument.create();
    source.addPage([430, 500]).drawText('Choose this text', { x: 45, y: 440 });
    source.addPage([430, 500]).drawText('Destination page', { x: 55, y: 440 });
    const file = join(dir, 'tools-source.pdf');
    await writeFile(file, await source.save());
    const initial = await sha(file);
    await open(file);
    const nav = page.getByRole('complementary', {
      name: 'Document navigation',
    });
    await button('Document navigation').click();
    const span = page
      .locator('.pdf-page[data-page="1"] .textLayer span')
      .filter({ hasText: 'Choose this text' });
    await expect(span).toBeAttached();
    await span.evaluate((node) => {
      const range = globalThis.document.createRange();
      range.selectNodeContents(node);
      const selection = globalThis.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    });
    await nav.getByRole('button', { name: 'Link selected text' }).click();
    await nav.getByLabel('Destination type').selectOption('page');
    await nav.getByLabel('Physical page').fill('2');
    await nav.getByRole('button', { name: 'Apply', exact: true }).click();
    await nav.getByRole('button', { name: 'Close navigation panel' }).click();
    await page
      .locator('.pdf-page[data-page="1"]')
      .getByRole('button', { name: 'Follow destination' })
      .click();
    await expect(
      page.getByRole('textbox', { name: 'Page', exact: true }),
    ).toHaveValue('2');
    await button('Document navigation').click();
    await nav.getByRole('button', { name: 'Bookmarks', exact: true }).click();
    await nav.getByRole('button', { name: 'Add', exact: true }).click();
    await nav.getByLabel('Bookmark title').fill('Beta 3 목차');
    await nav.getByRole('button', { name: 'Apply', exact: true }).click();
    await nav.getByRole('button', { name: 'Page labels', exact: true }).click();
    await nav.getByRole('button', { name: 'Add', exact: true }).click();
    await nav.getByRole('textbox', { name: 'Prefix', exact: true }).fill('B-');
    await nav.getByRole('button', { name: 'Apply', exact: true }).click();
    await nav.getByRole('button', { name: 'Close navigation panel' }).click();

    await button('Page decorations').click();
    const decorations = page.getByRole('complementary', {
      name: 'Page decorations',
    });
    const type = decorations.getByRole('combobox', {
      name: 'Page decorations',
      exact: true,
    });
    const add = () =>
      decorations
        .getByRole('button', { name: 'Add decoration', exact: true })
        .click();
    const apply = () =>
      decorations
        .getByRole('button', { name: 'Apply decoration', exact: true })
        .click();
    await add();
    await decorations
      .getByRole('textbox', { name: 'Watermark text', exact: true })
      .fill('Beta 3 Watermark');
    await decorations
      .getByLabel('Rotation (degrees)', { exact: true })
      .fill('0');
    await decorations.getByLabel('Font size', { exact: true }).fill('28');
    await apply();
    await type.selectOption('number');
    await add();
    await decorations
      .getByLabel('Number format', { exact: true })
      .fill('PAGE {page} / {count}');
    await apply();
    await type.selectOption('running');
    await add();
    await decorations
      .getByLabel('Header left', { exact: true })
      .fill('DEV19 HEADER');
    await decorations
      .getByLabel('Footer right', { exact: true })
      .fill('DEV19 FOOTER');
    await apply();
    await type.selectOption('image');
    await add();
    await dialog(
      decorations.getByRole('button', {
        name: 'Choose a watermark image',
        exact: true,
      }),
      image('alpha.png'),
    );
    await decorations
      .getByLabel('Left / Right', { exact: true })
      .selectOption('right');
    await decorations
      .getByLabel('Top / Bottom', { exact: true })
      .selectOption('bottom');
    await apply();

    await button('Visual signatures').click();
    const signature = page.getByRole('complementary', {
      name: 'Visual signatures',
    });
    const kind = signature.getByRole('combobox', {
      name: 'Visual signatures',
      exact: true,
    });
    const addSign = () =>
      signature
        .getByRole('button', { name: 'Add signature', exact: true })
        .click();
    const applySign = () =>
      signature
        .getByRole('button', { name: 'Apply signature', exact: true })
        .click();
    await kind.selectOption('handwriting');
    await addSign();
    const pad = signature.getByRole('img', { name: 'Signature drawing area' });
    await pad.scrollIntoViewIfNeeded();
    const area = await pad.boundingBox();
    assert.ok(area && area.width > 160 && area.height > 60);
    await page.mouse.move(area.x + 25, area.y + 23);
    await page.mouse.down();
    await page.mouse.move(area.x + 73, area.y + 48, { steps: 5 });
    await page.mouse.move(area.x + 132, area.y + 25, { steps: 5 });
    await page.mouse.up();
    await signature.getByRole('button', { name: 'Undo stroke' }).click();
    await signature.getByRole('button', { name: 'Redo stroke' }).click();
    await signature
      .getByLabel('Date, name, title or other text')
      .fill('Synthetic ink');
    await signature
      .getByLabel('Left / Right', { exact: true })
      .selectOption('left');
    await signature.getByLabel('Vertical offset', { exact: true }).fill('100');
    await applySign();
    await kind.selectOption('typed');
    await addSign();
    await signature
      .getByRole('textbox', { name: 'Type a signature', exact: true })
      .fill('署名 한국어');
    await signature
      .getByLabel('Left / Right', { exact: true })
      .selectOption('left');
    await signature
      .getByLabel('Top / Bottom', { exact: true })
      .selectOption('bottom');
    await applySign();
    await kind.selectOption('stamp');
    await addSign();
    await dialog(
      signature.getByRole('button', {
        name: 'Choose a signature image',
        exact: true,
      }),
      image('alpha.png'),
    );
    await signature
      .getByLabel('Left / Right', { exact: true })
      .selectOption('right');
    await signature
      .getByLabel('Top / Bottom', { exact: true })
      .selectOption('top');
    await applySign();
    const saved = join(dir, 'advanced-tools.pdf');
    await save(saved);
    assert.equal(await sha(file), initial);
    await output(saved, async (pdf) => {
      assert.equal(pdf.numPages, 2);
      assert.match((await pdf.getOutline())[0].title, /Beta 3 목차/u);
      assert.ok((await pdf.getPageLabels())[1].startsWith('B-'));
      assert.ok(
        (await (await pdf.getPage(1)).getAnnotations()).some(
          (item) => item.subtype === 'Link' && item.dest,
        ),
      );
      const text = (await pdfPageText(pdf, 1)) + (await pdfPageText(pdf, 2));
      for (const phrase of [
        'Beta 3 Watermark',
        'PAGE',
        'DEV19 HEADER',
        'DEV19 FOOTER',
        '署名 한국어',
        'Synthetic ink',
      ])
        assert.ok(
          text.replace(/\s+/gu, '').includes(phrase.replace(/\s+/gu, '')),
          phrase,
        );
    });
    await open(saved);
    await navigate(2);
    await page.screenshot({ path: join(dir, 'advanced-tools.png') });
    await button('Close document').click();
    return [
      'local link navigation, bookmarks and custom labels persisted',
      'text and image watermarks, page number, header and footer saved',
      'handwritten and typed signatures and a stamp saved; PDF structures and CJK independently inspected',
      'native reopen',
    ];
  },
};

await mkdir(traces, { recursive: true });
const scenario = process.argv[2];
assert.ok(
  Object.hasOwn(scenarios, scenario),
  'Select an installed scenario: editing, publishing, documentTools',
);
const result = await betaApp(
  { executable, profile: join(traces, 'webview2') },
  async (context) => {
    await context.control('workspace.language').selectOption('en');
    return scenarios[scenario](context, traces);
  },
);
const evidence = { scenario, traces, executable, ...result };
await writeFile(
  join(traces, 'results.json'),
  JSON.stringify(evidence, null, 2) + '\n',
);
console.log(JSON.stringify(evidence));
