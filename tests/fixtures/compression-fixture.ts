import {
  concatTransformationMatrix,
  drawObject,
  PDFDocument,
  PDFName,
  PDFString,
  popGraphicsState,
  pushGraphicsState,
} from 'pdf-lib';

/** Deterministic high-resolution raster with selectable text and an interactive field. */
export async function compressionFixture(
  width = 1000,
  height = 800,
  copies = 2,
  sharing: 'separate' | 'shared' | 'unique' = 'separate',
) {
  const pdf = await PDFDocument.create();
  const pixels = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 3;
      pixels[at] = (x + Math.floor(y / 7)) % 256;
      pixels[at + 1] = Math.floor(
        (Math.sin(x / 39) * Math.cos(y / 35) + 1) * 120,
      );
      pixels[at + 2] = (x ^ y) % 256;
    }
  }
  const rasterStream = (samples: Uint8Array) =>
    pdf.context.register(
      pdf.context.stream(samples, {
        Type: 'XObject',
        Subtype: 'Image',
        Width: width,
        Height: height,
        ColorSpace: 'DeviceRGB',
        BitsPerComponent: 8,
      }),
    );
  const shared = sharing === 'shared' ? rasterStream(pixels) : undefined;
  for (let index = 0; index < copies; index++) {
    const page = pdf.addPage([420, 520]);
    const samples = sharing === 'unique' ? pixels.slice() : pixels;
    if (sharing === 'unique') samples[0] = index % 256;
    const image = shared ?? rasterStream(samples);
    const raster = page.node.newXObject('Raster', image);
    page.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(300, 0, 0, (300 * height) / width, 40, 180),
      drawObject(raster),
      popGraphicsState(),
    );
    page.drawText('Persistent OCR 3051', { x: 45, y: 455, size: 15 });
    if (!index) {
      const field = pdf.getForm().createTextField('patient.reference');
      field.setText('Sample 45');
      field.addToPage(page, { x: 45, y: 65, width: 145, height: 25 });
      page.node.addAnnot(
        pdf.context.register(
          pdf.context.obj({
            Type: 'Annot',
            Subtype: 'Link',
            Rect: [45, 440, 175, 475],
            A: { S: 'URI', URI: PDFString.of('https://example.test/') },
          }),
        ),
      );
    }
  }
  pdf.catalog.set(PDFName.of('Lang'), PDFString.of('en'));
  pdf.setTitle('Compression verification');
  return pdf.save({ useObjectStreams: false });
}
