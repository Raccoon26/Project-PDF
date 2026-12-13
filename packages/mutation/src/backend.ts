import type { FontProvider } from './text-layout';
import { degrees, PDFArray, type PDFDocument, type PDFObject } from 'pdf-lib';
import {
  isGraphic,
  orderedPageObjects,
  validateGraphicPlan,
  validateFormPlan,
  validateTextPlan,
  MutationError,
  normalizePageRotation,
  type CompatibilityWarning,
  type LogicalPage,
  type NavigationEdits,
  type DecorationPlan,
  type FormPlan,
} from '@pdf/pdf-core';
import { inspectCompatibility, key, scanObjects } from './compatibility';
import { inspectStructuralCompatibility } from './form-structure';
import { applyFormEdits, verifyFormEdits } from './form-save';
import { inspectForms } from './form-read';
import { readPageGeometry } from './page-geometry';
import { composePdf } from './composition-backend';
import { loadLocalPdf } from './load-pdf';
import { DecorationOutput } from './decoration-output';
import { GraphicOutput } from './graphic-output';
import { TextOutput } from './text-output';
import { readDecorationGraph } from './decoration-pdf';
import { requireNoHistoricalSignature } from './signature-structure';
import {
  annotationOnlyReason,
  samePageOrder,
  saveAnnotations,
} from './annotation-save';
/** The same capability gate and object serializer serve page management and composition. */
export async function loadEditable(bytes: Uint8Array): Promise<PDFDocument> {
  const pdf = await loadLocalPdf(bytes);
  inspectCompatibility(pdf);
  requireNoHistoricalSignature(bytes);
  return pdf;
}
export async function exportPages(
  bytes: Uint8Array,
  pages: readonly LogicalPage[],
  progress: (value: number) => void,
  warnings: (value: readonly CompatibilityWarning[]) => void = () => {},
  provideFont?: FontProvider,
  navigation?: NavigationEdits,
  keepLogicalTargets = false,
  decorations?: DecorationPlan,
  forms?: FormPlan,
): Promise<Uint8Array<ArrayBuffer>> {
  const pdf = await loadLocalPdf(bytes);
  const prepare = decorations
    ? () => {
        readDecorationGraph(pdf).strip();
        return new DecorationOutput(pdf, decorations, provideFont);
      }
    : undefined;
  const preservePageOrder = samePageOrder(pdf, pages, true);
  // Compose from the original graph whenever the plan targets logical pages.
  // A copy can still use its source appearance after the original is edited or removed.
  const outputForms = forms?.some(({ field }) =>
    field?.widgets.some(({ pageId }) => pageId),
  )
    ? forms
    : undefined;
  const sourceForms = outputForms ? undefined : forms;
  const rotateForms =
    preservePageOrder &&
    !forms?.length &&
    pages.some((page) => page.rotation) &&
    inspectForms(pdf).fields.some((field) => field.configurable);
  if (
    preservePageOrder &&
    !outputForms?.length &&
    (forms?.length || rotateForms)
  ) {
    scanObjects(pdf);
    requireNoHistoricalSignature(bytes);
    validateTextPlan(pages);
    validateGraphicPlan(pages);
    const graphics = pages.some((page) => page.graphics?.length)
      ? new GraphicOutput(pdf)
      : undefined;
    const text = pages.some((page) => page.addedText?.length)
      ? new TextOutput(
          pdf,
          provideFont ??
            (() => Promise.reject(new MutationError('unsupported-feature'))),
        )
      : undefined;
    const rotations = new Map<number, number>();
    return saveAnnotations(pdf, pages, progress, true, navigation, prepare, {
      async apply() {
        for (const [index, logical] of pages.entries()) {
          if (logical.rotation) {
            const page = pdf.getPage(index);
            const angle = normalizePageRotation(
              readPageGeometry(page).rotation + logical.rotation,
            );
            page.setRotation(degrees(angle));
            rotations.set(index, angle);
          }
          for (const object of orderedPageObjects(logical)) {
            const page = pdf.getPage(index);
            if (isGraphic(object)) await graphics!.append(page, object);
            else await text!.append(page, [object]);
          }
        }
        if (forms?.length) await applyFormEdits(pdf, forms, provideFont);
      },
      async verify(reloaded) {
        if (forms?.length) verifyFormEdits(reloaded, forms);
        for (const [index, rotation] of rotations) {
          if (readPageGeometry(reloaded.getPage(index)).rotation !== rotation)
            throw new MutationError('invalid-output');
        }
        await text?.verify(reloaded);
        graphics?.verify(reloaded);
      },
    });
  }
  let compatibility;
  try {
    compatibility = inspectStructuralCompatibility(pdf);
  } catch (error) {
    if (forms?.length) throw error;
    annotationOnlyReason(pdf, error);
    requireNoHistoricalSignature(bytes);
    return saveAnnotations(pdf, pages, progress, true, navigation, prepare);
  }
  requireNoHistoricalSignature(bytes);
  if (forms?.length)
    validateFormPlan(
      compatibility.form?.fields.map(({ field }) => field) ?? [],
      forms,
      pdf.getPageCount(),
    );
  let annotationSlots: readonly ReadonlyMap<PDFObject, number>[] | undefined;
  if (sourceForms?.length) {
    annotationSlots = pdf.getPages().map(
      (page) =>
        new Map(
          page.node
            .lookupMaybe(key('Annots'), PDFArray)
            ?.asArray()
            .map((value, slot) => [value, slot]),
        ),
    );
    // The object graph was validated above and is still unchanged.
    await applyFormEdits(pdf, sourceForms, provideFont, {
      status: 'ready',
      fields: compatibility.form?.fields ?? [],
    });
    await pdf.flush();
    compatibility = inspectStructuralCompatibility(pdf);
  }
  if (
    !outputForms?.length &&
    samePageOrder(pdf, pages) &&
    (navigation || decorations || pages.some((p) => p.annotations?.length))
  )
    return saveAnnotations(pdf, pages, progress, false, navigation, prepare);
  if (decorations) readDecorationGraph(pdf).strip();
  const result = await composePdf(
    [
      {
        id: 'document',
        name: '',
        pdf,
        compatibility,
        ...(annotationSlots ? { annotationSlots } : {}),
      },
    ],
    pages.map((page) => {
      if (page.kind !== 'source') return page;
      const { ownFormWidgets, ...rest } = page;
      return {
        ...rest,
        sourceId: 'document',
        ...(forms && ownFormWidgets ? { ownFormWidgets } : {}),
      };
    }),
    '',
    progress,
    provideFont,
    navigation,
    keepLogicalTargets,
    decorations,
    outputForms,
  );
  warnings(result.warnings);
  return result.bytes;
}
