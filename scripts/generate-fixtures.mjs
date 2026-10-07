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
for (const count of [1, 12, 100, 500, 1000]) {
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
await writeFile(
  new URL('manifest.json', output),
  JSON.stringify(manifest, null, 2) + '\n',
);
console.log(`Generated ${manifest.length} synthetic PDF fixtures.`);
