import type { FontProvider } from './text-layout';
import { degrees, type PDFDocument } from 'pdf-lib';
import {
  isGraphic,
  orderedPageObjects,
  validateGraphicPlan,
  validateTextPlan,
  MutationError,
  normalizePageRotation,
  type CompatibilityWarning,
  type LogicalPage,
  type NavigationEdits,
  type DecorationPlan,
  type FormPlan,
} from '@pdf/pdf-core';
import { inspectCompatibility, scanObjects } from './compatibility';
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
  const rotateForms =
    pages.some((page) => page.rotation) &&
    inspectForms(pdf).fields.some((field) => field.configurable);
  if (forms?.length || rotateForms) {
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
    compatibility = inspectCompatibility(pdf);
  } catch (error) {
    annotationOnlyReason(pdf, error);
    requireNoHistoricalSignature(bytes);
    return saveAnnotations(pdf, pages, progress, true, navigation, prepare);
  }
  requireNoHistoricalSignature(bytes);
  if (
    samePageOrder(pdf, pages) &&
    (navigation || decorations || pages.some((p) => p.annotations?.length))
  )
    return saveAnnotations(pdf, pages, progress, false, navigation, prepare);
  if (decorations) readDecorationGraph(pdf).strip();
  const result = await composePdf(
    [{ id: 'document', name: '', pdf, compatibility }],
    pages.map((page) =>
      page.kind === 'source' ? { ...page, sourceId: 'document' } : page,
    ),
    '',
    progress,
    provideFont,
    navigation,
    keepLogicalTargets,
    decorations,
  );
  warnings(result.warnings);
  return result.bytes;
}
