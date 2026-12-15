import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { expect } from '@playwright/test';
import {
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFOperator,
  PDFOperatorNames,
  rgb,
} from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { betaApp } from './windows_beta_app.mjs';

const root = process.env.PDFNEKO_PROJECT_ROOT;
const dev = process.env.PDFNEKO_DEV_ROOT;
const executable = process.env.PDFNEKO_NATIVE_EXE;
const traces = join(dev, 'test-output', 'dev19-corpus', String(Date.now()));
await mkdir(traces, { recursive: true });
const generated = (name) => join(root, 'tests', 'fixtures', 'generated', name);
const office = (name) => join(dev, 'test-output', 'dev19-office', name);
const hashing = (bytes) => createHash('sha256').update(bytes).digest('hex');
const tool = (command, ...args) =>
  execFileSync(command, args, { encoding: 'utf8', windowsHide: true });
const pdf2 = join(traces, 'pdf-2.0.pdf');
const modern = Buffer.from(await readFile(generated('pages-1.pdf')));
modern.write('%PDF-2.0', 0, 'ascii');
await writeFile(pdf2, modern);

async function special(name, setup) {
  const file = join(traces, name);
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([390, 410]);
  page.drawText('Beta 3 local compatibility');
  setup(pdf, page);
  await writeFile(file, await pdf.save({ updateFieldAppearances: false }));
  return file;
}
const tagged = await special('tagged.pdf', (pdf, page) => {
  const block = pdf.context.obj({ Type: 'StructElem', S: 'P', Pg: page.ref });
  const tree = pdf.context.obj({
    Type: 'StructTreeRoot',
    K: pdf.context.register(block),
  });
  const ref = pdf.context.register(tree);
  block.set(PDFName.of('P'), ref);
  pdf.catalog.set(PDFName.of('StructTreeRoot'), ref);
  pdf.catalog.set(PDFName.of('MarkInfo'), pdf.context.obj({ Marked: true }));
});
const layered = await special('layers.pdf', (pdf, page) => {
  const group = pdf.context.register(
    pdf.context.obj({
      Type: 'OCG',
      Name: PDFHexString.fromText('Example layer'),
    }),
  );
  pdf.catalog.set(
    PDFName.of('OCProperties'),
    pdf.context.obj({ OCGs: [group], D: { Order: [group], ON: [group] } }),
  );
  page.node
    .Resources()
    .set(PDFName.of('Properties'), pdf.context.obj({ Layer: group }));
  page.pushOperators(
    PDFOperator.of(PDFOperatorNames.BeginMarkedContentSequence, [
      PDFName.of('OC'),
      PDFName.of('Layer'),
    ]),
  );
  page.drawText('Visible optional content', { x: 25, y: 244, size: 16 });
  page.pushOperators(PDFOperator.of(PDFOperatorNames.EndMarkedContent));
});
const xfa = await special('hybrid-xfa.pdf', (pdf, page) => {
  const form = pdf.getForm();
  form
    .createTextField('visible')
    .addToPage(page, { x: 30, y: 275, width: 180, height: 32 });
  pdf.catalog
    .lookup(PDFName.of('AcroForm'))
    .set(
      PDFName.of('XFA'),
      pdf.context.register(
        pdf.context.stream(
          '<?xml version="1.0"?><xdp:xdp xmlns:xdp="http://ns.adobe.com/xdp/"/>',
        ),
      ),
    );
});
const financial = await special(
  'synthetic-financial-statement.pdf',
  (_pdf, page) => {
    const rows = [
      ['Line item', 'Sample amount'],
      ['Opening balance', '100.00'],
      ['Closing balance', '125.00'],
    ];
    for (const [index, [item, amount]] of rows.entries()) {
      const y = 310 - index * 29;
      page.drawRectangle({
        x: 25,
        y: y - 7,
        width: 330,
        height: 29,
        borderWidth: 0.4,
        borderColor: rgb(0.35, 0.4, 0.5),
      });
      page.drawText(item, { x: 32, y, size: 12 });
      page.drawText(amount, { x: 215, y, size: 12 });
    }
  },
);
const insurance = await special('synthetic-insurance-form.pdf', (pdf, page) => {
  page.drawText('Example claims worksheet', { x: 25, y: 314, size: 16 });
  const field = pdf.getForm().createTextField('claim.reference');
  field.setText('SAMPLE-001');
  field.addToPage(page, { x: 30, y: 270, width: 175, height: 26 });
});
const notice = await special(
  'synthetic-administrative-notice.pdf',
  (pdf, page) => {
    pdf.setTitle('Example administrative notice');
    page.drawText('Example administrative notice', { x: 25, y: 314, size: 16 });
    page.drawText('This notice contains fictional data only.', {
      x: 25,
      y: 285,
      size: 12,
    });
  },
);
const cases = [
  ['Word 2021', office('word.pdf'), 'Synthetic DEV-19 Word document'],
  ['Excel 2021', office('excel.pdf'), 'DEV-19 Excel sample'],
  ['PowerPoint 2021', office('powerpoint.pdf'), 'Synthetic PowerPoint'],
  [
    'scan grayscale',
    join(dev, 'test-output', 'dev15-corpus', 'scan-gray.pdf'),
    '',
  ],
  [
    'scan one-bit',
    join(dev, 'test-output', 'dev15-corpus', 'scan-one-bit.pdf'),
    '',
  ],
  ['mixed JA/KO/EN', generated('multilingual.pdf'), ''],
  ['annotations', generated('annotations.pdf'), ''],
  ['links and outlines', generated('office-like.pdf'), 'Office-like chapter'],
  ['AcroForm', generated('forms.pdf'), ''],
  ['financial statement', financial, 'Closing balance'],
  ['insurance worksheet', insurance, 'Example claims worksheet'],
  ['administrative notice', notice, 'Example administrative notice'],
  ['tagged', tagged, 'Beta 3 local compatibility'],
  ['layers', layered, 'Visible optional content'],
  ['hybrid XFA', xfa, 'Beta 3 local compatibility'],
  ['PDF 2.0', pdf2, 'Local PDF fixture'],
];
const report = [];
const run = await betaApp(
  { executable, profile: join(traces, 'webview2') },
  async ({ page, button, control, dialog }) => {
    await control('workspace.language').selectOption('en');
    for (const [name, file, expected] of cases) {
      if (
        !(await stat(file).then(
          (current) => current.isFile(),
          () => false,
        ))
      ) {
        report.push({ name, read: 'fixture-unavailable' });
        continue;
      }
      const original = await readFile(file);
      tool('qpdf', '--check', file);
      await dialog(control('document.open'), file);
      await expect(page.locator('.document-name')).toContainText(
        basename(file),
      );
      const visible = page
        .locator(
          '.pdf-page[data-page="1"] .canvas-surface[data-render-state="ready"]',
        )
        .first();
      await expect(visible).toBeVisible();
      if (expected)
        await expect(
          page.locator('.pdf-page[data-page="1"] .textLayer').first(),
        ).toContainText(expected);
      const save = button('Save a copy');
      await expect(
        page.getByText('Checking editing support…', { exact: true }),
      ).toHaveCount(0, { timeout: 20000 });
      const item = {
        name,
        read: 'rendered',
        digest: hashing(original),
        save: 'guarded',
      };
      if (!(await save.isEnabled()))
        item.guard = await page
          .locator('.page-tools')
          .locator('p')
          .allTextContents();
      if (await save.isEnabled()) {
        const path = join(
          traces,
          String(report.length + 1) + '-verified-copy.pdf',
        );
        await dialog(save, path);
        await expect
          .poll(() =>
            stat(path).then(
              (d) => d.size,
              () => 0,
            ),
          )
          .toBeGreaterThan(0);
        await expect(save).toBeEnabled();
        tool('qpdf', '--check', path);
        if (expected)
          assert.ok(
            tool('pdftotext', '-enc', 'UTF-8', path, '-').includes(expected),
          );
        const task = getDocument({
          data: new Uint8Array(await readFile(path)),
          verbosity: 0,
        });
        try {
          const parsed = await task.promise;
          assert.ok(parsed.numPages >= 1);
          assert.ok(
            (await parsed.getPage(1)).getViewport({ scale: 1 }).width > 0,
          );
        } finally {
          await task.destroy();
        }
        await dialog(control('document.open'), path);
        await expect(page.locator('.document-name')).toContainText(
          basename(path),
        );
        await expect(visible).toBeVisible();
        item.save = 'validated and reopened';
      }
      assert.equal(hashing(await readFile(file)), item.digest);
      report.push(item);
      await button('Close document').click();
    }
    for (const name of ['invalid.pdf', 'corrupted.pdf', 'truncated.pdf']) {
      await dialog(control('document.open'), generated(name));
      await expect(page.getByRole('alert').first()).toBeVisible();
      await expect(
        page.locator('.pdf-page .canvas-surface[data-render-state="ready"]'),
      ).toHaveCount(0);
      report.push({ name, read: 'rejected with an error' });
      if (await control('document.close').isVisible())
        await control('document.close').click();
    }
    await dialog(control('document.open'), generated('pages-1.pdf'));
    await expect(
      page.locator(
        '.pdf-page[data-page="1"] .canvas-surface[data-render-state="ready"]',
      ),
    ).toBeVisible();
    await button('Close document').click();
    return report;
  },
);
await writeFile(
  join(traces, 'results.json'),
  JSON.stringify({ traces, ...run }, null, 2) + '\n',
);
console.log(JSON.stringify({ traces, ...run }));
