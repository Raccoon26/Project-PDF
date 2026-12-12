import {
  CompatibilityError,
  MutationError,
  mutationPolicy,
  validateAnnotationPlan,
  type CapabilityReason,
  type LogicalPage,
  type NavigationEdits,
} from '@pdf/pdf-core';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFRawStream,
  PDFRef,
  PDFStream,
  type PDFObject,
} from 'pdf-lib';
import {
  checkedAnnotationChange,
  relatedAnnotations,
  writeAnnotation,
} from './annotation-pdf';
import {
  actionDestination,
  inspectCompatibility,
  key,
  nameOf,
  scanObjects,
} from './compatibility';
import { checkSavedNavigation, prepareNavigationSave } from './navigation-save';
import type { DecorationOutput } from './decoration-output';

/** A second, strictly page-order-preserving path for files whose document graph cannot be remapped. */
export function annotationOnlyReason(
  pdf: PDFDocument,
  error: unknown,
): CapabilityReason {
  if (
    !(error instanceof CompatibilityError) ||
    (![
      'annotation-unsupported',
      'forms-simple',
      'forms-complex',
      'layered',
      'tagged',
    ].includes(error.reason) &&
      !(error.reason === 'catalog-unknown' && error.feature === 'Names') &&
      !(error.reason === 'annotation-relationship' && error.feature === 'IRT'))
  )
    throw error;
  scanObjects(pdf);
  if (pdf.catalog.has(key('AA'))) throw error;
  const open = pdf.catalog.lookup(key('OpenAction'));
  if (
    open instanceof PDFDict &&
    (nameOf(open.get(key('S'))) !== 'GoTo' || open.has(key('Next')))
  )
    throw error;
  const owned = new Set<PDFObject>();
  const complexForm = error.reason === 'forms-complex';
  if (complexForm) {
    const form = pdf.catalog.lookupMaybe(key('AcroForm'), PDFDict);
    if (
      !form ||
      form.get(key('NeedAppearances'))?.toString() === 'true' ||
      form.has(key('CO'))
    )
      throw error;
  }
  let hasStableWidget = false;
  let count = 0;
  for (const page of pdf.getPages()) {
    if (page.node.has(key('AA'))) throw error;
    const array = page.node.lookup(key('Annots'));
    if (!array) continue;
    if (!(array instanceof PDFArray)) throw error;
    const local = new Set(
      array.asArray().map((entry) => pdf.context.lookup(entry)),
    );
    for (const entry of array.asArray()) {
      if (++count > 20_000) throw error;
      const dict = pdf.context.lookup(entry);
      if (
        !(dict instanceof PDFDict) ||
        owned.has(dict) ||
        dict.has(key('AA')) ||
        (dict.has(key('P')) && dict.get(key('P')) !== page.ref)
      )
        throw error;
      const subtype = nameOf(dict.lookup(key('Subtype')));
      if (complexForm && subtype === 'Widget') {
        const field = dict.has(key('Parent'))
          ? dict.lookup(key('Parent'))
          : dict;
        const appearance = dict
          .lookupMaybe(key('AP'), PDFDict)
          ?.lookup(key('N'));
        if (
          !(field instanceof PDFDict) ||
          !['Tx', 'Btn', 'Ch'].includes(nameOf(field.get(key('FT'))) ?? '') ||
          !field.has(key('V')) ||
          !(appearance instanceof PDFStream || appearance instanceof PDFDict)
        )
          throw error;
        hasStableWidget = true;
      }
      const neighbors =
        subtype === 'Popup' ? ['Parent', 'IRT', 'Popup'] : ['IRT', 'Popup'];
      if (
        neighbors.some(
          (field) =>
            dict.has(key(field)) && !local.has(dict.lookup(key(field))),
        )
      )
        throw error;
      if (
        [
          'RichMedia',
          'Screen',
          'Sound',
          'Movie',
          '3D',
          'FileAttachment',
        ].includes(subtype ?? '')
      )
        throw error;
      const action = dict.lookup(key('A'));
      if (action) {
        if (!(action instanceof PDFDict) || action.has(key('Next')))
          throw error;
        const kind = nameOf(action.get(key('S')));
        if (kind === 'URI')
          actionDestination(pdf, dict, () => {
            throw error;
          });
        else if (kind !== 'GoTo') throw error;
      }
      owned.add(dict);
    }
  }
  if (complexForm && !hasStableWidget) throw error;
  return error.reason;
}

export function samePageOrder(
  pdf: PDFDocument,
  pages: readonly LogicalPage[],
  allowPageObjects = false,
): boolean {
  return (
    pages.length === pdf.getPageCount() &&
    pages.every(
      (p, i) =>
        p.kind === 'source' &&
        p.sourceIndex === i &&
        p.formReplica === undefined &&
        (!p.rotation ||
          (allowPageObjects && [90, 180, 270].includes(p.rotation))) &&
        !p.edit &&
        (allowPageObjects || (!p.addedText?.length && !p.graphics?.length)),
    )
  );
}

export function countIndirectReferences(
  pdf: PDFDocument,
  targets: ReadonlySet<PDFRef>,
  ignore: ReadonlySet<PDFRef> = new Set(),
) {
  const counts = new Map<PDFRef, number>();
  const seen = new Set<PDFObject>();
  const stack = pdf.context
    .enumerateIndirectObjects()
    .filter(([ref]) => !ignore.has(ref))
    .map(([, object]) => object);
  while (stack.length) {
    const item = stack.pop()!;
    if (item instanceof PDFRef) {
      if (targets.has(item)) counts.set(item, (counts.get(item) ?? 0) + 1);
    } else if (!seen.has(item)) {
      seen.add(item);
      if (item instanceof PDFDict) {
        for (const [, value] of item.entries()) stack.push(value);
      } else if (item instanceof PDFArray) {
        for (const value of item.asArray()) stack.push(value);
      } else if (item instanceof PDFStream) stack.push(item.dict);
    }
  }
  return counts;
}

export async function saveAnnotations(
  pdf: PDFDocument,
  pages: readonly LogicalPage[],
  progress: (fraction: number) => void,
  restricted: boolean,
  navigation?: NavigationEdits,
  prepareDecorations?: () => DecorationOutput,
  formEdit?: {
    apply(): Promise<void>;
    verify(reloaded: PDFDocument): Promise<void>;
  },
): Promise<Uint8Array<ArrayBuffer>> {
  if (
    !samePageOrder(pdf, pages, !!formEdit) ||
    (!navigation &&
      !prepareDecorations &&
      !formEdit &&
      !pages.some((p) => p.annotations?.length))
  )
    throw new MutationError('invalid-operation');
  validateAnnotationPlan(pages);
  const editNavigation = navigation
    ? prepareNavigationSave(pdf, pages, navigation)
    : undefined;
  const originals = pdf.getPages();
  const deleted = new Set<PDFRef>();
  const plans = pages.flatMap((page, index) => {
    if (!page.annotations?.length) return [];
    const target = originals[index]!;
    const array = target.node.lookup(key('Annots'));
    if (array && !(array instanceof PDFArray))
      throw new MutationError('invalid-pdf');
    const entries = array?.asArray() ?? [];
    const related = relatedAnnotations(pdf, entries);
    const bySlot = new Map(
      page.annotations.flatMap((a) =>
        a.slot === undefined ? [] : [[a.slot, a] as const],
      ),
    );
    for (const [slot, change] of bySlot) {
      const entry = entries[slot];
      if (!(entry instanceof PDFRef))
        throw new MutationError('invalid-operation');
      checkedAnnotationChange(pdf, target, entry, slot, change, related);
      if (!change.value) deleted.add(entry);
    }
    return [{ page, target, entries, bySlot }];
  });
  const counts = deleted.size
    ? countIndirectReferences(pdf, deleted)
    : new Map<PDFRef, number>();
  if ([...deleted].some((ref) => counts.get(ref) !== 1))
    throw new CompatibilityError('annotation-relationship');
  for (const { target, page, entries, bySlot } of plans) {
    const refs = entries.flatMap((entry, slot) => {
      const change = bySlot.get(slot);
      if (!change) return [entry];
      const ref = entry as PDFRef;
      if (!change.value) {
        pdf.context.delete(ref);
        return [];
      }
      const dict = pdf.context.lookup(ref, PDFDict).clone();
      pdf.context.assign(
        ref,
        writeAnnotation(pdf, target, change.value, change.id, dict),
      );
      return [ref];
    });
    for (const a of page.annotations ?? []) {
      if (a.slot !== undefined || !a.value) continue;
      refs.push(
        pdf.context.register(
          writeAnnotation(pdf, target, a.value, `${page.id}-${a.id}`),
        ),
      );
    }
    if (refs.length) target.node.set(key('Annots'), pdf.context.obj(refs));
    else target.node.delete(key('Annots'));
  }
  editNavigation?.();
  await formEdit?.apply();
  const decorations = prepareDecorations?.();
  if (decorations) {
    for (const [i, page] of originals.entries()) {
      await decorations.append(page, pages[i]!.id);
      if (i % 32 === 0) {
        progress(0.15 + (0.5 * i) / originals.length);
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    }
  }
  progress(0.66);
  const bytes = await pdf.save({
    updateFieldAppearances: false,
    objectsPerTick: 32,
  });
  if (bytes.length > mutationPolicy.maxOutputBytes)
    throw new MutationError('memory-pressure');
  try {
    const reloaded = await PDFDocument.load(bytes, {
      updateMetadata: false,
      throwOnInvalidObject: true,
    });
    if (
      reloaded.getPageCount() !== originals.length ||
      reloaded.context.trailerInfo.Root !== pdf.context.trailerInfo.Root
    )
      throw new Error();
    if (restricted) {
      scanObjects(reloaded);
      if (navigation) checkSavedNavigation(reloaded);
    } else inspectCompatibility(reloaded);
    await decorations?.verify(reloaded);
    await formEdit?.verify(reloaded);
    for (const [ref, expected] of pdf.context.enumerateIndirectObjects()) {
      const actual = reloaded.context.lookup(ref);
      if (expected instanceof PDFStream) {
        const contents = expected.getContents();
        if (
          !(actual instanceof PDFRawStream) ||
          expected.dict.toString() !== actual.dict.toString() ||
          contents.length !== actual.contents.length ||
          !contents.every((byte, index) => byte === actual.contents[index])
        )
          throw new Error();
      } else if (expected.toString() !== actual?.toString()) throw new Error();
    }
    if ([...deleted].some((ref) => reloaded.context.lookup(ref)))
      throw new Error();
  } catch {
    throw new MutationError('invalid-output');
  }
  progress(1);
  return bytes as Uint8Array<ArrayBuffer>;
}
