import type {
  TextLayoutEngine,
  TextBox,
  TextLayout,
  ImageAsset,
} from '@pdf/pdf-core';
import { DocumentSearch } from './search';
import { textPolicy, type PdfTextPage } from '@pdf/pdf-core';
import { performancePolicy, type JobContext } from '@pdf/core';
import {
  PdfError,
  exportPixels,
  identityMatrix,
  pdfToVisible,
  multiplyMatrices,
  visibleSize,
  pdfErrorCode,
  throwIfCancelled,
  type PdfDocumentSource,
  type PageGeometryEdit,
  type PageMatrix,
  type PagePoint,
  type PdfErrorCode,
  type PdfLoadTask,
  type PdfPageMetrics,
  type PdfViewerDocument,
  type PdfViewerEngine,
} from '@pdf/pdf-core';
import {
  clampZoom,
  isLargeDocument,
  validateMetrics,
  viewerPolicy,
  type DeviceContext,
  type ZoomMode,
} from './policy';
import { RenderScheduler, type ScheduledTask } from './scheduler';
import { validatePdf } from './validation';
import { PageEditor } from './editor';

export interface ViewerState {
  readonly phase: 'idle' | 'loading' | 'password' | 'ready' | 'error';
  readonly generation: number;
  readonly name: string;
  readonly pages: readonly PdfPageMetrics[];
  readonly currentPage: number;
  readonly zoom: ZoomMode;
  readonly navigation: number;
  readonly navigationPoint: PagePoint | null;
  readonly error: PdfErrorCode | null;
  readonly passwordReason: 'password-required' | 'incorrect-password';
  readonly progress: number;
  readonly large: boolean;
}
export interface ViewerMetrics {
  loadMs: number;
  firstPageMs: number;
  renders: number;
  cancelled: number;
  renderLatencies: number[];
  thumbnailLatencies: number[];
}
interface Session {
  source: PdfDocumentSource;
  abort: AbortController;
  task?: PdfLoadTask;
  pdf?: PdfViewerDocument;
  startedAt: number;
  timedOut: boolean;
  timer?: ReturnType<typeof setTimeout>;
}
const emptyState = (generation: number): ViewerState => ({
  phase: 'idle',
  generation,
  name: '',
  pages: [],
  currentPage: 1,
  zoom: { kind: 'width' },
  navigation: 0,
  navigationPoint: null,
  error: null,
  passwordReason: 'password-required',
  progress: 0,
  large: false,
});
const freshMetrics = (): ViewerMetrics => ({
  loadMs: 0,
  firstPageMs: 0,
  renders: 0,
  cancelled: 0,
  renderLatencies: [],
  thumbnailLatencies: [],
});
/** A deadline also settles orchestration if a platform promise ignores cancellation. */
function abortable<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(new PdfError('cancelled'));
  return new Promise<T>((resolve, reject) => {
    const aborted = () => reject(new PdfError('cancelled'));
    signal.addEventListener('abort', aborted, { once: true });
    promise
      .then(resolve, reject)
      .finally(() => signal.removeEventListener('abort', aborted));
  });
}
/** Renderer-independent, React-independent owner of a single local document session. */
export class ViewerController {
  private state = emptyState(0);
  private listeners = new Set<() => void>();
  private session: Session | undefined;
  private cleanup = Promise.resolve();
  readonly scheduler = new RenderScheduler(
    viewerPolicy.renderConcurrency,
    viewerPolicy.maxQueuedRenders,
  );
  resources = performancePolicy();
  private pressure = false;
  metrics = freshMetrics();
  readonly editor = new PageEditor();
  private originalPages: readonly PdfPageMetrics[] = [];
  private logicalPages = this.editor.getSnapshot().pages;
  private textAbort = new AbortController();
  private textCache = new Map<string, PdfTextPage>();
  private textBytes = 0;
  private textEditor: Promise<TextLayoutEngine> | undefined;
  private textTools(): Promise<TextLayoutEngine> {
    if (!this.createTextEditor)
      return Promise.reject(new PdfError('unsupported-feature'));
    return (this.textEditor ??= this.createTextEditor());
  }
  async chooseImages(
    picker: (title: string, context: JobContext) => Promise<readonly File[]>,
    title: string,
    signal: AbortSignal,
  ): Promise<readonly File[]> {
    throwIfCancelled(signal);
    const files = await picker(
      title,
      this.context(signal, this.resources.maxMemoryBytes),
    );
    throwIfCancelled(signal);
    return files;
  }
  async importImage(file: File, signal: AbortSignal): Promise<ImageAsset> {
    const engine = await this.textTools();
    throwIfCancelled(signal);
    if (!engine.importImage) throw new PdfError('unsupported-feature');
    engine.retainImageAssets?.(this.editor.imageAssets());
    return engine.importImage(
      file,
      this.context(signal, this.resources.maxMemoryBytes),
    );
  }
  async layoutText(box: TextBox, signal: AbortSignal): Promise<TextLayout> {
    const engine = await this.textTools();
    throwIfCancelled(signal);
    return engine.layout(box, this.context(signal));
  }

  readonly search = new DocumentSearch(
    (page, signal) => this.readText(page, signal, 3),
    () => this.state.pages.length,
    (page) => this.navigate(page),
    () => (this.pressure ? 1 : this.resources.maxConcurrency),
  );
  private clearText(): void {
    this.textAbort.abort();
    this.textAbort = new AbortController();
    this.textCache.clear();
    this.textBytes = 0;
    this.search.clear();
  }
  async readText(
    index: number,
    external: AbortSignal,
    priority = 0.5,
  ): Promise<PdfTextPage> {
    const session = this.session,
      logical = this.logicalPages[index];
    if (!session?.pdf || !logical || !this.current(session))
      throw new PdfError('cancelled');
    const signal = AbortSignal.any([
      external,
      session.abort.signal,
      this.textAbort.signal,
    ]);
    throwIfCancelled(signal);
    const key = logical.id;
    const cached = this.textCache.get(key);
    if (cached) {
      this.textCache.delete(key);
      this.textCache.set(key, cached);
      return cached;
    }
    let result: PdfTextPage | undefined;
    const ticket = this.scheduler.schedule(priority, async (queueSignal) => {
      const combined = AbortSignal.any([
        signal,
        queueSignal,
        AbortSignal.timeout(viewerPolicy.renderTimeoutMs),
      ]);
      throwIfCancelled(combined);
      if (logical.kind === 'generatedBlank') {
        result = {
          items: [],
          bytes: 0,
          mount: () => ({
            promise: Promise.resolve(),
            spans: [],
            update: () => {},
            dispose: () => {},
          }),
        };
      } else {
        if (!session.pdf!.textPage) throw new PdfError('unsupported-feature');
        result = await abortable(
          session.pdf!.textPage(
            {
              pageIndex: logical.sourceIndex,
              rotation: logical.rotation,
              ...(logical.edit ? { edit: this.editor.geometry(logical) } : {}),
            },
            this.context(combined),
          ),
          combined,
        );
      }
      if (logical.addedText?.length)
        result = await (
          await this.textTools()
        ).augment(
          result!,
          logical.addedText,
          this.editor.geometry(logical),
          this.context(combined),
        );
      throwIfCancelled(combined);
    });
    const cancel = () => ticket.cancel();
    signal.addEventListener('abort', cancel, { once: true });
    try {
      await ticket.promise;
      throwIfCancelled(signal);
    } finally {
      signal.removeEventListener('abort', cancel);
    }
    const budget = Math.min(
      this.pressure ? 1024 * 1024 : textPolicy.cacheBytes,
      this.resources.cacheBytes,
    );
    if (result!.bytes <= budget) {
      while (this.textBytes + result!.bytes > budget && this.textCache.size) {
        const oldest = this.textCache.keys().next().value!;
        this.textBytes -= this.textCache.get(oldest)!.bytes;
        this.textCache.delete(oldest);
      }
      const previous = this.textCache.get(key);
      if (previous) this.textBytes -= previous.bytes;
      this.textCache.set(key, result!);
      this.textBytes += result!.bytes;
    }
    return result!;
  }
  constructor(
    private readonly engine: () => Promise<PdfViewerEngine>,
    private readonly device: DeviceContext,
    private readonly createTextEditor?: () => Promise<TextLayoutEngine>,
  ) {
    this.scheduler.configure(
      this.resources.maxConcurrency,
      this.resources.maxQueuedJobs,
    );
    this.updateResources(false);
    this.editor.subscribe(() => {
      const pages = this.editor.getSnapshot().pages;
      if (pages === this.logicalPages) return;
      const textOnly =
        pages.length === this.logicalPages.length &&
        pages.every((page, i) => {
          const old = this.logicalPages[i]!;
          return (
            page.id === old.id &&
            page.kind === old.kind &&
            page.rotation === old.rotation &&
            page.edit === old.edit
          );
        });
      const activeId = this.logicalPages[this.state.currentPage - 1]?.id;
      const unchangedText =
        textOnly &&
        pages.every(
          (page, i) => page.addedText === this.logicalPages[i]?.addedText,
        );
      this.logicalPages = pages;
      if (!unchangedText) this.clearText();
      if (this.state.phase !== 'ready') return;
      if (textOnly) return;
      const currentIndex = pages.findIndex((page) => page.id === activeId);
      this.set({
        pages: pages.map((page) => {
          if (page.edit) {
            const geometry = this.editor.geometry(page).geometry;
            const [width, height] = visibleSize(geometry);
            return { width, height, rotation: geometry.rotation };
          }
          const original =
            this.originalPages[page.kind === 'source' ? page.sourceIndex : 0]!;
          return {
            width: page.rotation % 180 ? original.height : original.width,
            height: page.rotation % 180 ? original.width : original.height,
            rotation: (original.rotation + page.rotation) % 360,
          };
        }),
        currentPage:
          currentIndex >= 0
            ? currentIndex + 1
            : Math.max(1, Math.min(this.state.currentPage, pages.length)),
        navigation: this.state.navigation + 1,
      });
    });
  }
  updateResources(pressure: boolean): void {
    if (pressure && !this.pressure) {
      this.textCache.clear();
      this.textBytes = 0;
    }
    this.pressure = pressure;
    const next = performancePolicy({
      ...this.device,
      pressure,
      workloadBytes: this.session?.source.sizeBytes ?? 0,
    });
    if (
      next.maxConcurrency === this.resources.maxConcurrency &&
      next.prefetch === this.resources.prefetch
    )
      return;
    this.resources = next;
    this.scheduler.configure(next.maxConcurrency, next.maxQueuedJobs);
    this.set({ large: pressure || this.state.large });
  }
  /** Local capability scoped to this session; replacement/close aborts all consumers. */
  async runLocal<T>(
    operation: (source: PdfDocumentSource, context: JobContext) => Promise<T>,
    signal?: AbortSignal,
  ): Promise<T> {
    const session = this.session;
    if (!session?.pdf || this.state.phase !== 'ready')
      throw new PdfError('cancelled');
    const combined = signal
      ? AbortSignal.any([signal, session.abort.signal])
      : session.abort.signal;
    return abortable(
      operation(session.source, this.context(combined)),
      combined,
    );
  }
  getSnapshot = (): ViewerState => this.state;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private set(update: Partial<ViewerState>): void {
    this.state = { ...this.state, ...update };
    for (const listener of this.listeners) listener();
  }
  // Document reads use the per-request ceiling. Image jobs also budget their full codec inputs.
  private context(
    signal: AbortSignal,
    maxMemoryBytes = viewerPolicy.maxReadBytes,
  ): JobContext {
    return {
      signal,
      budget: {
        maxMemoryBytes,
        maxConcurrency: this.resources.maxConcurrency,
        maxQueuedJobs: this.resources.maxQueuedJobs,
      },
    };
  }
  private current(session: Session): boolean {
    return this.session === session && !session.abort.signal.aborted;
  }
  private deadline(session: Session): void {
    clearTimeout(session.timer);
    session.timer = setTimeout(() => {
      session.timedOut = true;
      session.abort.abort();
      void session.task?.destroy();
    }, viewerPolicy.loadTimeoutMs);
  }
  async open(source: PdfDocumentSource): Promise<void> {
    const previous = this.close();
    const session: Session = {
      source,
      abort: new AbortController(),
      startedAt: performance.now(),
      timedOut: false,
    };
    this.session = session;
    this.updateResources(this.pressure);
    this.metrics = freshMetrics();
    this.set({
      phase: 'loading',
      name: source.name,
      large: isLargeDocument(source.sizeBytes, 0, this.device),
    });
    this.deadline(session);
    try {
      await abortable(previous, session.abort.signal);
      throwIfCancelled(session.abort.signal);
      await abortable(
        validatePdf(source, this.context(session.abort.signal)),
        session.abort.signal,
      );
      const engine = await abortable(this.engine(), session.abort.signal);
      throwIfCancelled(session.abort.signal);
      session.task = engine.createLoad(
        source,
        this.context(session.abort.signal),
        {
          onPassword: (reason) => {
            if (this.current(session)) {
              clearTimeout(session.timer);
              this.set({ phase: 'password', passwordReason: reason });
            }
          },
          onProgress: (loaded, total) => {
            if (this.current(session) && this.state.phase !== 'password')
              this.set({
                progress: total ? Math.min(0.5, (loaded / total) * 0.5) : 0,
              });
          },
        },
      );
      session.pdf = await abortable(session.task.promise, session.abort.signal);
      throwIfCancelled(session.abort.signal);
      const count = session.pdf.pageCount;
      if (!Number.isSafeInteger(count) || count < 1)
        throw new PdfError('corrupted-pdf');
      if (count > viewerPolicy.maxPages) throw new PdfError('resource-limit');
      const pages: PdfPageMetrics[] = new Array(count);
      let cursor = 0;
      let completed = 0;
      // Bounded metadata walk before ready stabilizes the entire scroll geometry (no canvases).
      await Promise.all(
        Array.from({ length: Math.min(2, count) }, async () => {
          while (cursor < count) {
            const index = cursor++;
            throwIfCancelled(session.abort.signal);
            pages[index] = validateMetrics(
              await abortable(
                session.pdf!.pageMetrics(
                  index,
                  this.context(session.abort.signal),
                ),
                session.abort.signal,
              ),
            );
            completed++;
            if (
              this.current(session) &&
              (completed % 16 === 0 || completed === count)
            )
              this.set({ progress: 0.5 + (completed / count) * 0.5 });
          }
        }),
      );
      if (!this.current(session)) return;
      clearTimeout(session.timer);
      this.metrics.loadMs = performance.now() - session.startedAt;
      this.originalPages = pages;
      this.editor.reset(count);
      this.set({
        phase: 'ready',
        pages,
        progress: 1,
        passwordReason: 'password-required',
        large: isLargeDocument(source.sizeBytes, count, this.device),
        error: null,
      });
    } catch (error) {
      if (this.session !== session) return;
      const code = session.timedOut ? 'resource-limit' : pdfErrorCode(error);
      await this.release(session);
      if (this.session === session) {
        this.session = undefined;
        this.set({
          phase: code === 'cancelled' ? 'idle' : 'error',
          error: code === 'cancelled' ? null : code,
          pages: [],
        });
      }
    }
  }
  submitPassword(password: string): void {
    if (this.state.phase !== 'password' || !this.session?.task) return;
    const session = this.session;
    this.set({ phase: 'loading', error: null });
    this.deadline(session);
    session.task!.submitPassword(password); // Never stored in state, logs or storage.
  }
  navigate(page: number, point: PagePoint | null = null): void {
    if (this.state.phase !== 'ready' || !Number.isInteger(page)) return;
    const currentPage = Math.max(1, Math.min(this.state.pages.length, page));
    this.set({
      currentPage,
      navigation: this.state.navigation + 1,
      navigationPoint: point,
    });
  }
  observePage(page: number): void {
    if (
      this.state.phase === 'ready' &&
      Number.isInteger(page) &&
      page >= 1 &&
      page <= this.state.pages.length &&
      page !== this.state.currentPage
    )
      this.set({ currentPage: page });
  }
  setZoom(zoom: ZoomMode): void {
    if (this.state.phase !== 'ready') return;
    // Views cancel obsolete surfaces; unchanged thumbnails/fit-scale surfaces stay valid.
    this.set({
      zoom:
        zoom.kind === 'manual'
          ? { kind: 'manual', scale: clampZoom(zoom.scale) }
          : zoom,
    });
  }
  render(
    pageIndex: number,
    canvas: HTMLCanvasElement,
    scale: number,
    pixelRatio: number,
    kind: 'page' | 'thumbnail',
    priority: number,
    preview?: PageGeometryEdit,
    decorationPreview = false,
  ): ScheduledTask {
    const session = this.session;
    const logical = this.logicalPages[pageIndex];
    return this.scheduler.schedule(priority, async (queueSignal) => {
      if (!session?.pdf || !this.current(session))
        throw new PdfError('cancelled');
      const timeout = new AbortController();
      let timedOut = false;
      const signal = AbortSignal.any([
        queueSignal,
        session.abort.signal,
        timeout.signal,
      ]);
      const started = performance.now();
      const timer = setTimeout(() => {
        timedOut = true;
        timeout.abort();
        if (this.current(session)) this.reportInputError('resource-limit');
      }, viewerPolicy.renderTimeoutMs);
      try {
        if (logical?.kind === 'generatedBlank') {
          const [width, height] = visibleSize(
            (preview ?? this.editor.geometry(logical)).geometry,
          );
          const maxPixels =
            kind === 'page'
              ? viewerPolicy.maxPagePixels
              : viewerPolicy.maxThumbnailPixels;
          const ratio = Math.min(
            viewerPolicy.maxPixelRatio,
            pixelRatio,
            Math.sqrt(maxPixels / (width * height * scale * scale)),
            8192 / (Math.max(width, height) * scale),
          );
          canvas.width = Math.max(1, Math.floor(width * scale * ratio));
          canvas.height = Math.max(1, Math.floor(height * scale * ratio));
          const drawing = canvas.getContext('2d');
          if (!drawing) throw new PdfError('render-failed');
          if (!decorationPreview) {
            drawing.fillStyle = '#ffffff';
            drawing.fillRect(0, 0, canvas.width, canvas.height);
          }
          if (
            (logical.addedText?.length || logical.graphics?.length) &&
            (kind === 'thumbnail' || preview)
          )
            await (
              await this.textTools()
            ).paint(
              canvas,
              logical.addedText ?? [],
              preview ?? this.editor.geometry(logical),
              this.context(signal),
              logical.graphics,
              logical.objectOrder,
            );
          throwIfCancelled(signal);
          return;
        }
        const suppressed =
          logical && kind === 'page' && !preview
            ? this.editor.suppressedAnnotationIds(logical)
            : [];
        const sourcePage =
          logical?.kind === 'source' ? String(logical.sourceIndex + 1) : '';
        const suppressedDecorations =
          decorationPreview && kind === 'page' && !preview
            ? this.editor
                .originalDecorations()
                .flatMap((group) =>
                  group.pageIds.includes(sourcePage) ? [group.id] : [],
                )
            : [];
        const render = session.pdf.renderPage(
          {
            pageIndex: logical?.sourceIndex ?? pageIndex,
            rotation: logical?.rotation ?? 0,
            ...(preview
              ? { edit: preview }
              : logical?.edit
                ? { edit: this.editor.geometry(logical) }
                : {}),
            canvas,
            ...(suppressed.length
              ? { suppressedAnnotationIds: suppressed }
              : {}),
            ...(decorationPreview
              ? {
                  transparent: true,
                  suppressedDecorationIds: suppressedDecorations,
                }
              : {}),
            scale,
            pixelRatio: Math.min(viewerPolicy.maxPixelRatio, pixelRatio),
            maxPixels:
              kind === 'page'
                ? viewerPolicy.maxPagePixels
                : viewerPolicy.maxThumbnailPixels,
          },
          this.context(signal),
        );
        await render.promise;
        if (
          (logical?.addedText?.length || logical?.graphics?.length) &&
          (kind === 'thumbnail' || preview)
        )
          await (
            await this.textTools()
          ).paint(
            canvas,
            logical.addedText ?? [],
            preview ?? this.editor.geometry(logical),
            this.context(signal),
            logical.graphics,
            logical.objectOrder,
          );
        if (!this.current(session) || signal.aborted)
          throw new PdfError('cancelled');
        const samples =
          kind === 'page'
            ? this.metrics.renderLatencies
            : this.metrics.thumbnailLatencies;
        samples.push(performance.now() - started);
        if (samples.length > 128) samples.shift();
        this.metrics.renders++;
        if (kind === 'page' && !this.metrics.firstPageMs)
          this.metrics.firstPageMs = performance.now() - session.startedAt;
      } catch (error) {
        if (signal.aborted && !timedOut) {
          this.metrics.cancelled++;
          throw new PdfError('cancelled');
        }
        throw timedOut ? new PdfError('resource-limit') : error;
      } finally {
        clearTimeout(timer);
      }
    });
  }
  /** Explicit raster output of the current logical page; does not mutate editor/source state. */
  async renderImage(
    pageIndex: number,
    canvas: HTMLCanvasElement,
    dpi: number,
    maxPixels: number,
    transparent: boolean,
    context: JobContext,
    onRasterTransform?: (matrix: PageMatrix) => void,
  ): Promise<void> {
    const session = this.session,
      logical = this.logicalPages[pageIndex],
      metrics = this.state.pages[pageIndex];
    if (!session?.pdf || !logical || !metrics || !this.current(session))
      throw new PdfError('cancelled');
    const signal = AbortSignal.any([session.abort.signal, context.signal]);
    throwIfCancelled(signal);
    const exactSize = exportPixels(
      metrics.width,
      metrics.height,
      dpi,
      maxPixels,
    );
    if (logical.kind === 'generatedBlank') {
      canvas.width = exactSize.width;
      canvas.height = exactSize.height;
      const drawing = canvas.getContext('2d');
      if (!drawing) throw new PdfError('render-failed');
      if (!transparent) {
        drawing.fillStyle = '#ffffff';
        drawing.fillRect(0, 0, canvas.width, canvas.height);
      }
      if (onRasterTransform) {
        const scale = dpi / 72;
        onRasterTransform(
          multiplyMatrices(
            [scale, 0, 0, scale, 0, 0],
            logical.edit
              ? pdfToVisible(this.editor.geometry(logical).geometry)
              : identityMatrix,
          ),
        );
      }
    } else {
      await abortable(
        session.pdf.renderPage(
          {
            pageIndex: logical.sourceIndex,
            rotation: logical.rotation,
            ...(logical.edit ? { edit: this.editor.geometry(logical) } : {}),
            canvas,
            scale: dpi / 72,
            pixelRatio: 1,
            maxPixels,
            exactSize,
            transparent,
            ...(onRasterTransform ? { onRasterTransform } : {}),
          },
          { ...context, signal },
        ).promise,
        signal,
      );
    }
    if (logical.addedText?.length || logical.graphics?.length)
      await (
        await this.textTools()
      ).paint(
        canvas,
        logical.addedText ?? [],
        this.editor.geometry(logical),
        {
          ...context,
          signal,
        },
        logical.graphics,
        logical.objectOrder,
      );
    throwIfCancelled(signal);
  }
  reportInputError(code: PdfErrorCode): void {
    void this.close();
    this.set({ phase: 'error', error: code });
  }
  close(): Promise<void> {
    const old = this.session;
    this.session = undefined;
    this.scheduler.cancelAll();
    void this.textEditor?.then((engine) => engine.dispose()).catch(() => {});
    this.textEditor = undefined;
    this.clearText();
    this.state = emptyState(this.state.generation + 1);
    this.originalPages = [];
    this.editor.reset(0);
    for (const listener of this.listeners) listener();
    if (old) {
      old.abort.abort();
      clearTimeout(old.timer);
      const pending = this.cleanup;
      this.cleanup = pending.then(() => this.release(old));
    }
    return this.cleanup;
  }
  private async release(session: Session): Promise<void> {
    session.abort.abort();
    clearTimeout(session.timer);
    try {
      await session.task?.destroy();
    } catch {
      /* Worker termination below owns cleanup; no raw error logging. */
    } finally {
      await session.source.close().catch(() => {});
    }
  }
  dispose(): void {
    void this.close();
    this.listeners.clear();
  }
}
