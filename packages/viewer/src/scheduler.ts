import { PdfError } from '@pdf/pdf-core';
export interface ScheduledTask {
  readonly promise: Promise<void>;
  cancel(): void;
  reprioritize?(priority: number): void;
}
interface Entry {
  id: number;
  priority: number;
  controller: AbortController;
  run: (signal: AbortSignal) => Promise<void>;
  resolve: () => void;
  reject: (error: unknown) => void;
  started: boolean;
}
/** Small bounded priority queue. Cancellation removes queued jobs immediately; active slots
 * are released only after the underlying renderer really settles, including after abort. */
export class RenderScheduler {
  private queue: Entry[] = [];
  private active = new Set<Entry>();
  private nextId = 0;
  private disposed = false;
  private pumpScheduled = false;
  readonly counts = {
    completed: 0,
    cancelled: 0,
    peakActive: 0,
    peakQueued: 0,
  };
  constructor(
    public concurrency: number,
    public capacity: number,
  ) {
    if (
      !Number.isSafeInteger(concurrency) ||
      concurrency < 1 ||
      !Number.isSafeInteger(capacity) ||
      capacity < 1
    )
      throw new PdfError('resource-limit');
  }
  /** Shrink future work without aborting in-flight render buffers or losing visible-page priority. */
  configure(concurrency: number, capacity: number): void {
    if (
      !Number.isSafeInteger(concurrency) ||
      concurrency < 1 ||
      !Number.isSafeInteger(capacity) ||
      capacity < 1
    )
      throw new PdfError('resource-limit');
    this.concurrency = concurrency;
    this.capacity = capacity;
    for (const entry of this.queue.splice(capacity)) {
      entry.controller.abort();
      entry.reject(new PdfError('cancelled'));
      this.counts.cancelled++;
    }
    this.pump();
  }
  get pending(): number {
    return this.queue.length;
  }
  get running(): number {
    return this.active.size;
  }
  schedule(
    priority: number,
    run: (signal: AbortSignal) => Promise<void>,
  ): ScheduledTask {
    const controller = new AbortController();
    let entry: Entry;
    const promise = new Promise<void>((resolve, reject) => {
      entry = {
        id: this.nextId++,
        priority,
        controller,
        run,
        resolve,
        reject,
        started: false,
      };
    });
    const cancel = () => {
      if (controller.signal.aborted) return;
      controller.abort();
      if (!entry.started) {
        this.queue = this.queue.filter((item) => item !== entry);
        entry.reject(new PdfError('cancelled'));
        this.counts.cancelled++;
      }
    };
    if (this.disposed || this.queue.length >= this.capacity) {
      controller.abort();
      entry!.reject(
        new PdfError(this.disposed ? 'cancelled' : 'resource-limit'),
      );
    } else {
      this.queue.push(entry!);
      this.queue.sort((a, b) => a.priority - b.priority || a.id - b.id);
      this.counts.peakQueued = Math.max(
        this.counts.peakQueued,
        this.queue.length,
      );
      // Coalesce a UI commit so visible-page priority wins even if thumbnail effects run first.
      if (!this.pumpScheduled) {
        this.pumpScheduled = true;
        queueMicrotask(() => {
          this.pumpScheduled = false;
          this.pump();
        });
      }
    }
    return {
      promise,
      cancel,
      reprioritize: (next) => {
        if (
          entry.started ||
          controller.signal.aborted ||
          entry.priority === next
        )
          return;
        entry.priority = next;
        this.queue.sort((a, b) => a.priority - b.priority || a.id - b.id);
      },
    };
  }
  cancelAll(): void {
    const queued = this.queue.splice(0);
    for (const entry of queued) {
      entry.controller.abort();
      entry.reject(new PdfError('cancelled'));
      this.counts.cancelled++;
    }
    for (const entry of this.active) entry.controller.abort();
  }
  dispose(): void {
    this.disposed = true;
    this.cancelAll();
  }
  private pump(): void {
    while (
      !this.disposed &&
      this.active.size < this.concurrency &&
      this.queue.length
    ) {
      const entry = this.queue.shift()!;
      entry.started = true;
      this.active.add(entry);
      this.counts.peakActive = Math.max(
        this.counts.peakActive,
        this.active.size,
      );
      void Promise.resolve()
        .then(() => {
          if (entry.controller.signal.aborted) throw new PdfError('cancelled');
          return entry.run(entry.controller.signal);
        })
        .then(() => {
          if (entry.controller.signal.aborted) throw new PdfError('cancelled');
          this.counts.completed++;
          entry.resolve();
        })
        .catch((error: unknown) => {
          if (entry.controller.signal.aborted) this.counts.cancelled++;
          entry.reject(
            entry.controller.signal.aborted ? new PdfError('cancelled') : error,
          );
        })
        .finally(() => {
          this.active.delete(entry);
          this.pump();
        });
    }
  }
}
