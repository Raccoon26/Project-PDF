import type { PDFDocument } from 'pdf-lib';
import {
  PDFName,
  PDFRawStream,
  concatTransformationMatrix,
  pushGraphicsState,
  popGraphicsState,
  rectangle,
  clip,
  endPath,
} from 'pdf-lib';
import {
  imageLayout,
  jpegColorProfile,
  MutationError,
  type ImageInfo,
  type ImagePdfOptions,
} from '@pdf/pdf-core';
/** EXIF transform on a unit square in PDF's bottom-left coordinate system; JPEG stream stays intact. */
export const orientationMatrices = [
  [1, 0, 0, 1, 0, 0],
  [-1, 0, 0, 1, 1, 0],
  [-1, 0, 0, -1, 1, 1],
  [1, 0, 0, -1, 0, 1],
  [0, -1, -1, 0, 1, 1],
  [0, -1, 1, 0, 0, 1],
  [0, 1, 1, 0, 0, 0],
  [0, 1, -1, 0, 1, 0],
] as const;
export async function appendImage(
  pdf: PDFDocument,
  bytes: Uint8Array,
  info: ImageInfo,
  options: ImagePdfOptions,
) {
  const layout = imageLayout(info, options);
  const image =
    info.format === 'jpeg'
      ? await pdf.embedJpg(bytes)
      : await pdf.embedPng(bytes);
  if (image.width !== info.width || image.height !== info.height)
    throw new MutationError('invalid-output');
  const page = pdf.addPage([layout.width, layout.height]);
  const [a, b, c, d, e, f] = orientationMatrices[info.orientation - 1]!;
  page.pushOperators(
    pushGraphicsState(),
    rectangle(
      layout.margin,
      layout.margin,
      layout.availableWidth,
      layout.availableHeight,
    ),
    clip(),
    endPath(),
    concatTransformationMatrix(
      layout.drawWidth,
      0,
      0,
      layout.drawHeight,
      layout.x,
      layout.y,
    ),
    concatTransformationMatrix(a, b, c, d, e, f),
  );
  page.drawImage(image, { x: 0, y: 0, width: 1, height: 1 });
  page.pushOperators(popGraphicsState());
  // Flush now so PNG decoder RGB/alpha arrays do not accumulate until the final save.
  await image.embed();
  const profile = info.format === 'jpeg' ? jpegColorProfile(bytes) : undefined;
  if (profile) {
    const stream = pdf.context.lookup(image.ref);
    if (!(stream instanceof PDFRawStream))
      throw new MutationError('invalid-output');
    const color = pdf.context.register(
      pdf.context.flateStream(profile, { N: 3, Alternate: 'DeviceRGB' }),
    );
    stream.dict.set(
      PDFName.of('ColorSpace'),
      pdf.context.obj([PDFName.of('ICCBased'), color]),
    );
  }
}
