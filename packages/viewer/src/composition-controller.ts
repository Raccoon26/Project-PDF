import type { JobContext } from '@pdf/core';
import {
  CompatibilityError,
  MutationError,
  compositionPolicy,
  mutationErrorCode,
  type CapabilityReason,
  type CompatibilityWarning,
  type CompositionProgress,
  type MutationErrorCode,
  type OutputPlan,
  type PdfBatchSaveTarget,
  type PdfCompositionEngine,
  type PdfDocumentSource,
  type PdfOutputBatch,
} from '@pdf/pdf-core';
import { CompositionPlan, type CompositionSnapshot } from './composition-plan';
export interface IntakeIssue {
  readonly name: string;
  readonly code: MutationErrorCode;
  readonly reason: CapabilityReason | null;
}
export interface CompositionState {
  readonly phase: 'idle' | 'reading' | 'ready' | 'exporting';
  readonly plan: CompositionSnapshot;
  readonly issues: readonly IntakeIssue[];
  readonly error: MutationErrorCode | null;
  readonly reason: CapabilityReason | null;
  readonly progress: CompositionProgress | null;
  readonly warnings: readonly CompatibilityWarning[];
  readonly dirty: boolean;
  readonly saved: boolean;
}
const budget = {
  maxMemoryBytes: compositionPolicy.maxAggregateSourceBytes,
  maxConcurrency: 1,
  maxQueuedJobs: compositionPolicy.maxSources,
};
/** Owns input handles and output transaction. UI receives metadata/plans, never PDF bytes or paths. */
export class CompositionController {
  private readonly plan = new CompositionPlan();
  private readonly sources = new Map<string, PdfDocumentSource>();
  private readonly listeners = new Set<() => void>();
  private abort: AbortController | undefined;
  private disposed = false;
  private clearing = false;
  private pending: Promise<void> = Promise.resolve();
  private state: CompositionState = {
    phase: 'idle',
    plan: this.plan.getSnapshot(),
    issues: [],
    error: null,
    reason: null,
    progress: null,
    warnings: [],
    dirty: false,
    saved: false,
  };
  constructor(
    private readonly engine: PdfCompositionEngine,
    private readonly target: PdfBatchSaveTarget,
  ) {}
  getSnapshot = (): CompositionState => this.state;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private set(update: Partial<CompositionState>): void {
    if (this.disposed) return;
    this.state = { ...this.state, ...update };
    for (const listener of this.listeners) listener();
  }
  private get busy(): boolean {
    return (
      this.clearing ||
      this.state.phase === 'reading' ||
      this.state.phase === 'exporting'
    );
  }
  /** Transfers ownership even on rejection/cancellation. Same file selected again gets a new source handle. */
  add(inputs: readonly PdfDocumentSource[]): Promise<void> {
    const fresh = [...new Set(inputs)].filter(
      (source) => ![...this.sources.values()].includes(source),
    );
    if (this.disposed || this.busy) return this.release(fresh);
    const total = [...this.sources.values(), ...fresh].reduce(
      (sum, source) => sum + source.sizeBytes,
      0,
    );
    if (
      fresh.length !== inputs.length ||
      this.sources.size + fresh.length > compositionPolicy.maxSources ||
      !Number.isSafeInteger(total) ||
      total > compositionPolicy.maxAggregateSourceBytes ||
      fresh.some(
        (source) =>
          !Number.isSafeInteger(source.sizeBytes) || source.sizeBytes < 1,
      )
    ) {
      this.set({ error: 'memory-pressure', reason: null });
      return this.release(fresh);
    }
    if (!fresh.length) return Promise.resolve();
    const abort = new AbortController();
    this.abort = abort;
    this.set({
      phase: 'reading',
      issues: [],
      error: null,
      reason: null,
      saved: false,
      warnings: [],
    });
    this.pending = this.read(fresh, abort);
    return this.pending;
  }
  private async read(
    inputs: readonly PdfDocumentSource[],
    abort: AbortController,
  ): Promise<void> {
    const retained = new Set<PdfDocumentSource>();
    const issues: IntakeIssue[] = [];
    try {
      for (const source of inputs) {
        if (abort.signal.aborted || this.disposed) break;
        try {
          const result = await this.engine.inspect(source, {
            signal: abort.signal,
            budget,
          });
          if (abort.signal.aborted || this.disposed) break;
          const id = this.plan.add(
            source.name,
            source.sizeBytes,
            result.pageCount,
          );
          this.sources.set(id, source);
          retained.add(source);
          this.set({ plan: this.plan.getSnapshot(), dirty: true });
        } catch (error) {
          if (abort.signal.aborted || this.disposed) break;
          issues.push({
            name: source.name,
            code: mutationErrorCode(error),
            reason: error instanceof CompatibilityError ? error.reason : null,
          });
          this.set({ issues: [...issues] });
        }
      }
    } finally {
      await this.release(inputs.filter((source) => !retained.has(source)));
      this.set({
        phase: this.sources.size ? 'ready' : 'idle',
        ...(abort.signal.aborted ? { error: 'cancelled' } : {}),
      });
    }
  }
  private change(action: () => void): void {
    if (this.busy || this.disposed) return;
    try {
      action();
      this.set({
        plan: this.plan.getSnapshot(),
        dirty: true,
        saved: false,
        error: null,
        reason: null,
        warnings: [],
      });
    } catch (error) {
      this.set({ error: mutationErrorCode(error), reason: null });
    }
  }
  markChanged(): void {
    if (!this.busy && !this.disposed && this.sources.size)
      this.set({ dirty: true, saved: false, warnings: [] });
  }
  reorderSource(id: string, before: number): void {
    this.change(() => this.plan.reorderSource(id, before));
  }
  reorderPages(ids: readonly string[], before: number): void {
    this.change(() => this.plan.reorderPages(ids, before));
  }
  removePages(ids: readonly string[]): void {
    this.change(() => this.plan.removePages(ids));
  }
  async removeSource(id: string): Promise<void> {
    if (this.busy || this.disposed) return;
    const source = this.sources.get(id);
    if (!source) return;
    this.change(() => {
      this.plan.removeSource(id);
      this.sources.delete(id);
    });
    this.set({
      phase: this.sources.size ? 'ready' : 'idle',
      dirty: this.sources.size > 0,
    });
    await this.release([source]);
  }
  /** Borrow only for bounded local preview. The controller remains the sole source owner. */
  previewSource(id: string): PdfDocumentSource | undefined {
    const source = this.sources.get(id);
    return (
      source && {
        name: source.name,
        sizeBytes: source.sizeBytes,
        readRange: (offset, length, context) =>
          source.readRange(offset, length, context),
        close: async () => {},
      }
    );
  }
  async export(
    outputs: readonly OutputPlan[],
    title: string,
    archiveName: string,
  ): Promise<boolean> {
    if (this.busy || this.disposed || !outputs.length) return false;
    const current = new Map(
      this.plan.getSnapshot().pages.map((page) => [page.id, page]),
    );
    if (
      outputs.some((output) =>
        output.pages.some((page) => {
          const expected = current.get(page.id);
          return (
            !expected ||
            expected.sourceId !== page.sourceId ||
            expected.sourceIndex !== page.sourceIndex ||
            expected.rotation !== page.rotation
          );
        }),
      )
    ) {
      this.set({ error: 'invalid-operation' });
      return false;
    }
    const abort = new AbortController();
    this.abort = abort;
    this.set({
      phase: 'exporting',
      error: null,
      reason: null,
      warnings: [],
      saved: false,
      progress: null,
    });
    let success = false;
    this.pending = this.save(outputs, title, archiveName, abort).then(
      (value) => {
        success = value;
      },
    );
    await this.pending;
    return success;
  }
  private async save(
    outputs: readonly OutputPlan[],
    title: string,
    archiveName: string,
    abort: AbortController,
  ): Promise<boolean> {
    const context: JobContext = { signal: abort.signal, budget };
    let batch: PdfOutputBatch | undefined;
    let committed = false;
    try {
      batch = await this.target.begin(
        outputs.map((output) => output.name),
        title,
        archiveName,
        context,
      );
      if (abort.signal.aborted) throw new MutationError('cancelled');
      const warnings = await this.engine.compose(
        [...this.sources].map(([id, source]) => ({ id, source })),
        outputs,
        context,
        async (output, bytes) => {
          if (abort.signal.aborted) throw new MutationError('cancelled');
          await batch!.write(output.name, bytes, context);
        },
        (progress) => this.set({ progress }),
      );
      if (abort.signal.aborted) throw new MutationError('cancelled');
      await batch.commit(context);
      committed = true;
      this.set({ dirty: false, saved: true, warnings });
      return true;
    } catch (error) {
      this.set({
        error: abort.signal.aborted ? 'cancelled' : mutationErrorCode(error),
        reason: error instanceof CompatibilityError ? error.reason : null,
      });
      return false;
    } finally {
      if (batch && !committed) {
        try {
          await batch.abort();
        } catch {
          this.set({ error: 'write-failed', reason: null });
        }
      }
      this.set({ phase: this.sources.size ? 'ready' : 'idle' });
    }
  }
  cancel(): void {
    this.abort?.abort();
  }
  async clear(): Promise<void> {
    this.clearing = true;
    this.cancel();
    await this.pending;
    const sources = [...this.sources.values()];
    this.sources.clear();
    this.plan.clear();
    this.set({
      phase: 'idle',
      plan: this.plan.getSnapshot(),
      issues: [],
      error: null,
      reason: null,
      warnings: [],
      progress: null,
      dirty: false,
      saved: false,
    });
    await this.release(sources);
    this.clearing = false;
  }
  async dispose(): Promise<void> {
    this.disposed = true;
    this.listeners.clear();
    await this.clear();
  }
  private async release(sources: readonly PdfDocumentSource[]): Promise<void> {
    await Promise.allSettled(sources.map((source) => source.close()));
  }
}
