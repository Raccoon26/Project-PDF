import { extractText } from './text';
import { DocumentJobs } from './document-jobs';
import {
  getDocument,
  PDFDataRangeTransport,
  PDFWorker,
  PasswordResponses,
  AnnotationMode,
  OPS,
  type PDFDocumentLoadingTask,
  type PDFDocumentProxy,
  type RenderTask,
} from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  PdfError,
  visibleSize,
  pdfToVisible,
  multiplyMatrices,
  transformBox,
  throwIfCancelled,
  type PdfDocumentSource,
  type PdfLoadEvents,
  type PdfLoadTask,
  type PdfViewerDocument,
  type PdfViewerEngine,
  type DocumentId,
  type LocalDocumentSource,
  type PdfCanvasRequest,
  type PageMatrix,
} from '@pdf/pdf-core';
import type { JobContext } from '@pdf/core';
import { mapPdfJsError } from './errors';

const CHUNK_BYTES = 256 * 1024;
const MAX_RANGE_BYTES = 4 * 1024 * 1024;
/** Bounded local range reads; PDF.js receives transferred buffers, never a document URL. */
class LocalRangeTransport extends PDFDataRangeTransport {
  private requests: { begin: number; end: number }[] = [];
  private running = false;
  private stopped = false;
  constructor(
    private source: PdfDocumentSource,
    private context: JobContext,
    private fail: (error: PdfError) => void,
  ) {
    super(source.sizeBytes, null, true);
  }
  override requestDataRange(begin: number, end: number): void {
    if (this.stopped) return;
    if (
      this.requests.length >= 32 ||
      end - begin > MAX_RANGE_BYTES ||
      begin < 0 ||
      end > this.source.sizeBytes ||
      end <= begin
    ) {
      this.fail(new PdfError('resource-limit'));
      return;
    }
    this.requests.push({ begin, end });
    void this.pump();
  }
  private async pump(): Promise<void> {
    if (this.running || this.stopped) return;
    this.running = true;
    try {
      while (this.requests.length && !this.stopped) {
        const { begin, end } = this.requests.shift()!;
        let bytes: Uint8Array;
        if (end - begin <= CHUNK_BYTES)
          bytes = await this.source.readRange(begin, end - begin, this.context);
        else {
          bytes = new Uint8Array(end - begin);
          for (let offset = begin; offset < end; offset += CHUNK_BYTES) {
            throwIfCancelled(this.context.signal);
            bytes.set(
              await this.source.readRange(
                offset,
                Math.min(CHUNK_BYTES, end - offset),
                this.context,
              ),
              offset - begin,
            );
          }
        }
        throwIfCancelled(this.context.signal);
        if (!this.stopped) this.onDataRange(begin, bytes);
      }
    } catch (error) {
      if (!this.stopped) this.fail(mapPdfJsError(error, 'file-read'));
    } finally {
      this.running = false;
    }
  }
  override abort(): void {
    this.stopped = true;
    this.requests = [];
  }
}

export class PdfJsEngine implements PdfViewerEngine {
  readonly id = 'pdfjs-local';
  readonly capabilities = new Set(['render'] as const);
  constructor(private readonly assetsBase: string) {}
  open(
    source: LocalDocumentSource,
    context: JobContext,
  ): Promise<PdfViewerDocument> {
    const named: PdfDocumentSource = {
      name: '',
      sizeBytes: source.sizeBytes,
      readRange: source.readRange.bind(source),
      close: source.close.bind(source),
    };
    return this.createLoad(named, context, {}).promise;
  }
  createLoad(
    source: PdfDocumentSource,
    context: JobContext,
    events: PdfLoadEvents,
  ): PdfLoadTask {
    throwIfCancelled(context.signal);
    const nativeWorker = new Worker(workerUrl, {
      type: 'module',
      name: 'local-pdf-parser',
    });
    const worker = PDFWorker.create({ port: nativeWorker });
    // Initialized after cleanup closures so synchronous engine failure can terminate its worker.
    let loading: PDFDocumentLoadingTask | undefined;
    let passwordCallback: ((password: string) => void) | undefined;
    let destroyed = false;
    let destruction: Promise<void> | undefined;
    let fatal: PdfError | undefined;
    const jobs = new DocumentJobs();
    let rejectFailure: (error: PdfError) => void = () => {};
    const failure = new Promise<never>((_, reject) => {
      rejectFailure = reject;
    });
    const onAbort = () => fail(new PdfError('cancelled'));
    const destroy = (): Promise<void> => {
      if (destruction) return destruction;
      destroyed = true;
      passwordCallback = undefined;
      range.abort();
      context.signal.removeEventListener('abort', onAbort);
      rejectFailure(fatal ?? new PdfError('cancelled'));
      // Terminate the owned worker even if a malformed document blocks cooperative teardown.
      let terminate: ReturnType<typeof setTimeout>;
      const deadline = new Promise<void>((resolve) => {
        terminate = setTimeout(() => {
          nativeWorker.terminate();
          resolve();
        }, 1000);
      });
      destruction = Promise.race([
        jobs.stop().then(() => loading?.destroy()),
        deadline,
      ]).finally(() => {
        clearTimeout(terminate);
        worker.destroy();
        nativeWorker.terminate();
      });
      return destruction;
    };
    const fail = (error: PdfError) => {
      fatal = error;
      rejectFailure(error);
      // Failure is already delivered through failure/promise; teardown owns its worker.
      void destroy().catch(() => {});
    };
    const range = new LocalRangeTransport(source, context, fail);
    nativeWorker.addEventListener(
      'error',
      () => fail(new PdfError('unsupported-feature')),
      { once: true },
    );
    context.signal.addEventListener('abort', onAbort, { once: true });
    try {
      loading = getDocument({
        range,
        worker,
        rangeChunkSize: CHUNK_BYTES,
        disableAutoFetch: true,
        disableStream: true,
        cMapUrl: `${this.assetsBase}cmaps/`,
        cMapPacked: true,
        standardFontDataUrl: `${this.assetsBase}standard_fonts/`,
        wasmUrl: `${this.assetsBase}wasm/`,
        iccUrl: `${this.assetsBase}iccs/`,
        useWorkerFetch: false,
        enableXfa: false,
        stopAtErrors: true,
        maxImageSize: 32_000_000,
        canvasMaxAreaInBytes: 16_000_000,
        verbosity: 0,
      });
    } catch (error) {
      fail(mapPdfJsError(error));
      return { promise: failure, destroy, submitPassword: () => {} };
    }
    loading.onPassword = (
      updatePassword: (password: string) => void,
      reason: number,
    ) => {
      if (destroyed) return;
      passwordCallback = updatePassword;
      if (!events.onPassword) {
        fail(new PdfError('password-required'));
        return;
      }
      events.onPassword(
        reason === PasswordResponses.INCORRECT_PASSWORD
          ? 'incorrect-password'
          : 'password-required',
      );
    };
    loading.onProgress = ({
      loaded,
      total,
    }: {
      loaded: number;
      total: number;
    }) => {
      if (!destroyed) events.onProgress?.(loaded, total);
    };
    const promise = Promise.race([loading.promise, failure])
      .then((proxy): PdfViewerDocument => {
        if (destroyed) throw fatal ?? new PdfError('cancelled');
        return {
          id: loading!.docId as DocumentId,
          pageCount: proxy.numPages,
          close: destroy,
          pageMetrics: (index, job) => {
            const scoped = jobs.context(job);
            return jobs.track(
              (async () => {
                try {
                  throwIfCancelled(scoped.signal);
                  const page = await proxy.getPage(index + 1);
                  throwIfCancelled(scoped.signal);
                  const viewport = page.getViewport({ scale: 1 });
                  page.cleanup();
                  return {
                    width: viewport.width,
                    height: viewport.height,
                    rotation: viewport.rotation,
                  };
                } catch (error) {
                  throw mapPdfJsError(error, 'corrupted-pdf');
                }
              })(),
            );
          },
          textPage: (request, job) =>
            jobs.track(extractText(proxy, request, jobs.context(job))),
          renderPage: (request, job) => {
            const task = this.render(
              proxy,
              request,
              jobs.context(job),
              () => fatal,
            );
            return { ...task, promise: jobs.track(task.promise) };
          },
        };
      })
      .catch((error: unknown) => {
        throw fatal ?? mapPdfJsError(error);
      });
    return {
      promise,
      destroy,
      submitPassword: (password) => {
        const callback = passwordCallback;
        passwordCallback = undefined;
        if (!destroyed) callback?.(password);
      },
    };
  }
  private render(
    proxy: PDFDocumentProxy,
    request: PdfCanvasRequest,
    context: JobContext,
    failure: () => PdfError | undefined,
  ) {
    const abort = new AbortController();
    const signal = AbortSignal.any([context.signal, abort.signal]);
    let task: RenderTask | undefined;
    const cancel = () => {
      abort.abort();
      task?.cancel();
    };
    const promise = (async () => {
      throwIfCancelled(signal);
      const page = await proxy.getPage(request.pageIndex + 1);
      throwIfCancelled(signal);
      const viewport = page.getViewport({
        scale: request.scale,
        rotation: (page.rotate + (request.rotation ?? 0)) % 360,
      });
      if (request.edit) {
        const [width, height] = visibleSize(request.edit.geometry);
        viewport.width = width * request.scale;
        viewport.height = height * request.scale;
        viewport.transform = [
          ...multiplyMatrices(
            [request.scale, 0, 0, request.scale, 0, 0],
            multiplyMatrices(
              pdfToVisible(request.edit.geometry),
              request.edit.transform,
            ),
          ),
        ];
      }
      const ratio = request.exactSize
        ? 1
        : Math.min(
            request.pixelRatio,
            Math.sqrt(request.maxPixels / (viewport.width * viewport.height)),
            8192 / Math.max(viewport.width, viewport.height),
          );
      request.canvas.width =
        request.exactSize?.width ??
        Math.max(1, Math.floor(viewport.width * ratio));
      request.canvas.height =
        request.exactSize?.height ??
        Math.max(1, Math.floor(viewport.height * ratio));
      const drawing = request.canvas.getContext('2d');
      if (!drawing) throw new PdfError('render-failed');
      drawing.save();
      drawing.clearRect(0, 0, request.canvas.width, request.canvas.height);
      if (!request.transparent) {
        drawing.fillStyle = '#ffffff';
        drawing.fillRect(0, 0, request.canvas.width, request.canvas.height);
      }
      if (request.edit?.clip) {
        const pixelTransform = multiplyMatrices(
          [ratio * request.scale, 0, 0, ratio * request.scale, 0, 0],
          multiplyMatrices(
            pdfToVisible(request.edit.geometry),
            request.edit.transform,
          ),
        );
        const [x0, y0, x1, y1] = transformBox(
          pixelTransform,
          request.edit.clip,
        );
        drawing.beginPath();
        drawing.rect(x0, y0, x1 - x0, y1 - y0);
        drawing.clip();
      }
      const onAbort = () => task?.cancel();
      signal.addEventListener('abort', onAbort, { once: true });
      try {
        const suppressed = new Set(request.suppressedAnnotationIds);
        const decorations = new Set(
          request.suppressedDecorationIds?.map((id) => `PDFNekoD_${id}`),
        );
        let skipAppearance = false;
        let decorationDepth = 0;
        task = page.render({
          canvas: request.canvas,
          viewport,
          transform: [ratio, 0, 0, ratio, 0, 0],
          annotationMode: AnnotationMode.ENABLE,
          ...(suppressed.size || decorations.size
            ? {
                operationsFilter(index, list) {
                  const operation = list.fnArray[index];
                  if (decorationDepth) {
                    if (
                      operation === OPS.beginMarkedContentProps ||
                      operation === OPS.beginMarkedContent
                    )
                      decorationDepth++;
                    else if (operation === OPS.endMarkedContent)
                      decorationDepth--;
                    return false;
                  }
                  if (
                    operation === OPS.beginMarkedContentProps &&
                    decorations.has(list.argsArray[index]?.[0])
                  ) {
                    decorationDepth = 1;
                    return false;
                  }
                  if (operation === OPS.beginAnnotation)
                    skipAppearance = suppressed.has(list.argsArray[index]?.[0]);
                  const show = !skipAppearance;
                  if (operation === OPS.endAnnotation) skipAppearance = false;
                  return show;
                },
              }
            : {}),
          ...(request.transparent ? { background: 'rgba(0,0,0,0)' } : {}),
        });
        await task.promise;
        throwIfCancelled(signal);
        if (request.onRasterTransform) {
          const [a, b, c, d, e, f] = viewport.transform;
          const matrix: PageMatrix = request.edit
            ? multiplyMatrices(
                [request.scale, 0, 0, request.scale, 0, 0],
                pdfToVisible(request.edit.geometry),
              )
            : [a!, b!, c!, d!, e!, f!];
          request.onRasterTransform(
            multiplyMatrices([ratio, 0, 0, ratio, 0, 0], matrix),
          );
        }
      } finally {
        signal.removeEventListener('abort', onAbort);
        drawing.restore();
        page.cleanup();
      }
    })().catch((error: unknown) => {
      throw failure() ?? mapPdfJsError(error, 'render-failed');
    });
    return { promise, cancel };
  }
}
