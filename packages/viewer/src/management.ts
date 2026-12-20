import {
  MutationError,
  effectiveLabelRules,
  displayPageLabels,
  GeometryError,
  CompatibilityError,
  type CapabilityReason,
  type CompatibilityWarning,
  mutationErrorCode,
  type MutationErrorCode,
  type PdfMutationEngine,
  type PdfSaveTarget,
  type DigitalSignatureReport,
  type OcrTextLayerPage,
} from '@pdf/pdf-core';
import type { ViewerController } from './controller';
import { exportFilename, type PageCommand } from './editor';
export interface ManagementState {
  readonly phase: 'idle' | 'checking' | 'ready' | 'unavailable' | 'exporting';
  readonly error: MutationErrorCode | null;
  readonly reason: CapabilityReason | null;
  readonly annotationOnly: CapabilityReason | null;
  readonly warnings: readonly CompatibilityWarning[];
  readonly internalLinks: boolean;
  readonly foreignWatermarks?: number;
  readonly signatures: DigitalSignatureReport | null;
  readonly progress: number;
  readonly feedback:
    | 'none'
    | 'reorder'
    | 'delete'
    | 'rotate'
    | 'duplicate'
    | 'undo'
    | 'redo'
    | 'saved'
    | 'extracted'
    | 'crop'
    | 'resize'
    | 'insertBlank';
}
const initial = (): ManagementState => ({
  phase: 'idle',
  error: null,
  reason: null,
  annotationOnly: null,
  warnings: [],
  internalLinks: false,
  progress: 0,
  signatures: null,
  feedback: 'none',
});
/** Domain orchestration owns bytes, inspection, cancellation and saves. UI only issues commands. */
export class PageManagementController {
  private state = initial();
  private listeners = new Set<() => void>();
  private generation = -1;
  private abort: AbortController | undefined;
  private engine: PdfMutationEngine | undefined;
  constructor(
    private readonly viewer: ViewerController,
    private readonly createEngine: () => Promise<PdfMutationEngine>,
    private readonly target: PdfSaveTarget,
  ) {}
  getSnapshot = (): ManagementState => this.state;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private set(update: Partial<ManagementState>): void {
    this.state = { ...this.state, ...update };
    for (const listener of this.listeners) listener();
  }
  start(): () => void {
    const sync = () => {
      const view = this.viewer.getSnapshot();
      if (view.phase !== 'ready') {
        if (this.state.phase !== 'idle') {
          this.abort?.abort();
          this.generation = -1;
          this.state = initial();
          this.set({});
        }
        return;
      }
      if (view.generation === this.generation) return;
      this.generation = view.generation;
      void this.inspect(view.generation);
    };
    const stop = this.viewer.subscribe(sync);
    sync();
    return () => {
      stop();
      this.abort?.abort();
      this.generation = -1;
    };
  }
  private async inspect(generation: number): Promise<void> {
    const abort = new AbortController();
    this.abort = abort;
    this.set({
      phase: 'checking',
      error: null,
      reason: null,
      annotationOnly: null,
      warnings: [],
      internalLinks: false,
      signatures: null,
      feedback: 'none',
    });
    try {
      const engine = await this.createEngine();
      if (abort.signal.aborted) return;
      this.engine = engine;
      const inspected = await this.viewer.runLocal(
        (source, context) => engine.inspect(source, context),
        abort.signal,
      );
      if (abort.signal.aborted || this.generation !== generation) return;
      if (inspected.pageCount !== this.viewer.editor.getSnapshot().pages.length)
        throw new MutationError('invalid-pdf');
      if (inspected.forms) this.viewer.editor.setFormSource(inspected.forms);
      if (inspected.editRestriction) {
        this.set({
          phase: 'unavailable',
          reason: inspected.editRestriction,
          error: 'unsupported-feature',
          signatures: inspected.signatures ?? null,
        });
        return;
      }
      if (inspected.geometries)
        this.viewer.editor.setGeometries(inspected.geometries);
      if (inspected.annotations)
        this.viewer.editor.setAnnotationSources(inspected.annotations);
      if (inspected.navigation)
        this.viewer.editor.setNavigationSource(inspected.navigation);
      if (inspected.decorations)
        this.viewer.editor.setDecorationSource(inspected.decorations);
      this.set({
        phase: 'ready',
        annotationOnly: inspected.annotationOnly ?? null,
        internalLinks: (inspected.compatibility?.internalLinks ?? 0) > 0,
        foreignWatermarks: inspected.foreignWatermarks ?? 0,
        signatures: inspected.signatures ?? null,
      });
    } catch (error) {
      if (!abort.signal.aborted && this.generation === generation)
        this.set({
          phase: 'unavailable',
          error: mutationErrorCode(error),
          reason: error instanceof CompatibilityError ? error.reason : null,
        });
    }
  }
  canRotateFormPages(): boolean {
    const editor = this.viewer.editor;
    return (
      this.state.phase === 'ready' &&
      editor.canEditForms() &&
      (!!editor.getSnapshot().forms.length ||
        editor.formInspection()?.fields.some((field) => field.configurable) ===
          true)
    );
  }
  hasSaveableFormChanges(): boolean {
    const { forms, pages } = this.viewer.editor.getSnapshot();
    return (
      !!forms.length ||
      (this.canRotateFormPages() && pages.some((page) => !!page.rotation))
    );
  }
  apply(command: PageCommand): void {
    if (
      this.state.phase !== 'ready' ||
      (this.state.annotationOnly &&
        !(command.kind === 'rotate' && this.canRotateFormPages()))
    )
      return;
    try {
      if (this.viewer.editor.apply(command))
        this.set({ feedback: command.kind, error: null, reason: null });
    } catch (error) {
      this.set({
        reason: error instanceof CompatibilityError ? error.reason : null,
        error:
          error instanceof GeometryError
            ? 'invalid-operation'
            : mutationErrorCode(error),
      });
    }
  }
  undo(): void {
    if (this.state.phase === 'ready' && this.viewer.editor.undo())
      this.set({ feedback: 'undo', error: null });
  }
  redo(): void {
    if (this.state.phase === 'ready' && this.viewer.editor.redo())
      this.set({ feedback: 'redo', error: null });
  }
  cancel(): void {
    this.abort?.abort();
  }
  canExportOcr(): boolean {
    return (
      this.state.phase === 'ready' &&
      !!this.engine?.exportOcr &&
      this.state.annotationOnly !== 'tagged' &&
      this.state.annotationOnly !== 'layered' &&
      this.viewer.editor.hasOriginalPagePlan()
    );
  }
  async exportOcr(
    layers: readonly OcrTextLayerPage[],
    title: string,
    signal: AbortSignal,
  ): Promise<boolean> {
    const engine = this.engine;
    if (
      !this.canExportOcr() ||
      !engine?.exportOcr ||
      !layers.length ||
      signal.aborted
    )
      return false;
    const snapshot = this.viewer.editor.getSnapshot().pages;
    const abort = new AbortController();
    this.abort = abort;
    const generation = this.generation;
    const combined = AbortSignal.any([signal, abort.signal]);
    this.set({
      phase: 'exporting',
      progress: 0,
      error: null,
      reason: null,
      feedback: 'none',
    });
    try {
      await this.viewer.runLocal(async (source, context) => {
        const bytes = await engine.exportOcr!(
          source,
          layers,
          context,
          (value) => {
            if (!combined.aborted && generation === this.generation)
              this.set({ progress: value * 0.9 });
          },
        );
        if (
          context.signal.aborted ||
          snapshot !== this.viewer.editor.getSnapshot().pages ||
          !this.viewer.editor.hasOriginalPagePlan()
        )
          throw new MutationError('cancelled');
        const name = exportFilename(this.viewer.getSnapshot().name).replace(
          /-edited\.pdf$/i,
          '-searchable.pdf',
        );
        await this.target.save(bytes, name, title, context);
      }, combined);
      if (generation !== this.generation) return false;
      if (combined.aborted) {
        this.set({ phase: 'ready', error: 'cancelled' });
        return false;
      }
      this.set({ phase: 'ready', progress: 1, feedback: 'saved' });
      return true;
    } catch (error) {
      if (generation === this.generation)
        this.set({
          phase: 'ready',
          error: combined.aborted ? 'cancelled' : mutationErrorCode(error),
          reason: error instanceof CompatibilityError ? error.reason : null,
        });
      return false;
    }
  }
  async export(extract: boolean, title: string): Promise<boolean> {
    if (this.state.phase !== 'ready' || !this.engine) return false;
    const snapshot = this.viewer.editor.getSnapshot();
    if (
      this.state.annotationOnly &&
      (extract ||
        (!this.hasSaveableFormChanges() &&
          !snapshot.navigation &&
          !snapshot.decorations.length &&
          !this.viewer.editor.originalDecorations().length &&
          !snapshot.pages.some((p) => p.annotations?.length)))
    )
      return false;
    const pages = extract ? this.viewer.editor.selectedPages() : snapshot.pages;
    if (!pages.length) return false;
    const indices = extract
      ? snapshot.pages.flatMap((page, index) =>
          snapshot.selected.has(page.id) ? [index] : [],
        )
      : undefined;
    const labelRules = this.viewer.editor.labelRules();
    const decorate =
      snapshot.decorations.length > 0 ||
      this.viewer.editor.originalDecorations().length > 0;
    const name = exportFilename(this.viewer.getSnapshot().name, indices);
    const abort = new AbortController();
    this.abort = abort;
    const generation = this.generation,
      engine = this.engine;
    this.set({
      phase: 'exporting',
      warnings: [],
      progress: 0,
      error: null,
      reason: null,
      feedback: 'none',
    });
    try {
      await this.viewer.runLocal(async (source, context) => {
        const labels = extract
          ? effectiveLabelRules(snapshot.pages, labelRules)
          : [];
        const logicalLabels = decorate
          ? displayPageLabels(snapshot.pages, labelRules)
          : [];
        const navigation =
          labels.length && indices
            ? {
                ...snapshot.navigation,
                labels: indices.map((index) => labels[index]!),
              }
            : snapshot.navigation;
        const bytes = await engine.export(
          source,
          pages,
          context,
          (progress) => {
            if (!abort.signal.aborted && this.generation === generation)
              this.set({ progress: progress * 0.9 });
          },
          navigation,
          decorate
            ? {
                groups: snapshot.decorations,
                pages: snapshot.pages.map((page, index) => ({
                  id: page.id,
                  label: logicalLabels[index] ?? String(index + 1),
                })),
              }
            : undefined,
          snapshot.forms,
        );
        if (context.signal.aborted) throw new MutationError('cancelled');
        await this.target.save(bytes, name, title, context);
      }, abort.signal);
      if (abort.signal.aborted || this.generation !== generation) return false;
      if (!extract)
        this.viewer.editor.markSaved(
          pages,
          snapshot.navigation,
          snapshot.decorations,
          snapshot.forms,
        );
      this.set({
        phase: 'ready',
        progress: 1,
        feedback: extract ? 'extracted' : 'saved',
        warnings: engine.warnings ?? [],
      });
      return true;
    } catch (error) {
      if (this.generation === generation)
        this.set({
          phase: 'ready',
          error: abort.signal.aborted ? 'cancelled' : mutationErrorCode(error),
          reason: error instanceof CompatibilityError ? error.reason : null,
        });
      return false;
    }
  }
}
