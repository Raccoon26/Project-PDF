import {
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFNull,
  PDFNumber,
  PDFString,
  type PDFDocument,
  type PDFObject,
  type PDFPage,
  type PDFRef,
} from 'pdf-lib';
import {
  httpLink,
  type DestinationMode,
  type NavigationTarget,
  type PageDestination,
  type PdfBookmark,
  type PdfLink,
  type PdfNavigation,
  type PageLabelRule,
} from '@pdf/pdf-core';
import {
  actionDestination,
  destinationName,
  key,
  nameOf,
  textOf,
  type Compatibility,
  type Destination,
  type Outline,
} from './compatibility';

export function destinationValue(value: Destination): PageDestination {
  return {
    kind: 'page',
    pageId: String(value.index + 1),
    mode: nameOf(value.tail[0]) as DestinationMode,
    values: value.tail
      .slice(1)
      .map((v) => (v instanceof PDFNumber ? v.asNumber() : null)),
  };
}

export function destinationTail(value: PageDestination): PDFObject[] {
  return [
    key(value.mode),
    ...value.values.map((v) => (v === null ? PDFNull : PDFNumber.of(v))),
  ];
}

function numbers(
  value: PDFArray | undefined,
  max = 2048,
): number[] | undefined {
  if (!value || value.size() > max) return undefined;
  const entries = value.asArray();
  return entries.every(
    (v) => v instanceof PDFNumber && Number.isFinite(v.asNumber()),
  )
    ? entries.map((v) => (v as PDFNumber).asNumber())
    : undefined;
}

function rgb(
  values: number[] | undefined,
): readonly [number, number, number] | undefined {
  if (values?.length !== 3 || values.some((v) => v < 0 || v > 1))
    return undefined;
  return [values[0]!, values[1]!, values[2]!];
}

export function readNavigation(
  pdf: PDFDocument,
  compatibility: Omit<Compatibility, 'summary'>,
): PdfNavigation {
  const bookmarks: PdfBookmark[] = [];
  function visit(items: readonly Outline[], parent: string | null): void {
    for (const item of items) {
      const id = `outline-${bookmarks.length}`;
      const color = rgb(numbers(item.color, 3));
      const target =
        item.named !== undefined
          ? { kind: 'named' as const, name: item.named }
          : item.destination && destinationValue(item.destination);
      bookmarks.push({
        id,
        parent,
        title: item.title.decodeText(),
        expanded: item.expanded,
        ...(target ? { target } : {}),
        ...(color ? { color } : {}),
        ...(item.flags ? { flags: item.flags.asNumber() } : {}),
      });
      visit(item.children, id);
    }
  }
  visit(compatibility.outlines, null);
  const open = pdf.catalog.lookup(key('OpenAction'));
  const openName = textOf(
    open instanceof PDFDict ? open.lookup(key('D')) : open,
  );
  return {
    links: pdf.getPages().map((page) => {
      const annotations = page.node.lookupMaybe(key('Annots'), PDFArray);
      return (
        annotations?.asArray().flatMap((value, slot): PdfLink[] => {
          const dict = pdf.context.lookup(value);
          if (
            !(dict instanceof PDFDict) ||
            nameOf(dict.get(key('Subtype'))) !== 'Link'
          )
            return [];
          const rect = numbers(dict.lookupMaybe(key('Rect'), PDFArray), 4);
          if (rect?.length !== 4) return [];
          const destination = actionDestination(
            pdf,
            dict,
            compatibility.destination,
          );
          const name = destinationName(pdf, dict);
          const action = dict.lookupMaybe(key('A'), PDFDict);
          const url = textOf(action?.lookup(key('URI')));
          const target: NavigationTarget | undefined =
            name !== undefined
              ? { kind: 'named', name }
              : destination
                ? destinationValue(destination)
                : url !== undefined
                  ? { kind: 'url', url }
                  : undefined;
          const quads = numbers(dict.lookupMaybe(key('QuadPoints'), PDFArray));
          const border = numbers(dict.lookupMaybe(key('Border'), PDFArray));
          const width =
            dict
              .lookupMaybe(key('BS'), PDFDict)
              ?.lookupMaybe(key('W'), PDFNumber)
              ?.asNumber() ??
            border?.[2] ??
            1;
          const color = rgb(
            numbers(dict.lookupMaybe(key('C'), PDFArray), 3),
          ) ?? [0, 0, 0];
          const highlight = nameOf(dict.get(key('H')));
          return [
            {
              id: `link-${slot}`,
              slot,
              rect: [
                Math.min(rect[0]!, rect[2]!),
                Math.min(rect[1]!, rect[3]!),
                Math.max(rect[0]!, rect[2]!),
                Math.max(rect[1]!, rect[3]!),
              ],
              width,
              color,
              highlight:
                highlight === 'N' || highlight === 'O' || highlight === 'P'
                  ? highlight
                  : 'I',
              ...(target ? { target } : {}),
              ...(quads?.length && quads.length % 8 === 0 ? { quads } : {}),
            },
          ];
        }) ?? []
      );
    }),
    bookmarks,
    names: Array.from(compatibility.named, ([name, value]) => ({
      name,
      target: destinationValue(compatibility.destination(value)),
    })),
    labels: compatibility.labelRules.map(
      ({ pageId, style, prefix, start }) => ({ pageId, style, prefix, start }),
    ),
    ...(openName === undefined ? {} : { openName }),
  };
}

export function writeLink(
  pdf: PDFDocument,
  page: PDFPage,
  link: PdfLink,
  target: PDFObject | undefined,
  existing?: PDFDict,
): PDFDict {
  const dict = existing ?? pdf.context.obj({ Type: 'Annot', Subtype: 'Link' });
  for (const field of ['Dest', 'A', 'AP', 'AS', 'BS', 'QuadPoints'])
    dict.delete(key(field));
  dict.set(key('P'), page.ref);
  dict.set(key('Rect'), pdf.context.obj([...link.rect]));
  if (link.quads) dict.set(key('QuadPoints'), pdf.context.obj([...link.quads]));
  dict.set(key('Border'), pdf.context.obj([0, 0, link.width]));
  dict.set(key('C'), pdf.context.obj([...link.color]));
  dict.set(key('H'), key(link.highlight));
  if (link.target?.kind === 'url') {
    const url = httpLink(link.target.url);
    if (!url) throw new Error('Invalid link URL');
    dict.set(key('A'), pdf.context.obj({ S: 'URI', URI: PDFString.of(url) }));
  } else if (target) dict.set(key('Dest'), target);
  return dict;
}

function keyTree(
  pdf: PDFDocument,
  field: 'Names' | 'Nums',
  entries: readonly (readonly [PDFObject, PDFObject])[],
): PDFDict {
  const maxEntries = 64;
  if (entries.length <= maxEntries)
    return pdf.context.obj({ [field]: entries.flat() });
  const nodes: { first: PDFObject; last: PDFObject; ref: PDFRef }[] = [];
  for (let i = 0; i < entries.length; i += maxEntries) {
    const batch = entries.slice(i, i + maxEntries);
    const first = batch[0]![0],
      last = batch.at(-1)![0];
    const ref = pdf.context.register(
      pdf.context.obj({ Limits: [first, last], [field]: batch.flat() }),
    );
    nodes.push({ first, last, ref });
  }
  let level = nodes;
  while (level.length > maxEntries) {
    const parents: typeof nodes = [];
    for (let i = 0; i < level.length; i += maxEntries) {
      const children = level.slice(i, i + maxEntries);
      const first = children[0]!.first,
        last = children.at(-1)!.last;
      const ref = pdf.context.register(
        pdf.context.obj({
          Limits: [first, last],
          Kids: children.map((child) => child.ref),
        }),
      );
      parents.push({ first, last, ref });
    }
    level = parents;
  }
  return pdf.context.obj({ Kids: level.map((item) => item.ref) });
}

/** A PDF name tree compares its string keys by encoded bytes, including prefix keys. */
export function writeNames(
  pdf: PDFDocument,
  entries: readonly (readonly [string, PDFObject])[],
): void {
  const previous = pdf.catalog.lookupMaybe(key('Names'), PDFDict);
  const names = previous?.clone() ?? pdf.context.obj({});
  const pairs = entries.map(([name, value]) => {
    const key = PDFHexString.fromText(name);
    return { key, value, bytes: key.asBytes() };
  });
  pairs.sort(({ bytes: a }, { bytes: b }) => {
    for (let i = 0; i < Math.min(a.length, b.length); i++)
      if (a[i] !== b[i]) return a[i]! - b[i]!;
    return a.length - b.length;
  });
  if (pairs.length)
    names.set(
      key('Dests'),
      keyTree(
        pdf,
        'Names',
        pairs.map(({ key, value }) => [key, value]),
      ),
    );
  else names.delete(key('Dests'));
  if (names.keys().length) pdf.catalog.set(key('Names'), names);
  else pdf.catalog.delete(key('Names'));
  pdf.catalog.delete(key('Dests'));
}

export function writeLabelRules(
  pdf: PDFDocument,
  rules: readonly (PageLabelRule & { index: number })[],
): void {
  if (!rules.length) {
    pdf.catalog.delete(key('PageLabels'));
    return;
  }
  const nums: [PDFObject, PDFObject][] =
    rules[0]!.index === 0
      ? []
      : [[PDFNumber.of(0), pdf.context.obj({ S: 'D' })]];
  for (const rule of rules)
    nums.push([
      PDFNumber.of(rule.index),
      pdf.context.obj({
        ...(rule.style ? { S: rule.style, St: rule.start } : {}),
        ...(rule.prefix || !rule.style
          ? { P: PDFHexString.fromText(rule.prefix) }
          : {}),
      }),
    ]);
  pdf.catalog.set(key('PageLabels'), keyTree(pdf, 'Nums', nums));
}

export interface OutputOutline {
  title: PDFObject;
  destination?: PDFObject;
  expanded?: boolean;
  children: OutputOutline[];
  color?: PDFArray;
  flags?: PDFNumber;
}

export function authorOutlines(
  pdf: PDFDocument,
  bookmarks: readonly PdfBookmark[],
  target: (value: NavigationTarget | undefined) => PDFObject | undefined,
): OutputOutline[] {
  const children = new Map<string | null, OutputOutline[]>();
  for (const item of [...bookmarks].reverse()) {
    const descendants = children.get(item.id) ?? [];
    const dest = target(item.target);
    if (!dest && !descendants.length) continue;
    const siblings = children.get(item.parent) ?? [];
    siblings.push({
      title: PDFHexString.fromText(item.title),
      children: descendants.reverse(),
      expanded: item.expanded,
      ...(dest ? { destination: dest } : {}),
      ...(item.color ? { color: pdf.context.obj([...item.color]) } : {}),
      ...(item.flags === undefined ? {} : { flags: PDFNumber.of(item.flags) }),
    });
    children.set(item.parent, siblings);
  }
  return children.get(null)?.reverse() ?? [];
}

export function writeOutlines(
  pdf: PDFDocument,
  items: readonly OutputOutline[],
): void {
  if (!items.length) {
    pdf.catalog.delete(key('Outlines'));
    if (pdf.catalog.get(key('PageMode')) === key('UseOutlines'))
      pdf.catalog.set(key('PageMode'), key('UseNone'));
    return;
  }
  const root = pdf.context.obj({ Type: 'Outlines' });
  const rootRef = pdf.context.register(root);
  function writeSiblings(
    entries: readonly OutputOutline[],
    parent: PDFDict,
    parentRef: PDFRef,
    expanded = true,
  ): number {
    const nodes = entries.map((item) => ({
      item,
      dict: pdf.context.obj({ Title: item.title, Parent: parentRef }),
      ref: pdf.context.nextRef(),
    }));
    let count = 0;
    nodes.forEach((node, i) => {
      pdf.context.assign(node.ref, node.dict);
      if (nodes[i - 1]) node.dict.set(key('Prev'), nodes[i - 1]!.ref);
      if (nodes[i + 1]) node.dict.set(key('Next'), nodes[i + 1]!.ref);
      if (node.item.destination)
        node.dict.set(key('Dest'), node.item.destination);
      if (node.item.color) node.dict.set(key('C'), node.item.color);
      if (node.item.flags) node.dict.set(key('F'), node.item.flags);
      count +=
        1 +
        writeSiblings(
          node.item.children,
          node.dict,
          node.ref,
          node.item.expanded !== false,
        );
    });
    if (nodes.length) {
      parent.set(key('First'), nodes[0]!.ref);
      parent.set(key('Last'), nodes.at(-1)!.ref);
      parent.set(key('Count'), PDFNumber.of(expanded ? count : -count));
    }
    return expanded ? count : 0;
  }
  writeSiblings(items, root, rootRef);
  pdf.catalog.set(key('Outlines'), rootRef);
}
