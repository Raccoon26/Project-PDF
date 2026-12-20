import { localFont } from './text-font-assets';
import {
  MutationError,
  GeometryError,
  CompatibilityError,
  type CompatibilityWarning,
  mutationErrorCode,
  mutationPolicy,
} from '@pdf/pdf-core';
import { readPageGeometry } from './page-geometry';
import { exportPages } from './backend';
import { exportSearchablePdf } from './ocr-output';
import { loadLocalPdf } from './load-pdf';
import { readAnnotations } from './annotation-pdf';
import { annotationOnlyReason } from './annotation-save';
import { inspectNavigationCompatibility } from './compatibility';
import { inspectStructuralCompatibility } from './form-structure';
import { readNavigation } from './navigation-pdf';
import { countForeignWatermarks, readDecorationGraph } from './decoration-pdf';
import { inspectDigitalSignatures } from './signature-inspection';
import { inspectForms } from './form-read';
import type { WorkerInput, WorkerOutput } from './protocol';
let source: Uint8Array<ArrayBuffer> | undefined;
let start: Extract<WorkerInput, { kind: 'start' }> | undefined;
let offset = 0;
const send = (message: WorkerOutput, transfer: Transferable[] = []) =>
  postMessage(message, { transfer });
async function next(): Promise<void> {
  if (!source || !start) return;
  if (offset < source.length) {
    send({
      kind: 'read',
      offset,
      length: Math.min(mutationPolicy.chunkBytes, source.length - offset),
    });
    return;
  }
  try {
    const fingerprint = Array.from(
      new Uint8Array(await crypto.subtle.digest('SHA-256', source)),
      (byte) => byte.toString(16).padStart(2, '0'),
    ).join('');
    if (start.fingerprint && start.fingerprint !== fingerprint)
      throw new MutationError('invalid-pdf');
    if (start.ocr) {
      const bytes = await exportSearchablePdf(
        source,
        start.ocr,
        localFont,
        (value) => send({ kind: 'progress', value }),
      );
      send({ kind: 'result', bytes }, [bytes.buffer]);
    } else if (start.pages) {
      let warnings: readonly CompatibilityWarning[] = [];
      const bytes = await exportPages(
        source,
        start.pages,
        (value) => send({ kind: 'progress', value }),
        (value) => {
          warnings = value;
        },
        localFont,
        start.navigation,
        true,
        start.decorations,
        start.forms,
      );
      send({ kind: 'result', bytes, warnings }, [bytes.buffer]);
    } else {
      const pdf = await loadLocalPdf(source);
      const signatures = await inspectDigitalSignatures(pdf, source);
      if (signatures.status !== 'none') {
        send({
          kind: 'inspection',
          pageCount: pdf.getPageCount(),
          fingerprint,
          signatures,
          forms: inspectForms(pdf, true),
          editRestriction:
            signatures.status === 'certified'
              ? 'signature-certified'
              : signatures.status === 'empty'
                ? 'signature-field'
                : 'signature-signed',
        });
        return;
      }
      let capabilities, forms: ReturnType<typeof inspectForms>;
      try {
        const compatibility = inspectStructuralCompatibility(pdf);
        forms = {
          status: 'ready',
          fields: compatibility.form?.fields.map(({ field }) => field) ?? [],
        };
        capabilities = {
          compatibility: compatibility.summary,
          navigation: readNavigation(pdf, compatibility),
        };
      } catch (error) {
        forms = inspectForms(pdf);
        const preservesForms =
          error instanceof CompatibilityError &&
          (error.reason === 'forms-simple' ||
            error.reason === 'forms-complex') &&
          forms.status === 'ready' &&
          forms.fields.some((field) => field.editable || field.configurable);
        const annotationOnly = preservesForms
          ? error.reason
          : annotationOnlyReason(pdf, error);
        let navigation;
        try {
          navigation = readNavigation(
            pdf,
            inspectNavigationCompatibility(pdf, true),
          );
        } catch {
          /* Preserve the existing annotation capability if navigation is unsupported. */
        }
        capabilities = {
          annotationOnly,
          ...(navigation ? { navigation } : {}),
        };
      }
      send({
        kind: 'inspection',
        pageCount: pdf.getPageCount(),
        geometries: pdf.getPages().map(readPageGeometry),
        fingerprint,
        signatures,
        forms,
        ...capabilities,
        annotations: readAnnotations(pdf),
        decorations: readDecorationGraph(pdf).groups,
        foreignWatermarks: countForeignWatermarks(pdf),
      });
    }
  } catch (error) {
    send({
      kind: 'error',
      code: mutationErrorCode(error),
      ...(error instanceof CompatibilityError
        ? { reason: error.reason }
        : error instanceof GeometryError
          ? { reason: 'page-geometry-invalid' as const }
          : {}),
    });
  } finally {
    source = undefined;
    start = undefined;
  }
}
onmessage = (event: MessageEvent<WorkerInput>) => {
  try {
    if (event.data.kind === 'start') {
      if (
        start ||
        !Number.isSafeInteger(event.data.size) ||
        event.data.size < 1 ||
        event.data.size > mutationPolicy.maxSourceBytes
      ) {
        send({ kind: 'error', code: 'memory-pressure' });
        return;
      }
      start = event.data;
      source = new Uint8Array(start.size);
      offset = 0;
    } else {
      if (
        !source ||
        event.data.offset !== offset ||
        event.data.bytes.length > mutationPolicy.chunkBytes ||
        offset + event.data.bytes.length > source.length
      ) {
        send({ kind: 'error', code: 'invalid-pdf' });
        return;
      }
      source.set(event.data.bytes, offset);
      offset += event.data.bytes.length;
    }
    void next();
  } catch {
    send({ kind: 'error', code: 'memory-pressure' });
  }
};
