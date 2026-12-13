import {
  PDFArray,
  PDFDict,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  type PDFObject,
} from 'pdf-lib';
import {
  compressionPolicy,
  identityMatrix,
  multiplyMatrices,
  type PageMatrix,
} from '@pdf/pdf-core';
import type { CompressionPdf } from './compression-parser';
import { name, readPlainStream } from './compression-streams';

type Size = readonly [number, number];
export interface ImagePlacement {
  readonly size?: Size;
  readonly safeResources: boolean;
}
export type ImageReferences = Map<
  PDFRef,
  { table: PDFDict; key: ReturnType<typeof name> }[]
>;

function* tokens(bytes: Uint8Array) {
  const input = new TextDecoder('latin1').decode(bytes);
  const syntax = /%[^\r\n]*|\(|<</guy;
  // PDF token boundaries include NUL and form feed.
  // eslint-disable-next-line no-control-regex
  const word = /\/[^\x00\t\n\f\r ()[\]{}<>/%]*|[^\x00\t\n\f\r ()[\]{}<>/%]+/guy;
  let offset = 0;
  let nesting = 0;
  while (offset < input.length) {
    const first = input[offset]!;
    if ('\0\t\n\f\r '.includes(first)) {
      offset++;
      continue;
    }
    syntax.lastIndex = offset;
    const mark = syntax.exec(input)?.[0];
    if (mark?.startsWith('%')) {
      offset += mark.length;
      continue;
    }
    if (mark === '(') {
      let depth = 1;
      while (++offset < input.length && depth) {
        const next = input[offset];
        if (next === '\\') offset++;
        else if (next === '(') depth++;
        else if (next === ')') depth--;
      }
      if (depth) throw new Error();
      if (!nesting) yield '';
      continue;
    }
    if (mark === '<<' || first === '[') {
      if (!nesting) yield '';
      if (++nesting > 32) throw new Error();
      offset += mark?.length ?? 1;
      continue;
    }
    if (first === ']' || input.startsWith('>>', offset)) {
      if (--nesting < 0) throw new Error();
      offset += first === ']' ? 1 : 2;
      continue;
    }
    if (first === '<') {
      const end = input.indexOf('>', offset + 1);
      if (end < 0) throw new Error();
      offset = end + 1;
      if (!nesting) yield '';
      continue;
    }
    word.lastIndex = offset;
    const value = word.exec(input)?.[0];
    if (!value) throw new Error();
    offset += value.length;
    if (!nesting) yield value;
  }
  if (nesting) throw new Error();
}

/** Physical extent of each raster axis after the page graphics transform. */
export function imageExtent(matrix: PageMatrix, userUnit: number): Size {
  return [
    Math.hypot(matrix[0], matrix[1]) * userUnit,
    Math.hypot(matrix[2], matrix[3]) * userUnit,
  ];
}

function inheritedResources(page: PDFDict): PDFDict | undefined {
  let node: PDFDict | undefined = page;
  while (node) {
    const resources = node.lookup(name('Resources'));
    if (resources) return resources instanceof PDFDict ? resources : undefined;
    node = node.lookupMaybe(name('Parent'), PDFDict);
  }
}

export function indexImagePlacements(
  pdf: CompressionPdf,
  images: ReadonlySet<PDFRef>,
  memoryBytes: number,
) {
  const { context, pages } = pdf;
  const references: ImageReferences = new Map();
  const blocked = new Set<PDFRef>();
  const foreignTables = new Set<PDFDict>();
  const resourceTables = new Set<PDFDict>();
  const dictionaries = new Set<PDFDict>();
  const visited = new Set<PDFObject>();
  const pending = context.enumerateIndirectObjects().map(([, value]) => value);
  while (pending.length) {
    const value = pending.pop()!;
    if (visited.has(value)) continue;
    visited.add(value);
    if (value instanceof PDFArray) {
      for (const item of value.asArray()) {
        if (item instanceof PDFRef && images.has(item)) blocked.add(item);
        else if (!(item instanceof PDFRef)) pending.push(item);
      }
    } else if (value instanceof PDFRawStream) pending.push(value.dict);
    else if (value instanceof PDFDict) {
      dictionaries.add(value);
      const xObjects = value.lookup(name('XObject'));
      if (xObjects instanceof PDFDict) resourceTables.add(xObjects);
      const resources = value.lookup(name('Resources'));
      const type = value.lookup(name('Type'));
      if (
        type !== name('Page') &&
        type !== name('Pages') &&
        resources instanceof PDFDict
      ) {
        const table = resources.lookup(name('XObject'));
        if (table instanceof PDFDict) foreignTables.add(table);
      }
      for (const [, child] of value.entries())
        if (!(child instanceof PDFRef)) pending.push(child);
    }
  }
  for (const dict of dictionaries) {
    for (const [key, value] of dict.entries()) {
      if (!(value instanceof PDFRef) || !images.has(value)) continue;
      if (!resourceTables.has(dict)) blocked.add(value);
      else {
        const current = references.get(value) ?? [];
        current.push({ table: dict, key });
        references.set(value, current);
      }
    }
  }
  const extents = new Map<PDFRef, Size>();
  const pageTables = new Set<PDFDict>();
  const unsuccessful = new Set<PDFDict>();
  const cached = new Map<PDFRawStream, Uint8Array | undefined>();
  let retainedBytes = 0;
  let parsedBytes = 0;
  for (const page of pages) {
    const resources = inheritedResources(page);
    const table = resources?.lookup(name('XObject'));
    if (
      !(table instanceof PDFDict) ||
      !table
        .entries()
        .some(([, value]) => value instanceof PDFRef && images.has(value))
    )
      continue;
    pageTables.add(table);
    const colorSpace = resources?.lookup(name('ColorSpace'));
    const fonts = resources?.lookup(name('Font'));
    if (
      resources?.has(name('Pattern')) ||
      (colorSpace instanceof PDFDict &&
        ['DefaultRGB', 'DefaultGray'].some((entry) =>
          colorSpace.has(name(entry)),
        )) ||
      (fonts instanceof PDFDict &&
        fonts.entries().some(([, ref]) => {
          const font = context.lookup(ref);
          return (
            font instanceof PDFDict &&
            font.lookup(name('Subtype')) === name('Type3')
          );
        }))
    )
      unsuccessful.add(table);
    if (unsuccessful.has(table)) continue;
    const contents = page.lookup(name('Contents'));
    const unit = page.lookup(name('UserUnit'));
    const userUnit = unit instanceof PDFNumber ? unit.asNumber() : 1;
    const stack: PageMatrix[] = [];
    let current = identityMatrix;
    const operands: string[] = [];
    try {
      if (!Number.isFinite(userUnit) || userUnit <= 0) throw new Error();
      for (const raw of contents instanceof PDFArray
        ? contents.asArray()
        : contents
          ? [contents]
          : []) {
        const stream = context.lookup(raw);
        if (!(stream instanceof PDFRawStream)) throw new Error();
        if (!cached.has(stream)) {
          const decoded = readPlainStream(
            stream,
            compressionPolicy.maxDecodedStreamBytes,
          );
          if (
            !decoded ||
            retainedBytes + decoded.length >
              Math.min(32 * 1024 * 1024, memoryBytes / 8)
          )
            cached.set(stream, undefined);
          else {
            cached.set(stream, decoded);
            retainedBytes += decoded.length;
          }
        }
        const payload = cached.get(stream);
        if (
          !payload ||
          (parsedBytes += payload.length) >
            Math.min(compressionPolicy.maxDecodedBytes, memoryBytes)
        )
          throw new Error();
        for (const token of tokens(payload)) {
          if (
            token === '' ||
            token.startsWith('/') ||
            /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/u.test(token)
          ) {
            if (operands.length >= 1024) throw new Error();
            operands.push(token);
            continue;
          }
          if (token === 'BI') throw new Error();
          if (token === 'q') {
            if (stack.length >= 64) throw new Error();
            stack.push(current);
          } else if (token === 'Q') {
            const restored = stack.pop();
            if (!restored) throw new Error();
            current = restored;
          } else if (token === 'cm') {
            const matrix = operands.map(Number);
            if (
              matrix.length !== 6 ||
              matrix.some((slot) => !Number.isFinite(slot))
            )
              throw new Error();
            current = multiplyMatrices(
              current,
              matrix as unknown as PageMatrix,
            );
          } else if (token === 'Do') {
            if (operands.length !== 1 || !operands[0]?.startsWith('/'))
              throw new Error();
            const ref = table.get(name(operands[0].slice(1)));
            if (ref instanceof PDFRef && images.has(ref)) {
              const size = imageExtent(current, userUnit);
              if (
                size.some(
                  (dimension) => !Number.isFinite(dimension) || dimension <= 0,
                )
              )
                throw new Error();
              const previous = extents.get(ref);
              extents.set(
                ref,
                previous
                  ? [
                      Math.max(size[0], previous[0]),
                      Math.max(size[1], previous[1]),
                    ]
                  : size,
              );
            } else {
              const xObject = context.lookup(ref);
              // A form can inherit this page's XObjects and paint them at another scale.
              if (
                !(xObject instanceof PDFRawStream) ||
                !xObject.dict.has(name('Resources'))
              )
                throw new Error();
            }
          }
          operands.length = 0;
        }
      }
      if (stack.length || operands.length) throw new Error();
    } catch {
      unsuccessful.add(table);
    }
  }
  const placements = new Map<PDFRef, ImagePlacement>();
  for (const ref of images) {
    const owners = references.get(ref) ?? [];
    const safeResources = owners.length > 0 && !blocked.has(ref);
    const size =
      safeResources &&
      owners.every(
        ({ table }) =>
          pageTables.has(table) &&
          !foreignTables.has(table) &&
          !unsuccessful.has(table),
      )
        ? extents.get(ref)
        : undefined;
    placements.set(ref, { safeResources, ...(size ? { size } : {}) });
  }
  return { placements, references };
}
