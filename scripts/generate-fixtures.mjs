import { TextEncoder } from 'node:util';
import {
  PDFDocument,
  StandardFonts,
  rgb,
  degrees,
  PDFName,
  PDFString,
} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const output = new URL('../tests/fixtures/generated/', import.meta.url);
await mkdir(output, { recursive: true });
const manifest = [];
async function save(name, document) {
  const bytes =
    document instanceof Uint8Array ? document : await document.save();
  await writeFile(new URL(name, output), bytes);
  manifest.push({
    name,
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  });
}
for (const count of [1, 12, 20, 50, 100, 500, 1000]) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (let index = 0; index < count; index++) {
    const page = pdf.addPage([595, 842]);
    page.drawRectangle({
      x: 30,
      y: 650,
      width: 535,
      height: 120,
      color: rgb(0.1, 0.3, 0.65),
    });
    page.drawText(`Local PDF fixture - page ${index + 1} of ${count}`, {
      x: 40,
      y: 700,
      size: 19,
      font,
      color: rgb(1, 1, 1),
    });
    page.drawText('Generated test content. No personal or external data.', {
      x: 40,
      y: 620,
      size: 12,
      font,
    });
  }
  await save(`pages-${count}.pdf`, pdf);
}
const mixed = await PDFDocument.create();
for (const [width, height, rotation] of [
  [595, 842, 0],
  [842, 595, 0],
  [420, 595, 90],
  [800, 800, 0],
  [300, 900, 270],
]) {
  const page = mixed.addPage([width, height]);
  page.setRotation(degrees(rotation));
  page.drawText(`Size ${width} x ${height}, rotation ${rotation}`, {
    x: 30,
    y: height - 60,
    size: 16,
  });
}
await save('mixed.pdf', mixed);
const multilingual = await PDFDocument.create();
multilingual.registerFontkit(fontkit);
const font = await multilingual.embedFont(
  await readFile(
    new URL('../tests/fixtures/source/PDFTestSubset.otf', import.meta.url),
  ),
);
const page = multilingual.addPage([595, 842]);
for (const [index, line] of [
  '日本語のPDFテスト。',
  '한국어 PDF 테스트.',
  'English PDF fixture 0123456789',
].entries())
  page.drawText(line, { x: 40, y: 740 - index * 60, size: 22, font });
await save('multilingual.pdf', multilingual);
await save('invalid.pdf', new TextEncoder().encode('This is not a PDF file.'));
await save(
  'truncated.pdf',
  (await readFile(new URL('pages-12.pdf', output))).subarray(0, 400),
);
await save(
  'corrupted.pdf',
  new TextEncoder().encode('%PDF-1.7\nnot objects\n%%EOF'),
);
const malicious = await PDFDocument.create();
const unsafePage = malicious.addPage();
unsafePage.drawText('Embedded actions must never execute.');
malicious.catalog.set(
  PDFName.of('OpenAction'),
  malicious.context.obj({
    S: 'JavaScript',
    JS: PDFString.of('app.alert("forbidden action");'),
  }),
);
await save('actions.pdf', malicious);
const huge = await PDFDocument.create();
huge.addPage([20000, 20000]);
await save('dimensions.pdf', huge);
// DEV-02: synthetic preservation and filename cases, no customer documents.
const metadata = await PDFDocument.create();
metadata.setTitle('PDFNeko synthetic metadata');
metadata.setAuthor('Local test corpus');
metadata.setKeywords(['local', 'preservation']);
metadata.addPage().drawText('Preserve text and vector content.');
await save('metadata.pdf', metadata);
for (const subtype of ['Text', 'Link']) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage();
  page.drawText('Synthetic annotation preservation fixture');
  const annotation = {
    Type: 'Annot',
    Subtype: subtype,
    Rect: [20, 20, 120, 60],
    Contents: PDFString.of('Synthetic annotation'),
  };
  if (subtype === 'Link')
    annotation.A = {
      S: 'URI',
      URI: PDFString.of('https://example.test/never-open'),
    };
  page.node.set(PDFName.of('Annots'), pdf.context.obj([annotation]));
  await save(subtype === 'Link' ? 'links.pdf' : 'annotations.pdf', pdf);
}
const form = await PDFDocument.create();
const formPage = form.addPage();
form
  .getForm()
  .createTextField('synthetic')
  .addToPage(formPage, { x: 20, y: 20, width: 100, height: 30 });
await save('forms.pdf', form);
const outlined = await PDFDocument.create();
outlined.addPage();
outlined.catalog.set(
  PDFName.of('Outlines'),
  outlined.context.obj({ Type: 'Outlines', Count: 0 }),
);
await save('outlines.pdf', outlined);
// Office-like object structures, generated here rather than claiming Microsoft
// Office provenance. Reusable copyright-free regression corpus.
const office = await PDFDocument.create();
office.setTitle('Synthetic Office-like report');
office.setAuthor('PDFNeko test corpus');
for (let i = 0; i < 3; i++)
  office.addPage([595, 842]).drawText(`Office-like chapter ${i + 1}`);
office.catalog.set(PDFName.of('Lang'), PDFString.of('en-US'));
office.catalog.set(
  PDFName.of('ViewerPreferences'),
  office.context.obj({ DisplayDocTitle: true }),
);
office.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
office.catalog.set(
  PDFName.of('PageLabels'),
  office.context.obj({ Nums: [0, { S: 'r' }] }),
);
office.catalog.set(
  PDFName.of('Names'),
  office.context.obj({
    Dests: {
      Names: [PDFString.of('chapter3'), [office.getPage(2).ref, 'Fit']],
    },
  }),
);
const outlineRoot = office.context.obj({ Type: 'Outlines' });
const outlineRootRef = office.context.register(outlineRoot);
const outlineItem = office.context.register(
  office.context.obj({
    Title: PDFString.of('Chapter 3'),
    Parent: outlineRootRef,
    Dest: PDFString.of('chapter3'),
  }),
);
outlineRoot.set(PDFName.of('First'), outlineItem);
outlineRoot.set(PDFName.of('Last'), outlineItem);
outlineRoot.set(PDFName.of('Count'), office.context.obj(1));
office.catalog.set(PDFName.of('Outlines'), outlineRootRef);
office.getPage(0).node.set(
  PDFName.of('Annots'),
  office.context.obj([
    {
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [20, 20, 120, 40],
      P: office.getPage(0).ref,
      Dest: PDFString.of('chapter3'),
    },
    {
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [20, 45, 120, 65],
      A: { S: 'URI', URI: PDFString.of('https://example.test/reference') },
    },
  ]),
);
await save('office-like.pdf', office);
const repeated = await PDFDocument.create();
for (let i = 0; i < 3; i++)
  repeated.addPage().drawText('Identical synthetic content');
await save('duplicate-content.pdf', repeated);
await save('報告서.pdf', await readFile(new URL('pages-12.pdf', output)));
await save(
  `${'long-name-'.repeat(20)}.pdf`,
  await readFile(new URL('pages-1.pdf', output)),
);
await writeFile(
  new URL('manifest.json', output),
  JSON.stringify(manifest, null, 2) + '\n',
);
console.log(`Generated ${manifest.length} synthetic PDF fixtures.`);
