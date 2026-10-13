import { PDFDocument, StandardFonts, PDFName, degrees } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
const output = new URL('../tests/fixtures/generated/', import.meta.url);
await mkdir(output, { recursive: true });
const pdf = await PDFDocument.create();
pdf.setCreationDate(new Date('2026-10-13T00:00:00Z'));
pdf.setModificationDate(new Date('2026-10-13T00:00:00Z'));
pdf.registerFontkit(fontkit);
const cjk = await pdf.embedFont(
  await readFile(
    new URL('../tests/fixtures/source/PDFTestSubset.otf', import.meta.url),
  ),
);
const latin = await pdf.embedFont(StandardFonts.Helvetica);
const page = pdf.addPage([595, 842]);
page.drawText('日本語のPDFテスト。', { x: 40, y: 740, size: 22, font: cjk });
page.drawText('한국어 PDF 테스트.', { x: 40, y: 680, size: 22, font: cjk });
page.drawText('English PDF fixture 0123456789', {
  x: 40,
  y: 620,
  size: 22,
  font: latin,
});
page.drawText('HEL', { x: 40, y: 550, size: 20, font: latin });
page.drawText('LO', {
  x: 40 + latin.widthOfTextAtSize('HEL', 20),
  y: 550,
  size: 20,
  font: latin,
});
page.drawText('multi line', { x: 40, y: 500, size: 16, font: latin });
page.drawText('search content', { x: 40, y: 475, size: 16, font: latin });
page.drawText('Bottom target', { x: 40, y: 40, size: 18, font: latin });
await writeFile(new URL('reading-multilingual.pdf', output), await pdf.save());
const geometry = await PDFDocument.create();
for (const rotation of [0, 90, 180, 270]) {
  const p = geometry.addPage([400, 600]);
  p.setRotation(degrees(rotation));
  p.node.set(PDFName.of('UserUnit'), geometry.context.obj(2));
  p.drawText('Geometry target', { x: 80, y: 420, size: 20 });
  p.drawText('Hidden outside crop', { x: 20, y: 570, size: 12 });
  p.setCropBox(40, 60, 320, 480);
}
await writeFile(new URL('reading-geometry.pdf', output), await geometry.save());
const empty = await PDFDocument.create();
empty
  .addPage([595, 842])
  .drawRectangle({ x: 100, y: 100, width: 200, height: 200 });
await writeFile(new URL('reading-no-text.pdf', output), await empty.save());

// Explicit ToUnicode fixture: real Latin glyphs plus compatibility/decomposed Unicode text.
// This deliberately tests a PDF whose encoded character boundaries differ from Unicode length.
const { PDFHexString, beginText, endText, setFontAndSize, moveText, showText } =
  await import('pdf-lib');
const unicode = await PDFDocument.create();
const cmap = unicode.context.flateStream(`/CIDInit /ProcSet findresource begin
12 dict begin begincmap
/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def
/CMapName /PDFNekoUnicode def /CMapType 2 def
1 begincodespacerange <00> <FF> endcodespacerange
5 beginbfchar
<41> <FF21>
<42> <FF22>
<80> <FB01>
<81> <00650301>
<20> <0020>
endbfchar endcmap CMapName currentdict /CMap defineresource pop end end`);
const unicodeFont = unicode.context.register(
  unicode.context.obj({
    Type: 'Font',
    Subtype: 'Type1',
    BaseFont: 'Helvetica',
    Encoding: {
      Type: 'Encoding',
      BaseEncoding: 'WinAnsiEncoding',
      Differences: [128, 'fi', 'eacute'],
    },
    ToUnicode: unicode.context.register(cmap),
  }),
);
const unicodePage = unicode.addPage([595, 842]);
unicodePage.node.setFontDictionary(PDFName.of('UnicodeText'), unicodeFont);
unicodePage.pushOperators(
  beginText(),
  setFontAndSize('UnicodeText', 24),
  moveText(40, 700),
  showText(PDFHexString.of('414220802081')),
  endText(),
);
await writeFile(new URL('reading-unicode.pdf', output), await unicode.save());
