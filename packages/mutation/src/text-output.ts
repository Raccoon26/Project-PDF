import fontkit from '@pdf-lib/fontkit';
import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
  decodePDFRawStream,
  type PDFDocument,
  type PDFFont,
  type PDFPage,
  type PDFRef,
} from 'pdf-lib';
import {
  identityMatrix,
  textClipPolygon,
  multiplyMatrices,
  validateAddedText,
  MutationError,
  type AddedText,
  type PageMatrix,
} from '@pdf/pdf-core';
import {
  TextFonts,
  fontFile,
  layoutText,
  positionedGlyphs,
  shaping,
  oblique,
  type FontProvider,
} from './text-layout';
const key = PDFName.of;
const numbers = (values: readonly number[]) =>
  values.map((n) => PDFNumber.of(n).toString()).join(' ');
/** Local vector text serializer. Source content remains isolated and byte-for-byte intact. */
export class TextOutput {
  private readonly fonts: TextFonts;
  private embedded = new Map<string, Promise<PDFFont>>();
  constructor(
    private readonly pdf: PDFDocument,
    provide: FontProvider,
  ) {
    this.fonts = new TextFonts(provide);
    pdf.registerFontkit(fontkit);
  }
  /** Verify the fonts actually serialized into the reparsed PDF, before reporting success. */
  async verify(reopened: PDFDocument): Promise<void> {
    for (const pending of this.embedded.values()) {
      const font = await pending;
      const dictionary = reopened.context.lookup(font.ref, PDFDict);
      if (
        dictionary.get(key('Subtype')) !== key('Type0') ||
        dictionary.get(key('Encoding')) !== key('Identity-H')
      )
        throw new MutationError('invalid-output');
      const cmap = dictionary.lookup(key('ToUnicode'));
      if (!(cmap instanceof PDFRawStream))
        throw new MutationError('invalid-output');
      const mapping = new TextDecoder().decode(
        decodePDFRawStream(cmap).decode(),
      );
      if (!mapping.includes('begincmap') || !mapping.includes('endcmap'))
        throw new MutationError('invalid-output');
      const descriptor = dictionary
        .lookup(key('DescendantFonts'), PDFArray)
        .lookup(0, PDFDict)
        .lookup(key('FontDescriptor'), PDFDict);
      const stream = descriptor.lookup(key('FontFile2'));
      if (!(stream instanceof PDFRawStream))
        throw new MutationError('invalid-output');
      const program = decodePDFRawStream(stream).decode();
      if (
        !program.length ||
        program.length > 24 * 1024 * 1024 ||
        fontkit.create(program).numGlyphs < 1
      )
        throw new MutationError('invalid-output');
    }
  }
  async append(
    page: PDFPage,
    objects: readonly AddedText[],
    transform: PageMatrix = identityMatrix,
  ): Promise<void> {
    if (!objects.length) return;
    const context = this.pdf.context;
    const resources = page.node.Resources()?.clone(context) ?? context.obj({});
    const commands = await this.commands(resources, objects, transform);
    page.node.set(key('Resources'), resources);
    const contents = page.node.get(key('Contents'));
    const resolved = context.lookup(contents);
    const original =
      resolved instanceof PDFArray
        ? resolved.asArray()
        : contents
          ? [contents]
          : [];
    page.node.set(
      key('Contents'),
      context.obj([
        context.register(context.stream('q\n')),
        ...original,
        context.register(context.stream('\nQ\n' + commands)),
      ]),
    );
  }
  async decorationForm(
    object: AddedText,
    opacity: number,
    rule: boolean,
  ): Promise<{ ref: PDFRef; height: number }> {
    const context = this.pdf.context;
    const font = await this.fonts.get(object.style);
    const layout = layoutText(font.font, object, false);
    const height = Math.ceil(layout.height + (rule ? 3 : 0) + 0.5);
    if (height > object.height) throw new MutationError('invalid-operation');
    const resources = context.obj({
      ExtGState: { Fade: { Type: 'ExtGState', ca: opacity, CA: opacity } },
    });
    const body = await this.commands(resources, [object], identityMatrix);
    const line = rule
      ? `0.5 w ${numbers([0, height - 1])} m ${numbers([object.width, height - 1])} l S\n`
      : '';
    const ref = context.register(
      context.flateStream(`q\n/Fade gs\n${body}${line}Q\n`, {
        Type: 'XObject',
        Subtype: 'Form',
        BBox: [
          -object.style.size / 2,
          -object.style.size / 4,
          object.width + object.style.size / 2,
          height + object.style.size / 4,
        ],
        Resources: resources,
      }),
    );
    return { ref, height };
  }
  private async commands(
    resources: PDFDict,
    objects: readonly AddedText[],
    transform: PageMatrix,
  ): Promise<string> {
    const context = this.pdf.context;
    const fonts =
      resources.lookupMaybe(key('Font'), PDFDict)?.clone(context) ??
      context.obj({});
    resources.set(key('Font'), fonts);
    let commands = 'q\n';
    for (const object of objects) {
      validateAddedText(object);
      const local = await this.fonts.get(object.style);
      const layout = layoutText(local.font, object, false);
      // A truncated textbox must never silently discard glyphs in saved output.
      if (layout.height > object.height + 1e-5)
        throw new MutationError('invalid-operation');
      const file = fontFile(object.style);
      let pending = this.embedded.get(file);
      if (!pending) {
        pending = this.pdf.embedFont(local.bytes, {
          subset: true,
          customName: `PDFN${String.fromCharCode(65 + this.embedded.size)}A+${file.replace(/\.(ttf|woff)$/, '')}`,
          features: shaping,
        });
        this.embedded.set(file, pending);
      }
      const font = await pending;
      let suffix = 0;
      while (fonts.has(key(`PDFNekoText${suffix}`))) suffix++;
      const name = `PDFNekoText${suffix}`;
      fonts.set(key(name), font.ref);
      const color = [1, 3, 5].map(
        (i) => parseInt(object.style.color.slice(i, i + 2), 16) / 255,
      );
      commands += `q\n${numbers(multiplyMatrices(transform, object.matrix))} cm\n`;
      const clip = textClipPolygon(object);
      if (clip)
        commands += `${numbers(clip[0]!)} m\n${clip
          .slice(1)
          .map((p) => numbers(p) + ' l')
          .join('\n')} h W n\n`;
      commands += `${numbers(color)} rg\nBT\n/${name} ${numbers([object.style.size])} Tf\n0 Tc 0 Tw 100 Tz 0 Ts 0 Tr\n`;
      for (const line of layout.lines) {
        let encoded: string[] = [];
        for (const glyph of positionedGlyphs(local.font, object.style, line)) {
          if (glyph.index === 0) {
            const hex = font.encodeText(glyph.segment).asString();
            encoded = hex.match(/.{4}/g) ?? [];
            if (encoded.length !== glyph.count)
              throw new MutationError('invalid-output');
          }
          commands += `${numbers([1, 0, oblique(object.style), -1, glyph.x, glyph.y])} Tm\n<${encoded[glyph.index]!}> Tj\n`;
        }
      }
      commands += 'ET\nQ\n';
    }
    commands += 'Q\n';
    return commands;
  }
}
