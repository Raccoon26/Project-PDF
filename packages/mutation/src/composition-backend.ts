import { GraphicOutput } from './graphic-output';
import { DecorationOutput } from './decoration-output';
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
  PDFNumber,
  PDFObjectCopier,
  PDFPage,
  PDFStream,
  PDFRef,
  type PDFObject,
} from 'pdf-lib';
import {
  CompatibilityError,
  MutationError,
  mutationPolicy,
  validateTextPlan,
  validateGraphicPlan,
  validateAnnotationPlan,
  validateNavigation,
  orderedPageObjects,
  isGraphic,
  type CompatibilityWarning,
  type CompositionPage,
  type GeneratedBlankPage,
  type PdfPageGeometry,
  type PageGeometryEdit,
  type NavigationEdits,
  type DecorationPlan,
  type NavigationTarget,
  type PageDestination,
  type FormPlan,
} from '@pdf/pdf-core';
import {
  actionDestination,
  destinationName,
  key,
  nameOf,
  textOf,
  type Destination,
  type Outline,
} from './compatibility';
import { FormRemapper } from './form-remap';
import { readFormGraph } from './form-read';
import { applyFormEdits, verifyFormEdits } from './form-save';
import { bindOutputForms } from './output-form-plan';
import {
  inspectStructuralCompatibility,
  type StructuralCompatibility,
} from './form-structure';
import {
  authorOutlines,
  destinationTail,
  writeLabelRules,
  writeLink,
  writeNames,
  writeOutlines,
  type OutputOutline,
} from './navigation-pdf';

export interface ParsedSource {
  readonly id: string;
  readonly name: string;
  readonly pdf: PDFDocument;
  readonly compatibility: StructuralCompatibility;
  readonly annotationSlots?: readonly ReadonlyMap<PDFObject, number>[];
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
    if (!(stream instanceof PDFStream)) throw new MutationError('invalid-pdf');
    const content = stream.getContents();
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
  navigation?: NavigationEdits,
  keepLogicalTargets = false,
  decorations?: DecorationPlan,
  outputForms?: FormPlan,
): Promise<{
  bytes: Uint8Array<ArrayBuffer>;
  warnings: readonly CompatibilityWarning[];
}> {
  if (!pages.length || pages.length > mutationPolicy.maxPages)
    throw new MutationError('invalid-operation');
  validateTextPlan(pages);
  validateGraphicPlan(pages);
  validateAnnotationPlan(pages);
  if (navigation) validateNavigation(navigation);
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
  const decorationOutput = decorations
    ? new DecorationOutput(
        output,
        decorations,
        provideFont,
        graphicsOutput,
        textOutput,
      )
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
    await decorationOutput?.append(page, logical.id);
  };
  const copiers = new Map(
    used.map((s) => [s.id, PDFObjectCopier.for(s.pdf.context, output.context)]),
  );
  const warnings = new Set<CompatibilityWarning>();
  const forms = new FormRemapper(output);
  used.forEach(({ id, compatibility }, index) => {
    if (compatibility.form)
      forms.addSource(id, compatibility.form, copiers.get(id)!, index);
  });
  const instances = new Map<string, PDFRef>();
  const logicalInstances = new Map<
    string,
    { page: PDFPage; edit?: PageGeometryEdit; original: PdfPageGeometry }
  >();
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
      logicalInstances.set(logical.id, {
        page,
        original: geometry,
        edit: logical.edit,
      });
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
    forms.addPage(logical, page);
    logicalInstances.set(logical.id, {
      page,
      original: originalGeometry,
      ...(logical.edit ? { edit: logical.edit } : {}),
    });
    if (!instances.has(identity)) instances.set(identity, ref);
    if (i % 32 === 0) {
      progress(0.15 + (i / pages.length) * 0.45);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }
  if (outputForms?.length && sources.length !== 1)
    throw new MutationError('invalid-operation');
  forms.build(warnings, pages, outputForms);
  function mapped(
    source: ParsedSource,
    destination: Destination,
  ): PDFArray | undefined {
    const logical = keepLogicalTargets
      ? logicalInstances.get(String(destination.index + 1))
      : undefined;
    const ref = keepLogicalTargets
      ? logical?.page.ref
      : instances.get(pageKey(source.id, destination.index));
    if (!ref) {
      warnings.add('removed-destination');
      return undefined;
    }
    const change = keepLogicalTargets
      ? logical
      : instanceEdits.get(pageKey(source.id, destination.index));
    const tail = change?.edit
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
  const explicit = (target: PageDestination): PDFArray | undefined => {
    const instance = logicalInstances.get(target.pageId);
    if (!instance) {
      warnings.add('removed-destination');
      return undefined;
    }
    const { page, edit, original } = instance;
    const tail = destinationTail(target);
    const transformed = edit
      ? transformDestination(
          tail,
          edit.transform,
          (Math.hypot(edit.transform[0], edit.transform[1]) *
            edit.geometry.userUnit) /
            original.userUnit,
        )
      : tail;
    return output.context.obj([page.ref, ...transformed]);
  };
  const names: [string, PDFObject][] = [];
  const exportedNames = new Map<string, Set<string>>();
  const outputNameFor = (source: ParsedSource, name: string) =>
    used.length === 1 ? name : `${source.id}:${name}`;
  if (navigation?.names) {
    for (const named of navigation.names) {
      const value = explicit(named.target);
      if (value) names.push([named.name, value]);
    }
    exportedNames.set(used[0]!.id, new Set(names.map(([name]) => name)));
  } else {
    for (const source of used) {
      const exported = new Set<string>();
      for (const [name, value] of source.compatibility.named) {
        const dest = mapped(source, source.compatibility.destination(value));
        if (!dest) continue;
        names.push([outputNameFor(source, name), dest]);
        exported.add(name);
      }
      exportedNames.set(source.id, exported);
    }
  }
  writeNames(output, names);
  const symbolic = (
    source: ParsedSource,
    name: string,
    original = false,
  ): PDFHexString | undefined => {
    if (
      original &&
      navigation?.originalNames &&
      Object.hasOwn(navigation.originalNames, name)
    )
      name = navigation.originalNames[name]!;
    if (exportedNames.get(source.id)?.has(name))
      return PDFHexString.fromText(outputNameFor(source, name));
    warnings.add('removed-destination');
    return undefined;
  };
  const linkTarget = (
    target: NavigationTarget | undefined,
  ): PDFObject | undefined =>
    target?.kind === 'page'
      ? explicit(target)
      : target?.kind === 'named'
        ? symbolic(used[0]!, target.name)
        : undefined;
  for (let i = 0; i < pages.length; i++) {
    const logical = pages[i]!;
    const page = output.getPage(i);
    const links = navigation?.links?.[logical.id];
    const replacements = new Map(
      links?.flatMap((link) =>
        link.slot === undefined ? [] : [[link.slot, link] as const],
      ),
    );
    if (
      links &&
      replacements.size !==
        links.filter((link) => link.slot !== undefined).length
    )
      throw new MutationError('invalid-operation');
    const newLinks = () =>
      (links ?? []).flatMap((link) => {
        if (link.slot !== undefined) return [];
        if (!link.modified) throw new MutationError('invalid-operation');
        const target = linkTarget(link.target);
        if (!target && link.target?.kind !== 'url') return [];
        const dict = writeLink(output, page, link, target);
        if (logical.edit)
          transformAnnotation(output, dict, logical.edit.transform);
        return [output.context.register(dict)];
      });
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
      if (replacements.size) throw new MutationError('invalid-operation');
      const refs = [
        ...forms.sessionPageWidgets(page.ref),
        ...newAnnotations(),
        ...newLinks(),
      ];
      if (refs.length) page.node.set(key('Annots'), output.context.obj(refs));
      continue;
    }
    const source = byId.get(logical.sourceId)!;
    const originalPage = source.pdf.getPage(logical.sourceIndex);
    const originals =
      originalPage.node.lookupMaybe(key('Annots'), PDFArray)?.asArray() ?? [];
    const priorSlots = source.annotationSlots?.[logical.sourceIndex];
    const annotated = new Map(
      originals.flatMap((value, index) => {
        const slot = priorSlots ? priorSlots.get(value) : index;
        return slot === undefined ? [] : [[slot, value] as const];
      }),
    );
    const changes = new Map(
      (logical.annotations ?? []).flatMap((change) =>
        change.slot === undefined ? [] : [[change.slot, change] as const],
      ),
    );
    if (
      [...changes.keys()].some((slot) => !annotated.has(slot)) ||
      [...replacements.keys()].some(
        (slot) =>
          !Number.isInteger(slot) ||
          slot < 0 ||
          !(
            source.pdf.context.lookup(annotated.get(slot)) instanceof PDFDict
          ) ||
          nameOf(
            (source.pdf.context.lookup(annotated.get(slot)) as PDFDict).get(
              key('Subtype'),
            ),
          ) !== 'Link',
      )
    )
      throw new MutationError('invalid-operation');
    const sessionWidgets = forms.sessionPageWidgets(page.ref);
    if (
      !originals.length &&
      !logical.annotations?.length &&
      !links?.length &&
      !sessionWidgets.length
    )
      continue;
    const related = changes.size
      ? relatedAnnotations(source.pdf, originals)
      : new Set<PDFObject>();
    const copied = new Map<PDFDict, { dict: PDFDict; ref: PDFRef }>();
    const refs: PDFRef[] = [];
    for (const [index, value] of originals.entries()) {
      const slot = priorSlots ? priorSlots.get(value) : index;
      const original = source.pdf.context.lookup(value) as PDFDict;
      const change = slot === undefined ? undefined : changes.get(slot);
      const isLink = nameOf(original.get(key('Subtype'))) === 'Link';
      const replacement =
        slot === undefined ? undefined : replacements.get(slot);
      if (nameOf(original.get(key('Subtype'))) === 'Widget') {
        if (!(value instanceof PDFRef) || change || replacement)
          throw new MutationError('invalid-operation');
        if (!logical.ownFormWidgets) refs.push(forms.widget(page.ref, value));
        continue;
      }
      if (isLink && links && !replacement) continue;
      if (change) {
        checkedAnnotationChange(
          source.pdf,
          originalPage,
          value,
          slot!,
          change,
          related,
        );
        if (!change.value) continue;
      }
      const dest = replacement?.modified
        ? undefined
        : actionDestination(
            source.pdf,
            original,
            source.compatibility.destination,
          );
      const named =
        navigation && dest ? destinationName(source.pdf, original) : undefined;
      const target = replacement?.modified
        ? linkTarget(replacement.target)
        : named !== undefined
          ? symbolic(source, named, true)
          : dest
            ? mapped(source, dest)
            : undefined;
      // Missing target: remove this link, never point at an unrelated page or retain stale references.
      if (
        (!target && dest) ||
        (replacement?.modified && !target && replacement.target?.kind !== 'url')
      )
        continue;
      const detached = original.clone();
      for (const field of ['P', 'Dest', 'Parent', 'Popup'])
        detached.delete(key(field));
      if (dest || replacement?.modified) detached.delete(key('A'));
      const dict = copiers.get(source.id)!.copy(detached);
      if (change?.value)
        writeAnnotation(output, page, change.value, change.id, dict);
      else if (replacement?.modified)
        writeLink(output, page, replacement, target, dict);
      if (logical.edit)
        transformAnnotation(
          output,
          dict,
          logical.edit.transform,
          logical.edit.clip,
        );
      dict.set(key('P'), page.ref);
      if (target) dict.set(key('Dest'), target);
      const ref = output.context.register(dict);
      copied.set(original, { dict, ref });
      refs.push(ref);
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
    refs.push(...sessionWidgets, ...newAnnotations(), ...newLinks());
    if (refs.length) page.node.set(key('Annots'), output.context.obj(refs));
  }

  const first = used[0]!,
    firstCopier = copiers.get(first.id)!;
  const layered = used.filter((source) => source.compatibility.optionalContent);
  if (layered.length > 1)
    throw new CompatibilityError('catalog-conflict', 'OCProperties');
  const layeredSource = layered[0];
  if (layeredSource)
    output.catalog.set(
      key('OCProperties'),
      copiers
        .get(layeredSource.id)!
        .copy(layeredSource.compatibility.optionalContent!),
    );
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
    const name = navigation
      ? textOf(
          first.pdf.context.lookup(
            value instanceof PDFDict ? value.get(key('D')) : open,
          ),
        )
      : undefined;
    const symbol = name === undefined ? undefined : symbolic(first, name, true);
    const result =
      name === undefined
        ? mapped(first, dest)
        : symbol && output.context.obj({ S: 'GoTo', D: symbol });
    if (result) output.catalog.set(key('OpenAction'), result);
  }

  const unchangedLabelOrder =
    used.length === 1 &&
    pages.length === first.pdf.getPageCount() &&
    pages.every((page, i) => page.kind === 'source' && page.sourceIndex === i);
  if (
    navigation?.labels ||
    (keepLogicalTargets && first.compatibility.labelRules.length) ||
    (unchangedLabelOrder && first.compatibility.labelRules.length)
  ) {
    const indices = new Map(pages.map((page, i) => [page.id, i]));
    const rulePlan =
      navigation?.labels ??
      (keepLogicalTargets ? first.compatibility.labelRules : undefined);
    const rules = rulePlan
      ? rulePlan
          .flatMap((rule) => {
            const index = indices.get(rule.pageId);
            return index === undefined ? [] : [{ ...rule, index }];
          })
          .sort((a, b) => a.index - b.index)
      : first.compatibility.labelRules;
    writeLabelRules(output, rules);
  } else if (used.some((s) => s.compatibility.labels)) {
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

  function remapOutline(
    source: ParsedSource,
    items: readonly Outline[],
  ): OutputOutline[] {
    return items.flatMap((item) => {
      const dest =
        navigation && item.named !== undefined
          ? symbolic(source, item.named, true)
          : item.destination
            ? mapped(source, item.destination)
            : undefined;
      const children = remapOutline(source, item.children);
      if (!dest && !children.length) return [];
      const copier = copiers.get(source.id)!;
      return [
        {
          title: copier.copy(item.title),
          children,
          expanded: item.expanded,
          ...(dest ? { destination: dest } : {}),
          ...(item.color ? { color: copier.copy(item.color) } : {}),
          ...(item.flags ? { flags: copier.copy(item.flags) } : {}),
        },
      ];
    });
  }
  const outlineItems = navigation?.bookmarks
    ? authorOutlines(output, navigation.bookmarks, linkTarget)
    : used.flatMap((source) => {
        const children = remapOutline(source, source.compatibility.outlines);
        return used.length > 1 && children.length
          ? [{ title: PDFHexString.fromText(source.name), children }]
          : children;
      });
  writeOutlines(output, outlineItems);

  let boundForms: FormPlan | undefined;
  if (outputForms?.length) {
    const graph = readFormGraph(output);
    boundForms = bindOutputForms(
      output,
      pages,
      outputForms,
      graph,
      forms,
      warnings,
    );
    if (boundForms.length) {
      await applyFormEdits(output, boundForms, provideFont, graph);
      const flattenedPages = new Set(
        boundForms.flatMap(({ field, flatten }) =>
          field && flatten
            ? field.widgets.map(({ pageIndex }) => pageIndex)
            : [],
        ),
      );
      for (const index of flattenedPages)
        expectedDigests[index] = await contentDigest(
          output,
          output.getPage(index),
        );
    }
  }

  const annotationSignatures = output
    .getPages()
    .map((page) => annotationSignature(output, page));
  progress(0.75);
  const bytes = await output.save({
    objectsPerTick: 32,
    updateFieldAppearances: false,
  });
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
    await decorationOutput?.verify(reopened);
    const { form } = inspectStructuralCompatibility(reopened);
    forms.verify(reopened, form, new Set(boundForms?.map(({ id }) => id)));
    if (boundForms?.length) verifyFormEdits(reopened, boundForms);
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
