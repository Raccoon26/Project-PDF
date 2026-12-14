import {
  concatTransformationMatrix,
  drawObject,
  PDFDocument,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setTextRenderingMode,
  TextRenderingMode,
} from 'pdf-lib';

export const redactionTerm = 'SYNTHETIC_PRIVATE_1842';
export const hiddenTerm = 'SYNTHETIC_OCR_2063';
export const privateTitle = 'SYNTHETIC_METADATA_9021';

export async function redactionFixture(shared = false) {
  const fixture = await PDFDocument.create();
  const first = fixture.addPage([440, 400]);
  first.drawText(`KEEP ${redactionTerm} RETAIN`, { x: 24, y: 325, size: 14 });
  first.pushOperators(
    pushGraphicsState(),
    setTextRenderingMode(TextRenderingMode.Invisible),
  );
  first.drawText(hiddenTerm, { x: 60, y: 130, size: 12 });
  first.pushOperators(popGraphicsState());
  const pixels = new Uint8Array(48 * 48 * 3);
  for (let y = 0; y < 48; y++) {
    for (let x = 0; x < 48; x++) {
      pixels.set(x < 24 ? [197, 42, 163] : [41, 183, 64], 3 * (y * 48 + x));
    }
  }
  const image = fixture.context.register(
    fixture.context.stream(pixels, {
      Type: 'XObject',
      Subtype: 'Image',
      Width: 48,
      Height: 48,
      ColorSpace: 'DeviceRGB',
      BitsPerComponent: 8,
    }),
  );
  first.pushOperators(
    pushGraphicsState(),
    concatTransformationMatrix(96, 0, 0, 96, 40, 120),
    drawObject(first.node.newXObject('Samples', image)),
    popGraphicsState(),
  );
  first.drawRectangle({
    x: 190,
    y: 160,
    width: 140,
    height: 35,
    color: rgb(0, 0.3, 0.8),
  });
  const second = fixture.addPage([440, 400]);
  second.drawText('Untouched second page', { x: 24, y: 325, size: 14 });
  if (shared) {
    second.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(96, 0, 0, 96, 40, 120),
      drawObject(second.node.newXObject('Samples', image)),
      popGraphicsState(),
    );
  }
  fixture.setTitle(privateTitle);
  return fixture.save({ useObjectStreams: false });
}
