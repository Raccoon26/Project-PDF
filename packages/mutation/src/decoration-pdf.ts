import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  type PDFDocument,
  type PDFObject,
  type PDFPage,
} from 'pdf-lib';
import {
  decorationPolicy,
  graphicPolicy,
  inspectImage,
  validateDecorations,
  type Decoration,
  type ImageAsset,
  type PageMatrix,
} from '@pdf/pdf-core';

export const key = PDFName.of;
export const ownerKey = key('PDFNekoDecorationV1');
const assetKey = key('PDFNekoDecorationImage');
export const guardKey = key('PDFNekoDecorationGuard');
const decoder = new TextDecoder('utf-8', { fatal: true });
const encoder = new TextEncoder();
export const pdfNumbers = (values: readonly number[]): string =>
  values.map((value) => PDFNumber.of(value).toString()).join(' ');
export const tileCommand = (matrix: PageMatrix, name: string): string =>
  `q ${pdfNumbers(matrix)} cm /${name} Do Q\n`;
export const artifactStart = '/Artifact << /Type /Pagination >> BDC\n';
export const watermarkStart = '/Artifact << /Type /Layout >> BDC\n';
export const decorationTag = (id: string) => `PDFNekoD_${id}`;
export function countForeignWatermarks(pdf: PDFDocument): number {
  let count = 0;
  for (const page of pdf.getPages()) {
    const annotations = page.node.lookup(key('Annots'));
    if (!(annotations instanceof PDFArray)) continue;
    for (const item of annotations.asArray()) {
      const dict = pdf.context.lookup(item);
      if (
        dict instanceof PDFDict &&
        dict.get(key('Subtype')) === key('Watermark')
      )
        count++;
    }
  }
  return count;
}
const rect = '-?(?:\\d+\\.?\\d*|\\.\\d+)';
const tile = new RegExp(`^q (?:${rect} ){6}cm /(PND[0-9]+) Do Q$`);
const maxDescriptor = 16 * 1024;
const maxInvocation = 256 * 1024;

export function contents(
  pdf: PDFDocument,
  page: PDFPage,
): readonly PDFObject[] {
  const stored = page.node.get(key('Contents'));
  const resolved = pdf.context.lookup(stored);
  return resolved instanceof PDFArray
    ? resolved.asArray()
    : stored
      ? [stored]
      : [];
}
type StoredImage = Omit<ImageAsset, 'blob' | 'preview'>;
type StoredGroup =
  | Exclude<Decoration, { kind: 'image' }>
  | (Omit<Extract<Decoration, { kind: 'image' }>, 'asset'> & {
      readonly asset: StoredImage;
    });

export async function groupDescriptor(
  pdf: PDFDocument,
  group: Decoration,
  images: Map<Blob, Promise<PDFRef>>,
): Promise<PDFRef> {
  const context = pdf.context;
  let assetRef: PDFRef | undefined;
  let stored: StoredGroup = group;
  if (group.kind === 'image') {
    const { id, format, width, height, orientation, blob } = group.asset;
    let cached = images.get(blob);
    if (!cached) {
      cached = blob
        .arrayBuffer()
        .then((bytes) =>
          context.register(context.stream(new Uint8Array(bytes))),
        );
      images.set(blob, cached);
    }
    assetRef = await cached;
    stored = { ...group, asset: { id, format, width, height, orientation } };
  }
  const descriptor = encoder.encode(JSON.stringify({ ...stored, pageIds: [] }));
  if (descriptor.length > maxDescriptor)
    throw new Error('decoration-descriptor-limit');
  return context.register(
    context.stream(
      descriptor,
      assetRef ? { [assetKey.decodeText()]: assetRef } : {},
    ),
  );
}

interface Occurrence {
  readonly ref: PDFObject;
  readonly descriptor: PDFRef;
  readonly tag: string;
}
function occurrence(
  pdf: PDFDocument,
  page: PDFPage,
  ref: PDFObject,
): Occurrence | undefined {
  const stream = pdf.context.lookup(ref);
  if (
    !(stream instanceof PDFRawStream) ||
    stream.dict.has(key('Filter')) ||
    stream.contents.length > maxInvocation
  )
    return undefined;
  const descriptor = stream.dict.get(ownerKey);
  if (!(descriptor instanceof PDFRef)) return undefined;
  const resources = page.node.Resources()?.lookupMaybe(key('XObject'), PDFDict);
  const command = decoder.decode(stream.contents);
  const lines = command.trimEnd().split('\n');
  if (
    ![artifactStart.trimEnd(), watermarkStart.trimEnd()].includes(
      lines[0] ?? '',
    ) ||
    lines.at(-1) !== 'EMC' ||
    lines.at(-2) !== 'EMC' ||
    lines.length < 5 ||
    lines.length > decorationPolicy.maxCopies * 6 + 4
  )
    return undefined;
  const tag = /^\/(PDFNekoD_[a-zA-Z0-9_-]+) <<>> BDC$/.exec(
    lines[1] ?? '',
  )?.[1];
  if (!tag) return undefined;
  const names = new Set<PDFName>();
  for (const line of lines.slice(2, -2)) {
    const name = tile.exec(line)?.[1];
    if (!name || !resources) return undefined;
    const keyName = key(name);
    if (names.has(keyName)) continue;
    const form = pdf.context.lookup(resources.get(keyName));
    if (
      !(form instanceof PDFRawStream) ||
      form.dict.get(key('Subtype')) !== key('Form') ||
      form.dict.get(ownerKey) !== descriptor
    )
      return undefined;
    names.add(keyName);
  }
  return { ref, descriptor, tag };
}

interface GroupSource {
  readonly group: Decoration;
  readonly pages: string[];
}
export function readDecorationGraph(pdf: PDFDocument) {
  const seen = new Map<PDFRef, GroupSource | undefined>();
  const imageBlobs = new Map<
    PDFRef,
    Pick<ImageAsset, 'blob' | 'format' | 'width' | 'height'>
  >();
  const owned = new Map<PDFPage, Occurrence[]>();
  const ids = new Set<string>();
  let imageBytes = 0;
  for (const [index, page] of pdf.getPages().entries()) {
    const id = String(index + 1);
    for (const entry of contents(pdf, page)) {
      try {
        const mark = occurrence(pdf, page, entry);
        if (!mark) continue;
        if (!seen.has(mark.descriptor)) {
          if (seen.size >= decorationPolicy.maxGroups) continue;
          seen.set(mark.descriptor, undefined);
          const data = pdf.context.lookup(mark.descriptor);
          if (
            !(data instanceof PDFRawStream) ||
            data.dict.has(key('Filter')) ||
            data.contents.length > maxDescriptor
          )
            continue;
          const json = JSON.parse(decoder.decode(data.contents)) as StoredGroup;
          if (ids.has(json.id)) continue;
          let group: Decoration;
          if (json.kind === 'image') {
            const assetRef = data.dict.get(assetKey);
            if (!(assetRef instanceof PDFRef)) continue;
            let source = imageBlobs.get(assetRef);
            if (!source) {
              const asset = pdf.context.lookup(assetRef);
              if (
                !(asset instanceof PDFRawStream) ||
                asset.dict.has(key('Filter')) ||
                asset.contents.length > graphicPolicy.maxAssetBytes ||
                imageBytes + asset.contents.length >
                  decorationPolicy.maxAttachmentBytes
              )
                continue;
              const { format, width, height } = inspectImage(
                asset.contents,
                graphicPolicy.maxPixels,
              );
              if (format !== 'jpeg' && format !== 'png') continue;
              source = {
                blob: new Blob([Uint8Array.from(asset.contents)], {
                  type: `image/${format}`,
                }),
                format,
                width,
                height,
              };
              imageBytes += asset.contents.length;
              imageBlobs.set(assetRef, source);
            }
            if (
              source.format !== json.asset.format ||
              source.width !== json.asset.width ||
              source.height !== json.asset.height
            )
              continue;
            group = {
              ...json,
              asset: { ...json.asset, blob: source.blob },
              pageIds: [id],
            };
          } else group = { ...json, pageIds: [id] };
          validateDecorations([group]);
          ids.add(group.id);
          seen.set(mark.descriptor, { group, pages: [] });
        }
        const source = seen.get(mark.descriptor);
        if (!source || mark.tag !== decorationTag(source.group.id)) continue;
        if (source.pages.at(-1) !== id) source.pages.push(id);
        const list = owned.get(page) ?? [];
        list.push(mark);
        owned.set(page, list);
      } catch {
        // Malformed foreign markers remain ordinary page content.
      }
    }
  }
  const groups = [...seen.values()].flatMap((item): Decoration[] =>
    item ? [{ ...item.group, pageIds: item.pages }] : [],
  );
  return {
    groups,
    strip() {
      const context = pdf.context;
      for (const [page, marks] of owned) {
        const remove = new Set(marks.map((mark) => mark.ref));
        const remaining = contents(pdf, page).filter((ref) => !remove.has(ref));
        const guard = (
          entry: PDFObject | undefined,
          direction: 'q' | 'Q',
        ): boolean => {
          const item = context.lookup(entry);
          return (
            item instanceof PDFRawStream &&
            item.dict.get(guardKey) === key(direction) &&
            !item.dict.has(key('Filter')) &&
            item.contents.length === 2 &&
            item.contents[0] === direction.charCodeAt(0) &&
            item.contents[1] === 10
          );
        };
        if (guard(remaining[0], 'q') && guard(remaining.at(-1), 'Q')) {
          remaining.shift();
          remaining.pop();
        }
        page.node.set(key('Contents'), context.obj(remaining));
        // Leave pre-existing resource dictionaries and reference identities intact.
        // An unrelated stream may also reference a page resource name.
      }
    },
  };
}
