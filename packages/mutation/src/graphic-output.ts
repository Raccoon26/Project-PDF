import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
  type PDFRef,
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
  checkSignatureInk,
  inkCurves,
  signatureCropFrame,
  type AddedGraphic,
  type ImageAsset,
  type ImageObject,
  type PageMatrix,
  type PathSegment,
  type SignatureCrop,
  type SignatureInk,
  type InkPoint,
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
  private imageRefs = new Set<PDFRef>();
  constructor(private readonly pdf: PDFDocument) {}
  async decorationForm(
    object: ImageObject,
    crop?: SignatureCrop,
  ): Promise<PDFRef> {
    validateGraphic(object);
    const context = this.pdf.context;
    const image = await this.image(object.asset);
    const frame = crop
      ? signatureCropFrame(object.width, object.height, crop)
      : undefined;
    const matrix = frame
      ? multiplyMatrices(
          [1, 0, 0, 1, -frame.left, -frame.top],
          imageMatrix({ ...object, width: frame.width, height: frame.height }),
        )
      : imageMatrix(object);
    return context.register(
      context.flateStream(
        `q\n/Fade gs\n${numbers(matrix)} cm\n/Image Do\nQ\n`,
        {
          Type: 'XObject',
          Subtype: 'Form',
          BBox: [0, 0, object.width, object.height],
          Resources: {
            XObject: { Image: image.ref },
            ExtGState: {
              Fade: {
                Type: 'ExtGState',
                ca: object.opacity,
                CA: object.opacity,
              },
            },
          },
        },
      ),
    );
  }
  inkDecorationForm(
    ink: SignatureInk,
    width: number,
    height: number,
    opacity: number,
  ): PDFRef {
    checkSignatureInk(ink);
    const context = this.pdf.context;
    const point = ([x, y]: InkPoint) => numbers([x, y]);
    const segments = ink.strokes.flatMap((stroke) => {
      const first = stroke[0]!;
      const curves = inkCurves(stroke);
      if (!curves.length)
        return [
          `${numbers([ink.penWidth])} w ${point(first)} m ${point([first[0] + 0.0001, first[1]])} l S`,
        ];
      const pressured = stroke.some((p) => p[2] !== undefined);
      const curve = (value: (typeof curves)[number]) =>
        `${point(value.c1)} ${point(value.c2)} ${point(value.end)} c`;
      return pressured
        ? curves.map(
            (item) =>
              `${numbers([ink.penWidth * (0.25 + item.pressure * 0.75)])} w ${point(item.start)} m ${curve(item)} S`,
          )
        : [
            `${numbers([ink.penWidth])} w ${point(first)} m ${curves.map(curve).join('\n')} S`,
          ];
    });
    return context.register(
      context.flateStream(
        [
          'q /Fade gs 1 J 1 j',
          `${numbers([width / ink.width, 0, 0, height / ink.height, 0, 0])} cm`,
          `${rgb(ink.color)} RG`,
          ...segments,
          'Q',
        ].join('\n'),
        {
          Type: 'XObject',
          Subtype: 'Form',
          BBox: [0, 0, width, height],
          Resources: {
            ExtGState: {
              Fade: { Type: 'ExtGState', ca: opacity, CA: opacity },
            },
          },
        },
      ),
    );
  }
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
        this.imageRefs.add(image.ref);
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
      const matrix = imageMatrix(object);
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
    for (const ref of this.imageRefs) {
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
function imageMatrix(object: ImageObject): PageMatrix {
  return multiplyMatrices(
    [object.width, 0, 0, object.height, 0, 0],
    multiplyMatrices(
      [1, 0, 0, -1, 0, 1],
      orientationMatrices[object.asset.orientation - 1]!,
    ),
  );
}
