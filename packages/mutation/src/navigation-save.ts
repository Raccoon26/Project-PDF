import {
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFRef,
  type PDFDocument,
  type PDFObject,
} from 'pdf-lib';
import {
  CompatibilityError,
  MutationError,
  validateNavigation,
  type LogicalPage,
  type NavigationEdits,
  type NavigationTarget,
  type PageDestination,
} from '@pdf/pdf-core';
import {
  actionDestination,
  destinationName,
  inspectNavigationCompatibility,
  key,
  nameOf,
  textOf,
} from './compatibility';
import {
  authorOutlines,
  destinationTail,
  writeLabelRules,
  writeLink,
  writeNames,
  writeOutlines,
} from './navigation-pdf';
import { relatedAnnotations } from './annotation-pdf';

/** Resolve link slots before the shared annotation transaction can change annotation order. */
export function prepareNavigationSave(
  pdf: PDFDocument,
  pages: readonly LogicalPage[],
  edits: NavigationEdits,
): () => void {
  validateNavigation(edits);
  const compatibility = inspectNavigationCompatibility(pdf, true);
  const indices = new Map(pages.map((page, index) => [page.id, index]));
  const originalName = (name: string) =>
    edits.originalNames && Object.hasOwn(edits.originalNames, name)
      ? edits.originalNames[name]!
      : name;
  const names = new Set(
    edits.names?.map((item) => item.name) ?? compatibility.named.keys(),
  );
  const explicit = (target: PageDestination): PDFArray => {
    const index = indices.get(target.pageId);
    if (index === undefined) throw new MutationError('invalid-operation');
    return pdf.context.obj([
      pdf.getPage(index).ref,
      ...destinationTail(target),
    ]);
  };
  const symbolic = (name: string): PDFHexString => {
    if (!names.has(name)) throw new CompatibilityError('destination-invalid');
    return PDFHexString.fromText(name);
  };
  const target = (value: NavigationTarget | undefined) =>
    value?.kind === 'page'
      ? explicit(value)
      : value?.kind === 'named'
        ? symbolic(value.name)
        : undefined;
  const changes = pages.flatMap((logical, index) => {
    const replacements = edits.links?.[logical.id];
    if (!replacements && !edits.originalNames && !edits.names) return [];
    const page = pdf.getPage(index);
    const original =
      page.node.lookupMaybe(key('Annots'), PDFArray)?.asArray() ?? [];
    const bySlot = new Map(
      replacements?.flatMap((link) =>
        link.slot === undefined ? [] : [[link.slot, link] as const],
      ),
    );
    if (
      replacements &&
      bySlot.size !==
        replacements.filter((item) => item.slot !== undefined).length
    )
      throw new MutationError('invalid-operation');
    for (const slot of bySlot.keys()) {
      const dict = pdf.context.lookup(original[slot]);
      if (
        !(dict instanceof PDFDict) ||
        nameOf(dict.get(key('Subtype'))) !== 'Link'
      )
        throw new MutationError('invalid-operation');
    }
    const related = relatedAnnotations(pdf, original);
    const updates = new Map<PDFObject, PDFObject | null>();
    for (const [slot, entry] of original.entries()) {
      const dict = pdf.context.lookup(entry);
      if (
        !(dict instanceof PDFDict) ||
        nameOf(dict.get(key('Subtype'))) !== 'Link'
      )
        continue;
      const replacement = bySlot.get(slot);
      if (replacements && (!replacement || replacement.modified)) {
        if (
          related.has(dict) ||
          dict.has(key('StructParent')) ||
          dict.has(key('OC')) ||
          dict.has(key('AA'))
        )
          throw new CompatibilityError('annotation-relationship');
        updates.set(
          entry,
          replacement
            ? writeLink(
                pdf,
                page,
                replacement,
                target(replacement.target),
                dict.clone(),
              )
            : null,
        );
        continue;
      }
      const named = destinationName(pdf, dict);
      if (named === undefined) continue;
      const name = originalName(named);
      if (!names.has(name)) throw new CompatibilityError('destination-invalid');
      if (name !== named) {
        const clone = dict.clone();
        clone.delete(key('A'));
        clone.set(key('Dest'), symbolic(name));
        updates.set(entry, clone);
      }
    }
    const added = (replacements ?? []).flatMap((link) => {
      if (link.slot !== undefined) return [];
      if (!link.modified) throw new MutationError('invalid-operation');
      return [writeLink(pdf, page, link, target(link.target))];
    });
    return updates.size || added.length ? [{ page, updates, added }] : [];
  });
  return () => {
    for (const { page, updates, added } of changes) {
      const entries =
        page.node.lookupMaybe(key('Annots'), PDFArray)?.asArray() ?? [];
      const result = entries.flatMap((entry) => {
        const change = updates.get(entry);
        if (change === undefined) return [entry];
        if (change === null) return [];
        if (!(entry instanceof PDFRef)) return [change];
        pdf.context.assign(entry, change);
        return [entry];
      });
      result.push(...added.map((dict) => pdf.context.register(dict)));
      if (result.length) page.node.set(key('Annots'), pdf.context.obj(result));
      else page.node.delete(key('Annots'));
    }
    if (edits.names)
      writeNames(
        pdf,
        edits.names.map((item) => [item.name, explicit(item.target)]),
      );
    if (edits.bookmarks)
      writeOutlines(pdf, authorOutlines(pdf, edits.bookmarks, target));
    if (edits.labels)
      writeLabelRules(
        pdf,
        edits.labels
          .map((rule) => {
            const index = indices.get(rule.pageId);
            if (index === undefined)
              throw new MutationError('invalid-operation');
            return { ...rule, index };
          })
          .sort((a, b) => a.index - b.index),
      );
    const open = pdf.catalog.lookup(key('OpenAction'));
    const openName = textOf(
      open instanceof PDFDict ? open.lookup(key('D')) : open,
    );
    if (openName !== undefined && originalName(openName) !== openName)
      pdf.catalog.set(
        key('OpenAction'),
        pdf.context.obj({ S: 'GoTo', D: symbolic(originalName(openName)) }),
      );
  };
}

export function checkSavedNavigation(pdf: PDFDocument): void {
  const compatibility = inspectNavigationCompatibility(pdf, true);
  for (const p of pdf.getPages()) {
    for (const ref of p.node.lookupMaybe(key('Annots'), PDFArray)?.asArray() ??
      []) {
      const dict = pdf.context.lookup(ref);
      if (
        dict instanceof PDFDict &&
        nameOf(dict.get(key('Subtype'))) === 'Link'
      )
        actionDestination(pdf, dict, compatibility.destination);
    }
  }
  const open = pdf.catalog.lookup(key('OpenAction'));
  if (open)
    compatibility.destination(
      open instanceof PDFDict ? open.get(key('D')) : open,
    );
}
