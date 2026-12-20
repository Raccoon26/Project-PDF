import type { JobContext } from '@pdf/core';
import {
  MutationError,
  CompatibilityError,
  type CompatibilityWarning,
  mutationPolicy,
  type LogicalPage,
  type MutationInspection,
  type PdfDocumentSource,
  type PdfMutationEngine,
  type NavigationEdits,
  type DecorationPlan,
  type FormPlan,
  type OcrTextLayerPage,
} from '@pdf/pdf-core';
import type { WorkerInput, WorkerOutput } from './protocol';
export { WorkerCompressionEngine } from './compression-engine';
/** One short-lived local Worker per inspection/export. Abort/timeout forcibly releases parser memory. */
export class WorkerMutationEngine implements PdfMutationEngine {
  warnings: readonly CompatibilityWarning[] = [];
  private fingerprints = new WeakMap<PdfDocumentSource, string>();
  exportOcr(
    source: PdfDocumentSource,
    layers: readonly OcrTextLayerPage[],
    context: JobContext,
    progress: (fraction: number) => void,
  ): Promise<Uint8Array<ArrayBuffer>> {
    if (!this.fingerprints.has(source))
      return Promise.reject(new MutationError('invalid-operation'));
    return this.run(
      source,
      context,
      undefined,
      progress,
      undefined,
      undefined,
      undefined,
      layers,
    ).then((result) => {
      if (result.kind !== 'result') throw new MutationError('invalid-output');
      return result.bytes;
    });
  }
  inspect(
    source: PdfDocumentSource,
    context: JobContext,
  ): Promise<MutationInspection> {
    return this.run(source, context, undefined, () => {}).then((result) => {
      if (result.kind !== 'inspection')
        throw new MutationError('invalid-output');
      if (result.editRestriction) this.fingerprints.delete(source);
      else this.fingerprints.set(source, result.fingerprint);
      return {
        pageCount: result.pageCount,
        ...(result.forms ? { forms: result.forms } : {}),
        ...(result.signatures ? { signatures: result.signatures } : {}),
        ...(result.editRestriction
          ? { editRestriction: result.editRestriction }
          : {}),
        ...(result.geometries ? { geometries: result.geometries } : {}),
        ...(result.annotations ? { annotations: result.annotations } : {}),
        ...(result.navigation ? { navigation: result.navigation } : {}),
        ...(result.decorations ? { decorations: result.decorations } : {}),
        ...(result.foreignWatermarks
          ? { foreignWatermarks: result.foreignWatermarks }
          : {}),
        ...(result.annotationOnly
          ? { annotationOnly: result.annotationOnly }
          : {}),
        ...(result.compatibility
          ? { compatibility: result.compatibility }
          : {}),
      };
    });
  }
  export(
    source: PdfDocumentSource,
    pages: readonly LogicalPage[],
    context: JobContext,
    progress: (value: number) => void,
    navigation?: NavigationEdits,
    decorations?: DecorationPlan,
    forms?: FormPlan,
  ): Promise<Uint8Array<ArrayBuffer>> {
    this.warnings = [];
    if (!this.fingerprints.has(source))
      return Promise.reject(new MutationError('invalid-operation'));
    return this.run(
      source,
      context,
      pages,
      progress,
      navigation,
      decorations,
      forms,
    ).then((result) => {
      if (result.kind !== 'result') throw new MutationError('invalid-output');
      this.warnings = result.warnings ?? [];
      return result.bytes;
    });
  }
  private run(
    source: PdfDocumentSource,
    context: JobContext,
    pages: readonly LogicalPage[] | undefined,
    progress: (value: number) => void,
    navigation?: NavigationEdits,
    decorations?: DecorationPlan,
    forms?: FormPlan,
    ocr?: readonly OcrTextLayerPage[],
  ): Promise<WorkerOutput> {
    if (context.signal.aborted)
      return Promise.reject(new MutationError('cancelled'));
    if (source.sizeBytes > mutationPolicy.maxSourceBytes)
      return Promise.reject(new MutationError('memory-pressure'));
    return new Promise((resolve, reject) => {
      const worker = new Worker(new URL('./worker.ts', import.meta.url), {
        type: 'module',
      });
      let settled = false;
      const finish = (result?: WorkerOutput, error?: MutationError) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        context.signal.removeEventListener('abort', aborted);
        worker.onmessage = null;
        worker.onerror = null;
        worker.onmessageerror = null;
        worker.terminate();
        if (error) reject(error);
        else resolve(result!);
      };
      const aborted = () => finish(undefined, new MutationError('cancelled'));
      const timer = setTimeout(
        () => finish(undefined, new MutationError('memory-pressure')),
        mutationPolicy.timeoutMs,
      );
      context.signal.addEventListener('abort', aborted, { once: true });
      const send = (message: WorkerInput, transfer: Transferable[] = []) =>
        worker.postMessage(message, transfer);
      worker.onerror = (event) => {
        event.preventDefault();
        finish(undefined, new MutationError('export-failed'));
      };
      worker.onmessageerror = () =>
        finish(undefined, new MutationError('invalid-output'));
      worker.onmessage = (event: MessageEvent<WorkerOutput>) => {
        const message = event.data;
        if (message.kind === 'read') {
          void source
            .readRange(message.offset, message.length, context)
            .then((chunk) => {
              if (!settled) {
                const bytes =
                  chunk.buffer instanceof ArrayBuffer &&
                  chunk.byteOffset === 0 &&
                  chunk.byteLength === chunk.buffer.byteLength
                    ? (chunk as Uint8Array<ArrayBuffer>)
                    : new Uint8Array(chunk);
                send({ kind: 'chunk', offset: message.offset, bytes }, [
                  bytes.buffer,
                ]);
              }
            })
            .catch(() =>
              finish(
                undefined,
                new MutationError(
                  context.signal.aborted ? 'cancelled' : 'invalid-pdf',
                ),
              ),
            );
        } else if (message.kind === 'progress') progress(message.value);
        else if (message.kind === 'error')
          finish(
            undefined,
            message.reason
              ? new CompatibilityError(message.reason)
              : new MutationError(message.code),
          );
        else finish(message);
      };
      send({
        kind: 'start',
        size: source.sizeBytes,
        ...(pages
          ? { pages, fingerprint: this.fingerprints.get(source)! }
          : {}),
        ...(navigation ? { navigation } : {}),
        ...(decorations ? { decorations } : {}),
        ...(forms?.length ? { forms } : {}),
        ...(ocr ? { ocr, fingerprint: this.fingerprints.get(source)! } : {}),
      });
    });
  }
}

export { WorkerCompositionEngine } from './composition-engine';

export { imageConversionEngine } from './image-session';

export { LocalTextEditor } from './text-session';
export { WorkerDocumentSecurityEngine } from './document-security-engine';
export { WorkerRedactionEngine } from './redaction-engine';
