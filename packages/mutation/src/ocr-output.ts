import fontkit from '@pdf-lib/fontkit';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRef,
  PDFRawStream,
  type PDFObject,
} from 'pdf-lib';
import {
  CompatibilityError,
  MutationError,
  mutationPolicy,
  ocrPolicy,
  validateBox,
  visibleBox,
  type OcrRegion,
  type OcrTextLayerPage,
  type PagePoint,
  type PageBox,
} from '@pdf/pdf-core';
import { key, scanObjects } from './compatibility';
import { loadLocalPdf } from './load-pdf';
import { readPageGeometry } from './page-geometry';
import { requireNoHistoricalSignature } from './signature-structure';
import { PdfiumRedaction, intersects } from './redaction-runtime';
import { shaping, type FontProvider } from './text-layout';

const number = (value: number) => PDFNumber.of(value).toString();
const codes = (values: readonly number[]) => values.map(number).join(' ');
const hex = (value: number) =>
  value.toString(16).toUpperCase().padStart(4, '0');
const unicode = (text: string) =>
  Array.from({ length: text.length }, (_, index) =>
    hex(text.charCodeAt(index)),
  ).join('');
const compact = (text: string) => text.replace(/\s/gu, '');

function quad(line: OcrRegion): readonly PagePoint[] {
  const points = line.quad;
  if (
    !points ||
    points.length !== 4 ||
    points.some((p) => p.length !== 2 || !p.every(Number.isFinite))
  )
    throw new MutationError('invalid-operation');
  if (
    points.some(
      (p) =>
        p[0] < line.box[0] - 0.01 ||
        p[0] > line.box[2] + 0.01 ||
        p[1] < line.box[1] - 0.01 ||
        p[1] > line.box[3] + 0.01,
    )
  )
    throw new MutationError('invalid-operation');
  return points;
}

/** Preserve the ordinary font program while giving each Unicode scalar its own CID.
 * Different characters can share a glyph in a real font (space and full-width variants,
 * for example). A glyph-ID-only ToUnicode table cannot distinguish those cases.
 */
async function ocrFont(
  pdf: PDFDocument,
  layers: readonly OcrTextLayerPage[],
  provide: FontProvider,
  subsetTags: ReadonlySet<string>,
) {
  let tag = 'PDFNOC';
  if (subsetTags.has(tag)) {
    tag = '';
    for (let index = 0; index < 26 ** 3; index++) {
      const candidate =
        'PNO' +
        String.fromCharCode(
          65 + Math.floor(index / 676),
          65 + (Math.floor(index / 26) % 26),
          65 + (index % 26),
        );
      if (!subsetTags.has(candidate)) {
        tag = candidate;
        break;
      }
    }
    if (!tag) throw new CompatibilityError('structure-limit');
  }
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(await provide('NotoSansCJKjp-Regular.ttf'), {
    subset: true,
    features: shaping,
    customName: `${tag}+NotoSansCJKjp-Regular`,
  });
  const supported = new Set(font.getCharacterSet());
  const entries = new Map<
    string,
    { cid: number; gid: number; width: number }
  >();
  for (const { lines } of layers)
    for (const line of lines)
      for (const character of line.text) {
        if (entries.has(character)) continue;
        if (!supported.has(character.codePointAt(0)!) || entries.size >= 65534)
          throw new MutationError('unsupported-feature');
        const encoded = font.encodeText(character).asString();
        if (encoded.length !== 4 || !parseInt(encoded, 16))
          throw new MutationError('unsupported-feature');
        entries.set(character, {
          cid: entries.size + 1,
          gid: parseInt(encoded, 16),
          width: font.widthOfTextAtSize(character, 1000),
        });
      }
  await font.embed();
  const ctx = pdf.context;
  const horizontal = ctx.lookup(font.ref, PDFDict);
  const descendant = horizontal
    .lookup(key('DescendantFonts'), PDFArray)
    .lookup(0, PDFDict);
  if (descendant.get(key('Subtype')) !== key('CIDFontType2'))
    throw new MutationError('unsupported-feature');
  const map = new Uint8Array((entries.size + 1) * 2);
  const mapping = new DataView(map.buffer);
  const widths: number[] = [];
  const rows: string[] = [];
  for (const [character, { cid, gid, width }] of entries) {
    mapping.setUint16(cid * 2, gid);
    widths.push(width);
    rows.push(`<${hex(cid)}> <${unicode(character)}>`);
  }
  descendant.set(key('CIDToGIDMap'), ctx.register(ctx.flateStream(map)));
  descendant.set(key('W'), ctx.obj([1, widths]));
  descendant.set(key('DW2'), ctx.obj([880, -1000]));
  const chunks: string[] = [];
  for (let i = 0; i < rows.length; i += 100) {
    const block = rows.slice(i, i + 100);
    chunks.push(`${block.length} beginbfchar\n${block.join('\n')}\nendbfchar`);
  }
  horizontal.set(
    key('ToUnicode'),
    ctx.register(
      ctx.flateStream(
        `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /PDFNekoOCR def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n${chunks.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`,
      ),
    ),
  );
  const vertical = horizontal.clone(ctx);
  vertical.set(key('Encoding'), PDFName.of('Identity-V'));
  return {
    horizontal: font.ref,
    vertical: ctx.register(vertical),
    entries,
    height: font.heightAtSize(1),
    ascent: font.heightAtSize(1, { descender: false }),
  };
}

function lineCommand(
  line: OcrRegion,
  vertical: boolean,
  font: Awaited<ReturnType<typeof ocrFont>>,
  separator = '',
): string {
  const [tl, tr, , bl] = quad(line) as readonly [
    PagePoint,
    PagePoint,
    PagePoint,
    PagePoint,
  ];
  const glyphs = Array.from(line.text, (ch) => font.entries.get(ch)!);
  const cross = [tr[0] - tl[0], tr[1] - tl[1]] as const;
  const up = [tl[0] - bl[0], tl[1] - bl[1]] as const;
  const width = glyphs.reduce((sum, g) => sum + g.width / 1000, 0);
  if (!glyphs.length || width <= 0)
    throw new MutationError('unsupported-feature');
  const a = vertical ? cross : cross.map((n) => n / width);
  const d = up.map((n) => n / (vertical ? glyphs.length : font.height));
  if (Math.abs(a[0]! * d[1]! - a[1]! * d[0]!) < 1e-10)
    throw new MutationError('invalid-operation');
  const descent = font.height - font.ascent;
  const origin = vertical
    ? [tl[0] + cross[0] / 2 - d[0]! * 0.12, tl[1] + cross[1] / 2 - d[1]! * 0.12]
    : [bl[0] + d[0]! * descent, bl[1] + d[1]! * descent];
  return `${codes([...a, ...d, ...origin])} Tm\n<${glyphs.map((g) => hex(g.cid)).join('')}${Array.from(separator, (ch) => hex(font.entries.get(ch)!.cid)).join('')}> Tj\n`;
}

function commandsForLine(
  line: OcrRegion,
  words: readonly OcrRegion[],
  vertical: boolean,
  font: Awaited<ReturnType<typeof ocrFont>>,
): string {
  // Vertical text uses the standard vertical CID font's column metrics.
  // For horizontal text, use each recognized word's original four corners.
  if (vertical || !words.length) return lineCommand(line, vertical, font);
  const [topLeft, topRight, bottomRight, bottomLeft] = quad(line) as readonly [
    PagePoint,
    PagePoint,
    PagePoint,
    PagePoint,
  ];
  const axis = [topRight[0] - topLeft[0], topRight[1] - topLeft[1]] as const;
  const extent = axis[0] ** 2 + axis[1] ** 2;
  if (!extent) return lineCommand(line, vertical, font);
  const fraction = (point: PagePoint) =>
    ((point[0] - topLeft[0]) * axis[0] + (point[1] - topLeft[1]) * axis[1]) /
    extent;
  const interpolate = (a: PagePoint, b: PagePoint, t: number): PagePoint => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
  ];
  let offset = 0;
  let previousEnd = 0;
  const runs: { word: OcrRegion; separator: string }[] = [];
  for (const word of words) {
    if (!line.text.startsWith(word.text, offset))
      return lineCommand(line, vertical, font);
    offset += word.text.length;
    const separator = line.text[offset] === ' ' ? ' ' : '';
    offset += separator.length;
    const [left, right] = quad(word) as readonly [
      PagePoint,
      PagePoint,
      PagePoint,
      PagePoint,
    ];
    const start = Math.max(0, fraction(left)),
      end = Math.min(1, fraction(right));
    if (start < previousEnd - 0.003 || end <= start)
      return lineCommand(line, vertical, font);
    previousEnd = end;
    // A shared line baseline prevents PDF layout heuristics from treating
    // short punctuation and tall glyphs as separate rows or columns.
    runs.push({
      word: {
        ...word,
        box: line.box,
        quad: [
          interpolate(topLeft, topRight, start),
          interpolate(topLeft, topRight, end),
          interpolate(bottomLeft, bottomRight, end),
          interpolate(bottomLeft, bottomRight, start),
        ],
      },
      separator,
    });
  }
  if (offset !== line.text.length) return lineCommand(line, vertical, font);
  return runs
    .map(({ word, separator }) => lineCommand(word, false, font, separator))
    .join('');
}

function textObject(
  line: OcrRegion,
  words: readonly OcrRegion[],
  vertical: boolean,
  font: Awaited<ReturnType<typeof ocrFont>>,
  name: string,
): string {
  const [left, right] = quad(line) as readonly [PagePoint, PagePoint];
  const dx = Math.abs(right[0] - left[0]),
    dy = Math.abs(right[1] - left[1]);
  const slanted = Math.min(dx, dy) > Math.max(dx, dy) * 1e-4;
  const cjk =
    !vertical &&
    /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(
      line.text,
    );
  const command =
    slanted || cjk
      ? lineCommand(line, vertical, font)
      : commandsForLine(line, words, vertical, font);
  const content = `BT\n/${name} 1 Tf\n0 Tc 0 Tw 100 Tz 0 Ts 3 Tr\n${command}ET\n`;
  // A single CJK line run keeps adjacent punctuation on the same baseline.
  // ActualText also supplies the logical sequence on a slanted baseline.
  return slanted
    ? `/Span << /ActualText <FEFF${unicode(line.text)}> >> BDC\n${content}EMC\n`
    : content;
}

/** OCR can report a single printed row as several small, separate lines.
 * Keep adjacent fragments together when their original-space row bands overlap.
 */
function combineCjkRows(layer: OcrTextLayerPage): readonly OcrRegion[] {
  if (
    layer.language === 'jpn_vert' ||
    !/jpn|kor/u.test(layer.language) ||
    layer.lines.length < 2
  )
    return layer.lines;
  const [origin, right, , bottom] = quad(layer.lines[0]!) as readonly [
    PagePoint,
    PagePoint,
    PagePoint,
    PagePoint,
  ];
  const inlineLength = Math.hypot(right[0] - origin[0], right[1] - origin[1]);
  const crossLength = Math.hypot(bottom[0] - origin[0], bottom[1] - origin[1]);
  if (!inlineLength || !crossLength) return layer.lines;
  const inline = [
    (right[0] - origin[0]) / inlineLength,
    (right[1] - origin[1]) / inlineLength,
  ] as const;
  const cross = [
    (bottom[0] - origin[0]) / crossLength,
    (bottom[1] - origin[1]) / crossLength,
  ] as const;
  const determinant = inline[0] * cross[1] - inline[1] * cross[0];
  // Keep the independently mapped slanted lines. A rectangular union of
  // oblique fragments could extend past their checked source envelope.
  if (
    Math.abs(determinant) < 1e-8 ||
    Math.abs(inline[0] * inline[1]) > 1e-8 ||
    Math.abs(cross[0] * cross[1]) > 1e-8
  )
    return layer.lines;
  const project = ([x, y]: PagePoint): PagePoint => {
    const dx = x - origin[0],
      dy = y - origin[1];
    return [
      (dx * cross[1] - dy * cross[0]) / determinant,
      (inline[0] * dy - inline[1] * dx) / determinant,
    ];
  };
  const unproject = (u: number, v: number): PagePoint => [
    origin[0] + u * inline[0] + v * cross[0],
    origin[1] + u * inline[1] + v * cross[1],
  ];
  const bounds = (points: readonly PagePoint[]): PageBox => [
    Math.min(...points.map((p) => p[0])),
    Math.min(...points.map((p) => p[1])),
    Math.max(...points.map((p) => p[0])),
    Math.max(...points.map((p) => p[1])),
  ];
  const rows: { line: OcrRegion; band: PageBox }[] = [];
  for (const line of layer.lines) {
    const band = bounds(quad(line).map(project));
    const previous = rows.at(-1);
    if (!previous) {
      rows.push({ line, band });
      continue;
    }
    const [left, top, end, bottom] = previous.band;
    const [nextLeft, nextTop, nextEnd, nextBottom] = band;
    const height = bottom - top,
      nextHeight = nextBottom - nextTop;
    const overlap = Math.min(bottom, nextBottom) - Math.max(top, nextTop);
    const scale = Math.max(height, nextHeight);
    const sameBand =
      overlap >= Math.min(height, nextHeight) * 0.25 ||
      Math.abs((top + bottom - nextTop - nextBottom) / 2) <= scale * 0.5;
    if (
      !sameBand ||
      nextLeft < end - scale * 1.5 ||
      nextLeft - end > scale * 8
    ) {
      rows.push({ line, band });
      continue;
    }
    const combined: PageBox = [
      Math.min(left, nextLeft),
      Math.min(top, nextTop),
      Math.max(end, nextEnd),
      Math.max(bottom, nextBottom),
    ];
    const points = [
      unproject(combined[0], combined[1]),
      unproject(combined[2], combined[1]),
      unproject(combined[2], combined[3]),
      unproject(combined[0], combined[3]),
    ];
    previous.line = {
      text: `${previous.line.text} ${line.text}`,
      confidence: Math.min(previous.line.confidence, line.confidence),
      box: bounds(points),
      quad: points,
    };
    previous.band = combined;
  }
  return rows.map(({ line }) => line);
}

async function identity(object: PDFObject) {
  if (object instanceof PDFRawStream) {
    const contents = object.getContents();
    const hash = await crypto.subtle.digest(
      'SHA-256',
      contents.buffer instanceof ArrayBuffer
        ? (contents as Uint8Array<ArrayBuffer>)
        : new Uint8Array(contents),
    );
    return `${object.dict.toString()}|${Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')}`;
  }
  return object.toString();
}

/** A page-order-preserving mutation. Independent PDFium extraction guards duplicate
 * text and verifies the output before returning a Save As candidate. */
export async function exportSearchablePdf(
  source: Uint8Array,
  layers: readonly OcrTextLayerPage[],
  provide: FontProvider,
  progress: (fraction: number) => void,
  wasmAsset?: Uint8Array,
): Promise<Uint8Array<ArrayBuffer>> {
  if (
    !layers.length ||
    layers.length > ocrPolicy.maxPages ||
    new Set(layers.map((layer) => layer.index)).size !== layers.length
  )
    throw new MutationError('invalid-operation');
  const pdf = await loadLocalPdf(source);
  requireNoHistoricalSignature(source);
  const subsetTags = new Set<string>();
  scanObjects(pdf, { retainAttachments: true, fontSubsetTags: subsetTags });
  if (pdf.catalog.has(key('StructTreeRoot')))
    throw new CompatibilityError('tagged');
  if (pdf.catalog.has(key('OCProperties')))
    throw new CompatibilityError('layered');
  if (pdf.catalog.lookupMaybe(key('AcroForm'), PDFDict)?.has(key('XFA')))
    throw new CompatibilityError('forms-xfa');
  let count = 0,
    characters = 0;
  const edited = new Set<PDFRef>();
  const envelopes = new Map<number, PageBox>();
  for (const layer of layers) {
    if (
      !Number.isSafeInteger(layer.index) ||
      layer.index < 0 ||
      layer.index >= pdf.getPageCount() ||
      !layer.lines.length ||
      layer.lines.length > ocrPolicy.maxRegionsPerPage
    )
      throw new MutationError('invalid-operation');
    const page = pdf.getPage(layer.index);
    const bounds = visibleBox(readPageGeometry(page));
    edited.add(page.ref);
    if ((layer.words?.length ?? 0) > ocrPolicy.maxRegionsPerPage)
      throw new MutationError('invalid-operation');
    const regions = [...layer.lines, ...(layer.words ?? [])];
    const envelope: PageBox = [
      Math.min(...regions.map((r) => r.box[0])),
      Math.min(...regions.map((r) => r.box[1])),
      Math.max(...regions.map((r) => r.box[2])),
      Math.max(...regions.map((r) => r.box[3])),
    ];
    envelopes.set(layer.index, envelope);
    for (const line of regions) {
      validateBox(line.box);
      quad(line);
      if (
        !line.text.trim() ||
        Array.from(line.text).some(
          (ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127,
        ) ||
        line.box[0] < bounds[0] - 0.01 ||
        line.box[1] < bounds[1] - 0.01 ||
        line.box[2] > bounds[2] + 0.01 ||
        line.box[3] > bounds[3] + 0.01
      )
        throw new MutationError('invalid-operation');
      count++;
      characters += line.text.length;
    }
    const annotations = page.node.lookupMaybe(key('Annots'), PDFArray);
    for (const entry of annotations?.asArray() ?? []) {
      const annotation = pdf.context.lookup(entry, PDFDict);
      if (
        !['Widget', 'FreeText', 'Stamp'].some(
          (type) => annotation.get(key('Subtype')) === key(type),
        )
      )
        continue;
      const rect = annotation.lookup(key('Rect'), PDFArray);
      if (rect.size() !== 4) throw new MutationError('unsupported-feature');
      const [a, b, c, d] = rect
        .asArray()
        .map((value) => pdf.context.lookup(value, PDFNumber).asNumber()) as [
        number,
        number,
        number,
        number,
      ];
      if (
        intersects(
          envelope,
          validateBox([
            Math.min(a, c),
            Math.min(b, d),
            Math.max(a, c),
            Math.max(b, d),
          ]),
        )
      )
        throw new MutationError('invalid-operation');
    }
  }
  if (
    count > ocrPolicy.maxBatchRegions ||
    characters > ocrPolicy.maxBatchCharacters
  )
    throw new MutationError('memory-pressure');
  const runtime = await PdfiumRedaction.open(wasmAsset);
  const previous = new Map<number, string>();
  try {
    const doc = runtime.openDocument(source);
    try {
      for (const layer of layers) {
        const glyphs = runtime.page(doc.handle, layer.index, (handle) =>
          runtime.glyphs(handle),
        );
        const text = glyphs.map((g) => g.text).join('');
        if (
          compact(text) &&
          (!layer.region ||
            glyphs.some(
              (g) =>
                g.text.trim() &&
                (!g.box || intersects(envelopes.get(layer.index)!, g.box)),
            ))
        )
          throw new MutationError('invalid-operation');
        previous.set(layer.index, text);
      }
    } finally {
      doc.close();
    }
    progress(0.15);
    const snapshots = new Map<PDFRef, string>();
    for (const [ref, object] of pdf.context.enumerateIndirectObjects())
      if (!edited.has(ref)) snapshots.set(ref, await identity(object));
    const outputLayers = layers.map((layer) => ({
      ...layer,
      lines: combineCjkRows(layer),
    }));
    if (
      outputLayers.reduce(
        (total, layer) =>
          total + layer.lines.reduce((sum, line) => sum + line.text.length, 0),
        0,
      ) > ocrPolicy.maxBatchCharacters
    )
      throw new MutationError('memory-pressure');
    const font = await ocrFont(pdf, outputLayers, provide, subsetTags);
    const context = pdf.context;
    for (const layer of outputLayers) {
      const page = pdf.getPage(layer.index);
      const resources =
        page.node.Resources()?.clone(context) ?? context.obj({});
      const fonts =
        resources.lookupMaybe(key('Font'), PDFDict)?.clone(context) ??
        context.obj({});
      let suffix = 0;
      while (fonts.has(key(`PDFNekoOCR${suffix}`))) suffix++;
      const name = `PDFNekoOCR${suffix}`;
      const vertical = layer.language === 'jpn_vert';
      fonts.set(key(name), vertical ? font.vertical : font.horizontal);
      resources.set(key('Font'), fonts);
      page.node.set(key('Resources'), resources);
      const contents = page.node.get(key('Contents'));
      const resolved = context.lookup(contents);
      const refs =
        resolved instanceof PDFArray
          ? resolved.asArray()
          : contents
            ? [contents]
            : [];
      if (
        refs.some(
          (ref) =>
            !(ref instanceof PDFRef) ||
            !(context.lookup(ref) instanceof PDFRawStream),
        )
      )
        throw new MutationError('unsupported-feature');
      const byLine = new Map<number, OcrRegion[]>();
      for (const word of layer.words ?? []) {
        if (word.lineIndex === undefined) continue;
        const list = byLine.get(word.lineIndex) ?? [];
        list.push(word);
        byLine.set(word.lineIndex, list);
      }
      const body = `q\n${layer.lines.map((line) => textObject(line, byLine.get(line.lineIndex ?? -1) ?? [], vertical, font, name)).join('')}Q\n`;
      page.node.set(
        key('Contents'),
        context.obj([
          context.register(context.stream('q\n')),
          ...refs,
          context.register(context.flateStream('\nQ\n' + body)),
        ]),
      );
    }
    progress(0.55);
    const bytes = await pdf.save({
      updateFieldAppearances: false,
      objectsPerTick: 32,
    });
    if (bytes.length > mutationPolicy.maxOutputBytes)
      throw new MutationError('memory-pressure');
    const reloaded = await PDFDocument.load(bytes, {
      updateMetadata: false,
      throwOnInvalidObject: true,
    });
    if (reloaded.getPageCount() !== pdf.getPageCount())
      throw new MutationError('invalid-output');
    for (const [ref, old] of snapshots) {
      const object = reloaded.context.lookup(ref);
      if (!object || (await identity(object)) !== old)
        throw new MutationError('invalid-output');
    }
    for (const [index, page] of pdf.getPages().entries())
      if (page.node.toString() !== reloaded.getPage(index).node.toString())
        throw new MutationError('invalid-output');
    progress(0.8);
    const output = runtime.openDocument(bytes);
    try {
      for (const layer of layers) {
        const actual = compact(
          runtime.page(output.handle, layer.index, (handle) =>
            runtime
              .glyphs(handle)
              .map((g) => g.text)
              .join(''),
          ),
        );
        const old = compact(previous.get(layer.index)!);
        const added = compact(layer.lines.map((line) => line.text).join(''));
        // Existing text may interleave geometrically with a separate scan region.
        if (
          old
            ? [...actual].sort().join('') !== [...(old + added)].sort().join('')
            : actual !== added &&
              !(
                layer.language === 'jpn_vert' &&
                actual ===
                  compact(
                    [...layer.lines]
                      .reverse()
                      .map((line) => line.text)
                      .join(''),
                  )
              )
        )
          throw new MutationError('invalid-output');
      }
    } finally {
      output.close();
    }
    progress(1);
    return bytes as Uint8Array<ArrayBuffer>;
  } finally {
    await runtime.close();
  }
}
