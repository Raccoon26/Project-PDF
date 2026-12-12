import { GraphicOutput } from './graphic-output';
import { TextOutput } from './text-output';
import {
  checkedAnnotationChange,
  relatedAnnotations,
  writeAnnotation,
} from './annotation-pdf';
import type { FontProvider } from './text-layout';
import { readPageGeometry } from './page-geometry';
import {
  writeGeometry,
  transformContent,
  transformAnnotation,
  transformDestination,
  sameGeometry,
  validateEdit,
} from './geometry-output';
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
  type PDFObject,
} from 'pdf-lib';
import {
  CompatibilityError,
  MutationError,
  mutationPolicy,
  validateTextPlan,
  validateGraphicPlan,
  validateAnnotationPlan,
  orderedPageObjects,
  isGraphic,
  type CompatibilityWarning,
  type CompositionPage,
  type GeneratedBlankPage,
  type PdfPageGeometry,
  type PageGeometryEdit,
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
  pages: readonly (CompositionPage | GeneratedBlankPage)[],
  outputName: string,
  progress: (fraction: number) => void,
  provideFont?: FontProvider,
): Promise<{
  bytes: Uint8Array<ArrayBuffer>;
  warnings: readonly CompatibilityWarning[];
}> {
  if (!pages.length || pages.length > mutationPolicy.maxPages)
    throw new MutationError('invalid-operation');
  validateTextPlan(pages);
  validateGraphicPlan(pages);
  validateAnnotationPlan(pages);
  const byId = new Map(sources.map((s) => [s.id, s]));
  if (
    byId.size !== sources.length ||
    pages.some(
      (p) =>
        ![0, 90, 180, 270].includes(p.rotation) ||
        (p.kind !== 'generatedBlank' &&
          (!byId.has(p.sourceId) ||
            !Number.isInteger(p.sourceIndex) ||
            p.sourceIndex < 0 ||
            p.sourceIndex >= byId.get(p.sourceId)!.pdf.getPageCount() ||
            ![0, 90, 180, 270].includes(p.rotation))),
    )
  )
    throw new MutationError('invalid-operation');
  let used = sources.filter((s) =>
    pages.some((p) => p.kind === 'source' && p.sourceId === s.id),
  );
  if (!used.length) used = sources.slice(0, 1);
  if (!used.length) throw new MutationError('invalid-operation');
  const output = await PDFDocument.create({ updateMetadata: false });
  const textOutput = pages.some((page) => page.addedText?.length)
    ? new TextOutput(
        output,
        provideFont ??
          (() => Promise.reject(new MutationError('unsupported-feature'))),
      )
    : undefined;
  const graphicsOutput = pages.some((p) => p.graphics?.length)
    ? new GraphicOutput(output)
    : undefined;
  const appendObjects = async (
    page: PDFPage,
    logical: (typeof pages)[number],
  ) => {
    for (const object of orderedPageObjects(logical)) {
      if (isGraphic(object))
        await graphicsOutput!.append(page, object, logical.edit?.transform);
      else await textOutput!.append(page, [object], logical.edit?.transform);
    }
  };
  const copiers = new Map(
    used.map((s) => [s.id, PDFObjectCopier.for(s.pdf.context, output.context)]),
  );
  const warnings = new Set<CompatibilityWarning>();
  const instances = new Map<string, PDFRef>();
  const templates = new Map<string, PDFPage['node']>();
  const originalDigests = new Map<string, string>();
  const expectedDigests: string[] = [];
  const expectedGeometry: PdfPageGeometry[] = [];
  const instanceEdits = new Map<
    string,
    { edit: PageGeometryEdit; original: PdfPageGeometry }
  >();
  const pageKey = (sourceId: string, index: number) => `${sourceId}:${index}`;

  for (let i = 0; i < pages.length; i++) {
    const logical = pages[i]!;
    if (logical.kind === 'generatedBlank') {
      validateEdit(logical.edit);
      const page = output.addPage();
      const geometry = {
        ...logical.edit.geometry,
        rotation: rotation(logical.edit.geometry.rotation, logical.rotation),
      };
      writeGeometry(page, geometry);
      await appendObjects(page, logical);
      expectedGeometry.push(geometry);
      expectedDigests.push(await contentDigest(output, page));
      continue;
    }
    const source = byId.get(logical.sourceId)!;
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
    if ((await contentDigest(output, page)) !== originalDigests.get(identity))
      throw new MutationError('invalid-output');
    const originalGeometry = readPageGeometry(
      source.pdf.getPage(logical.sourceIndex),
    );
    const geometry = {
      ...(logical.edit?.geometry ?? originalGeometry),
      rotation: rotation(
        (logical.edit?.geometry ?? originalGeometry).rotation,
        logical.rotation,
      ),
    };
    writeGeometry(page, geometry);
    if (logical.edit) transformContent(page, logical.edit);
    await appendObjects(page, logical);
    expectedGeometry.push(geometry);
    expectedDigests.push(await contentDigest(output, page));
    if (!instances.has(identity) && logical.edit)
      instanceEdits.set(identity, {
        edit: logical.edit,
        original: originalGeometry,
      });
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
    const change = instanceEdits.get(pageKey(source.id, destination.index));
    const tail = change
      ? transformDestination(
          destination.tail,
          change.edit.transform,
          (Math.hypot(change.edit.transform[0], change.edit.transform[1]) *
            change.edit.geometry.userUnit) /
            change.original.userUnit,
        )
      : destination.tail;
    return output.context.obj([
      ref,
      ...tail.map((v) => copiers.get(source.id)!.copy(v)),
    ]);
  }
  for (let i = 0; i < pages.length; i++) {
    const logical = pages[i]!;
    const page = output.getPage(i);
    const newAnnotations = () =>
      (logical.annotations ?? []).flatMap((change) => {
        if (change.slot !== undefined || !change.value) return [];
        const dict = writeAnnotation(
          output,
          page,
          change.value,
          `${logical.id}-${change.id}`,
        );
        if (logical.edit)
          transformAnnotation(output, dict, logical.edit.transform);
        return [output.context.register(dict)];
      });
    if (logical.kind === 'generatedBlank') {
      if (logical.annotations?.some((change) => change.slot !== undefined))
        throw new MutationError('invalid-operation');
      const refs = newAnnotations();
      if (refs.length) page.node.set(key('Annots'), output.context.obj(refs));
      continue;
    }
    const source = byId.get(logical.sourceId)!;
    const originalPage = source.pdf.getPage(logical.sourceIndex);
    const originals =
      originalPage.node.lookupMaybe(key('Annots'), PDFArray)?.asArray() ?? [];
    const changes = new Map(
      (logical.annotations ?? []).flatMap((change) =>
        change.slot === undefined ? [] : [[change.slot, change] as const],
      ),
    );
    if ([...changes.keys()].some((slot) => slot >= originals.length))
      throw new MutationError('invalid-operation');
    if (!originals.length && !logical.annotations?.length) continue;
    const related = changes.size
      ? relatedAnnotations(source.pdf, originals)
      : new Set<PDFObject>();
    const copied = new Map<PDFDict, { dict: PDFDict; ref: PDFRef }>();
    for (const [slot, value] of originals.entries()) {
      const original = source.pdf.context.lookup(value) as PDFDict;
      const change = changes.get(slot);
      if (change) {
        checkedAnnotationChange(
          source.pdf,
          originalPage,
          value,
          slot,
          change,
          related,
        );
        if (!change.value) continue;
      }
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
      if (change?.value)
        writeAnnotation(output, page, change.value, change.id, dict);
      if (logical.edit)
        transformAnnotation(
          output,
          dict,
          logical.edit.transform,
          logical.edit.clip,
        );
      dict.set(key('P'), page.ref);
      if (target) dict.set(key('Dest'), target);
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
    const refs = [
      ...Array.from(copied.values(), (v) => v.ref),
      ...newAnnotations(),
    ];
    if (refs.length) page.node.set(key('Annots'), output.context.obj(refs));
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
            p.kind === 'generatedBlank'
              ? String(i + 1)
              : (byId.get(p.sourceId)!.compatibility.labels?.[p.sourceIndex] ??
                  String(p.sourceIndex + 1)),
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

  const annotationSignatures = output
    .getPages()
    .map((page) => annotationSignature(output, page));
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
    await textOutput?.verify(reopened);
    graphicsOutput?.verify(reopened);
    inspectCompatibility(reopened); // catches stale annotation ownership, destinations and outline references
    for (let i = 0; i < pages.length; i++) {
      const actual = reopened.getPage(i);
      if (
        annotationSignature(reopened, actual) !== annotationSignatures[i] ||
        !sameGeometry(readPageGeometry(actual), expectedGeometry[i]!) ||
        (await contentDigest(reopened, actual)) !== expectedDigests[i]
      )
        throw new Error();
    }
  } catch {
    throw new MutationError('invalid-output');
  }
  progress(1);
  return { bytes: bytes as Uint8Array<ArrayBuffer>, warnings: [...warnings] };
}

function annotationSignature(pdf: PDFDocument, page: PDFPage): string {
  const annotations = page.node.lookupMaybe(key('Annots'), PDFArray);
  return annotations
    ? annotations
        .asArray()
        .map((value) => pdf.context.lookup(value)?.toString())
        .join('\n')
    : '';
}
