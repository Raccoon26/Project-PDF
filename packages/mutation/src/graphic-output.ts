import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
  type PDFDocument,
  type PDFPage,
  type PDFImage,
} from 'pdf-lib';
import {
  identityMatrix,
  multiplyMatrices,
  textClipPolygon,
  shapePaths,
  validateGraphic,
  inspectImage,
  jpegColorProfile,
  graphicPolicy,
  MutationError,
  type AddedGraphic,
  type ImageAsset,
  type PageMatrix,
  type PathSegment,
} from '@pdf/pdf-core';
import { orientationMatrices } from './image-pdf';
const name = PDFName.of;
const numbers = (values: readonly number[]) =>
  values.map((n) => PDFNumber.of(n).toString()).join(' ');
const rgb = (hex: string) =>
  numbers([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));
export function pdfPath(path: readonly PathSegment[]): string {
  const op = { M: 'm', L: 'l', C: 'c', Z: 'h' };
  return path.map((p) => `${numbers(p.values)} ${op[p.op]}`).join('\n');
}
/** Append local vector/image objects while isolating source streams and shared page resources. */
export class GraphicOutput {
  private images = new Map<Blob, Promise<PDFImage>>();
  constructor(private readonly pdf: PDFDocument) {}
  private image(asset: ImageAsset): Promise<PDFImage> {
    let result = this.images.get(asset.blob);
    if (!result) {
      result = (async () => {
        const bytes = new Uint8Array(await asset.blob.arrayBuffer());
        const info = inspectImage(bytes, graphicPolicy.maxPixels);
        if (
          info.format !== asset.format ||
          info.width !== asset.width ||
          info.height !== asset.height
        )
          throw new MutationError('invalid-output');
        const image =
          asset.format === 'jpeg'
            ? await this.pdf.embedJpg(bytes)
            : await this.pdf.embedPng(bytes);
        if (image.width !== asset.width || image.height !== asset.height)
          throw new MutationError('invalid-output');
        await image.embed();
        const profile =
          asset.format === 'jpeg' ? jpegColorProfile(bytes) : undefined;
        if (profile) {
          const stream = this.pdf.context.lookup(image.ref);
          if (!(stream instanceof PDFRawStream))
            throw new MutationError('invalid-output');
          const color = this.pdf.context.register(
            this.pdf.context.flateStream(profile, {
              N: 3,
              Alternate: 'DeviceRGB',
            }),
          );
          stream.dict.set(
            name('ColorSpace'),
            this.pdf.context.obj([name('ICCBased'), color]),
          );
        }
        return image;
      })();
      this.images.set(asset.blob, result);
    }
    return result;
  }
  async append(
    page: PDFPage,
    object: AddedGraphic,
    transform: PageMatrix = identityMatrix,
  ): Promise<void> {
    validateGraphic(object);
    const ctx = this.pdf.context;
    const resources = page.node.Resources()?.clone(ctx) ?? ctx.obj({});
    const states =
      resources.lookupMaybe(name('ExtGState'), PDFDict)?.clone(ctx) ??
      ctx.obj({});
    let i = 0;
    while (states.has(name(`PDFNekoOpacity${i}`))) i++;
    const gs = `PDFNekoOpacity${i}`;
    states.set(
      name(gs),
      ctx.register(
        ctx.obj({ Type: 'ExtGState', CA: object.opacity, ca: object.opacity }),
      ),
    );
    resources.set(name('ExtGState'), states);
    let commands = `q\n${numbers(multiplyMatrices(transform, object.matrix))} cm\n/${gs} gs\n`;
    const clip = textClipPolygon(object);
    if (clip)
      commands += `${numbers(clip[0]!)} m\n${clip
        .slice(1)
        .map((p) => numbers(p) + ' l')
        .join('\n')} h W n\n`;
    if (object.kind === 'shape') {
      const paths = shapePaths(object);
      commands += `${rgb(object.stroke)} RG\n${object.strokeWidth} w\n1 J 1 j\n`;
      if (object.fill) commands += `${rgb(object.fill)} rg\n`;
      commands +=
        pdfPath(paths.body) +
        '\n' +
        (object.fill && ['rectangle', 'ellipse'].includes(object.shape)
          ? 'B'
          : 'S') +
        '\n';
      if (paths.heads.length)
        commands += `${rgb(object.stroke)} rg\n${pdfPath(paths.heads)}\nf\n`;
    } else {
      const image = await this.image(object.asset);
      const xobjects =
        resources.lookupMaybe(name('XObject'), PDFDict)?.clone(ctx) ??
        ctx.obj({});
      let n = 0;
      while (xobjects.has(name(`PDFNekoImage${n}`))) n++;
      const id = `PDFNekoImage${n}`;
      xobjects.set(name(id), image.ref);
      resources.set(name('XObject'), xobjects);
      const matrix = multiplyMatrices(
        [object.width, 0, 0, object.height, 0, 0],
        multiplyMatrices(
          [1, 0, 0, -1, 0, 1],
          orientationMatrices[object.asset.orientation - 1]!,
        ),
      );
      commands += `${numbers(matrix)} cm\n/${id} Do\n`;
    }
    commands += 'Q\n';
    page.node.set(name('Resources'), resources);
    const contents = page.node.get(name('Contents')),
      resolved = ctx.lookup(contents);
    const original =
      resolved instanceof PDFArray
        ? resolved.asArray()
        : contents
          ? [contents]
          : [];
    page.node.set(
      name('Contents'),
      ctx.obj([
        ctx.register(ctx.stream('q\n')),
        ...original,
        ctx.register(ctx.stream('\nQ\n' + commands)),
      ]),
    );
  }
  verify(reopened: PDFDocument): void {
    for (const page of reopened.getPages()) {
      const resources = page.node.Resources();
      const objects = resources?.lookupMaybe(name('XObject'), PDFDict);
      for (const [key, ref] of objects?.entries() ?? []) {
        if (!key.asString().startsWith('/PDFNekoImage')) continue;
        const image = reopened.context.lookup(ref);
        if (
          !(image instanceof PDFRawStream) ||
          image.dict.get(name('Subtype')) !== name('Image') ||
          !image.contents.length
        )
          throw new MutationError('invalid-output');
      }
    }
  }
}
