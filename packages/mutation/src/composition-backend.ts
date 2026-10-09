import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFObjectCopier,
  PDFPage,
  PDFRawStream,
  type PDFRef,
  degrees,
  type PDFObject,
} from 'pdf-lib';
import {
  CompatibilityError,
  MutationError,
  mutationPolicy,
  type CompatibilityWarning,
  type CompositionPage,
} from '@pdf/pdf-core';
import {
  actionDestination,
  inspectCompatibility,
  key,
  type Compatibility,
  type Destination,
  type Outline,
} from './compatibility';

export interface ParsedSource {
  readonly id: string;
  readonly name: string;
  readonly pdf: PDFDocument;
  readonly compatibility: Compatibility;
}
const rotation = (base: number, added: number) =>
  (((base + added) % 360) + 360) % 360;

/** Validates exact original content stream bytes, including sequence; never equates same-sized pages. */
async function contentDigest(pdf: PDFDocument, page: PDFPage): Promise<string> {
  const value = page.node.Contents();
  const streams =
    value instanceof PDFArray
      ? value.asArray().map((v) => pdf.context.lookup(v))
      : value
        ? [value]
        : [];
  const hashes: string[] = [];
  for (const stream of streams) {
    if (!(stream instanceof PDFRawStream))
      throw new MutationError('invalid-pdf');
    const content = stream.contents;
    const view =
      content.buffer instanceof ArrayBuffer
        ? new Uint8Array(content.buffer, content.byteOffset, content.byteLength)
        : new Uint8Array(content);
    const hash = await crypto.subtle.digest('SHA-256', view);
    hashes.push(
      Array.from(new Uint8Array(hash), (n) =>
        n.toString(16).padStart(2, '0'),
      ).join(''),
    );
  }
  return hashes.join(':');
}

/** Page composition stays inside the Worker. Parsed source graphs can be reused across sequential split outputs. */
export async function composePdf(
  sources: readonly ParsedSource[],
  pages: readonly CompositionPage[],
  outputName: string,
  progress: (fraction: number) => void,
): Promise<{
  bytes: Uint8Array<ArrayBuffer>;
  warnings: readonly CompatibilityWarning[];
}> {
  if (!pages.length || pages.length > mutationPolicy.maxPages)
    throw new MutationError('invalid-operation');
  const byId = new Map(sources.map((s) => [s.id, s]));
  if (
    byId.size !== sources.length ||
    pages.some(
      (p) =>
        !byId.has(p.sourceId) ||
        !Number.isInteger(p.sourceIndex) ||
        p.sourceIndex < 0 ||
        p.sourceIndex >= byId.get(p.sourceId)!.pdf.getPageCount() ||
        ![0, 90, 180, 270].includes(p.rotation),
    )
  )
    throw new MutationError('invalid-operation');
  const used = sources.filter((s) => pages.some((p) => p.sourceId === s.id));
  const output = await PDFDocument.create({ updateMetadata: false });
  const copiers = new Map(
    used.map((s) => [s.id, PDFObjectCopier.for(s.pdf.context, output.context)]),
  );
  const warnings = new Set<CompatibilityWarning>();
  const instances = new Map<string, PDFRef>();
  const templates = new Map<string, PDFPage['node']>();
  const originalDigests = new Map<string, string>();
  const pageKey = (sourceId: string, index: number) => `${sourceId}:${index}`;

  for (let i = 0; i < pages.length; i++) {
    const logical = pages[i]!,
      source = byId.get(logical.sourceId)!;
    const identity = pageKey(source.id, logical.sourceIndex);
    let template = templates.get(identity);
    if (!template) {
      const original = source.pdf.getPage(logical.sourceIndex);
      const detached = original.node.clone();
      // No annotation graph or old destination may pull unselected source page trees into output.
      detached.delete(key('Annots'));
      template = copiers.get(source.id)!.copy(detached);
      templates.set(identity, template);
      originalDigests.set(identity, await contentDigest(source.pdf, original));
    }
    const node = template.clone(output.context),
      ref = output.context.register(node);
    const page = PDFPage.of(node, ref, output);
    page.setRotation(
      degrees(
        rotation(
          source.pdf.getPage(logical.sourceIndex).getRotation().angle,
          logical.rotation,
        ),
      ),
    );
    output.addPage(page);
    if (!instances.has(identity)) instances.set(identity, ref);
    if (i % 32 === 0) {
      progress(0.15 + (i / pages.length) * 0.45);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }
  function mapped(
    source: ParsedSource,
    destination: Destination,
  ): PDFArray | undefined {
    const ref = instances.get(pageKey(source.id, destination.index));
    if (!ref) {
      warnings.add('removed-destination');
      return undefined;
    }
    return output.context.obj([
      ref,
      ...destination.tail.map((v) => copiers.get(source.id)!.copy(v)),
    ]);
  }
  for (let i = 0; i < pages.length; i++) {
    const logical = pages[i]!,
      source = byId.get(logical.sourceId)!,
      page = output.getPage(i);
    const originals = source.pdf
      .getPage(logical.sourceIndex)
      .node.lookupMaybe(key('Annots'), PDFArray);
    if (!originals?.size()) continue;
    const copied = new Map<PDFDict, { dict: PDFDict; ref: PDFRef }>();
    for (const value of originals.asArray()) {
      const original = source.pdf.context.lookup(value) as PDFDict;
      const dest = actionDestination(
        source.pdf,
        original,
        source.compatibility.destination,
      );
      const target = dest ? mapped(source, dest) : undefined;
      // Missing target: remove this link, never point at an unrelated page or retain stale references.
      if (dest && !target) continue;
      const detached = original.clone();
      for (const field of ['P', 'Dest', 'Parent', 'Popup'])
        detached.delete(key(field));
      if (dest) detached.delete(key('A'));
      const dict = copiers.get(source.id)!.copy(detached);
      dict.set(key('P'), page.ref);
      if (target) dict.set(key('Dest'), target);
      if (dict.has(key('NM')))
        dict.set(
          key('NM'),
          PDFHexString.fromText(`page-${i}-annotation-${copied.size}`),
        );
      copied.set(original, { dict, ref: output.context.register(dict) });
    }
    for (const [original, copy] of copied)
      for (const field of ['Parent', 'Popup']) {
        if (!original.has(key(field))) continue;
        const related = copied.get(
          source.pdf.context.lookup(original.get(key(field))) as PDFDict,
        );
        if (!related)
          throw new CompatibilityError('annotation-relationship', field);
        copy.dict.set(key(field), related.ref);
      }
    page.node.set(
      key('Annots'),
      output.context.obj([...copied.values()].map((v) => v.ref)),
    );
  }

  const first = used[0]!,
    firstCopier = copiers.get(first.id)!;
  if (used.length === 1) {
    if (first.pdf.context.trailerInfo.Info)
      output.context.trailerInfo.Info = firstCopier.copy(
        first.pdf.context.trailerInfo.Info,
      );
    for (const field of ['Metadata', 'Lang', 'Version']) {
      const value = first.pdf.catalog.get(key(field));
      if (value) output.catalog.set(key(field), firstCopier.copy(value));
    }
  } else {
    output.setTitle(outputName.replace(/\.pdf$/i, ''));
    warnings.add('merge-metadata');
    // Conflicting output profiles cannot be collapsed safely into one document intent.
    if (used.some((s) => s.pdf.catalog.has(key('OutputIntents'))))
      throw new CompatibilityError('catalog-conflict', 'OutputIntents');
  }
  for (const field of [
    'ViewerPreferences',
    'PageLayout',
    'PageMode',
    'MarkInfo',
    'OutputIntents',
  ]) {
    const value = first.pdf.catalog.get(key(field));
    if (value) output.catalog.set(key(field), firstCopier.copy(value));
  }
  const open = first.pdf.catalog.get(key('OpenAction'));
  if (open) {
    const value = first.pdf.context.lookup(open);
    const dest = first.compatibility.destination(
      value instanceof PDFDict ? value.get(key('D')) : value,
    );
    const result = mapped(first, dest);
    if (result) output.catalog.set(key('OpenAction'), result);
  }

  // Named destinations are namespaced for merges; annotation/outline references become explicit.
  const names: PDFObject[] = [];
  for (const source of used)
    for (const [name, value] of source.compatibility.named) {
      const dest = mapped(source, source.compatibility.destination(value));
      if (dest)
        names.push(
          PDFHexString.fromText(
            used.length === 1 ? name : `${source.id}:${name}`,
          ),
          dest,
        );
    }
  if (names.length) {
    const pairs = Array.from(
      { length: names.length / 2 },
      (_, i) => [names[i * 2]!, names[i * 2 + 1]!] as const,
    );
    // Hex strings serialize UTF-16BE; byte order is the PDF name-tree ordering rule.
    pairs.sort((a, b) =>
      a[0].toString() < b[0].toString()
        ? -1
        : a[0].toString() > b[0].toString()
          ? 1
          : 0,
    );
    output.catalog.set(
      key('Names'),
      output.context.obj({ Dests: { Names: pairs.flat() } }),
    );
  }
  if (used.some((s) => s.compatibility.labels)) {
    const nums: PDFObject[] = [];
    pages.forEach((p, i) =>
      nums.push(
        PDFNumber.of(i),
        output.context.obj({
          P: PDFHexString.fromText(
            byId.get(p.sourceId)!.compatibility.labels?.[p.sourceIndex] ??
              String(p.sourceIndex + 1),
          ),
        }),
      ),
    );
    output.catalog.set(key('PageLabels'), output.context.obj({ Nums: nums }));
  }

  interface OutputOutline {
    title: PDFObject;
    destination?: PDFArray;
    children: OutputOutline[];
    color?: PDFArray;
    flags?: PDFNumber;
  }
  function remapOutline(
    source: ParsedSource,
    items: readonly Outline[],
  ): OutputOutline[] {
    return items.flatMap((item) => {
      const dest = item.destination
        ? mapped(source, item.destination)
        : undefined;
      const children = remapOutline(source, item.children);
      if (!dest && !children.length) return [];
      const copier = copiers.get(source.id)!;
      return [
        {
          title: copier.copy(item.title),
          children,
          ...(dest ? { destination: dest } : {}),
          ...(item.color ? { color: copier.copy(item.color) } : {}),
          ...(item.flags ? { flags: copier.copy(item.flags) } : {}),
        },
      ];
    });
  }
  const outlineItems = used.flatMap((source) => {
    const children = remapOutline(source, source.compatibility.outlines);
    return used.length > 1 && children.length
      ? [{ title: PDFHexString.fromText(source.name), children }]
      : children;
  });
  if (outlineItems.length) {
    const root = output.context.obj({ Type: 'Outlines' }),
      rootRef = output.context.register(root);
    function writeSiblings(
      items: readonly OutputOutline[],
      parent: PDFDict,
      parentRef: PDFRef,
    ): number {
      const nodes = items.map((item) => ({
        item,
        dict: output.context.obj({ Title: item.title, Parent: parentRef }),
        ref: output.context.nextRef(),
      }));
      let count = 0;
      nodes.forEach((node, i) => {
        output.context.assign(node.ref, node.dict);
        if (nodes[i - 1]) node.dict.set(key('Prev'), nodes[i - 1]!.ref);
        if (nodes[i + 1]) node.dict.set(key('Next'), nodes[i + 1]!.ref);
        if (node.item.destination)
          node.dict.set(key('Dest'), node.item.destination);
        if (node.item.color) node.dict.set(key('C'), node.item.color);
        if (node.item.flags) node.dict.set(key('F'), node.item.flags);
        count += 1 + writeSiblings(node.item.children, node.dict, node.ref);
      });
      if (nodes.length) {
        parent.set(key('First'), nodes[0]!.ref);
        parent.set(key('Last'), nodes.at(-1)!.ref);
        parent.set(key('Count'), PDFNumber.of(count));
      }
      return count;
    }
    writeSiblings(outlineItems, root, rootRef);
    output.catalog.set(key('Outlines'), rootRef);
  } else if (output.catalog.get(key('PageMode')) === PDFName.of('UseOutlines'))
    output.catalog.set(key('PageMode'), PDFName.of('UseNone'));

  progress(0.75);
  const bytes = await output.save({ objectsPerTick: 32 });
  if (bytes.length > mutationPolicy.maxOutputBytes)
    throw new MutationError('memory-pressure');
  try {
    const reopened = await PDFDocument.load(bytes, {
      updateMetadata: false,
      throwOnInvalidObject: true,
    });
    if (reopened.getPageCount() !== pages.length) throw new Error();
    inspectCompatibility(reopened); // catches stale annotation ownership, destinations and outline references
    for (let i = 0; i < pages.length; i++) {
      const logical = pages[i]!,
        original = byId.get(logical.sourceId)!.pdf.getPage(logical.sourceIndex),
        actual = reopened.getPage(i);
      if (
        actual.getWidth() !== original.getWidth() ||
        actual.getHeight() !== original.getHeight() ||
        actual.getRotation().angle !==
          rotation(original.getRotation().angle, logical.rotation) ||
        (await contentDigest(reopened, actual)) !==
          originalDigests.get(pageKey(logical.sourceId, logical.sourceIndex))
      )
        throw new Error();
    }
  } catch {
    throw new MutationError('invalid-output');
  }
  progress(1);
  return { bytes: bytes as Uint8Array<ArrayBuffer>, warnings: [...warnings] };
}
