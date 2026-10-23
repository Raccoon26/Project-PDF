import { PdfError, throwIfCancelled } from '@pdf/pdf-core';
import type { JobContext } from '@pdf/core';

/** Owned operations must acknowledge cancellation before their Worker is destroyed. */
export class DocumentJobs {
  private abort = new AbortController();
  private pending = new Set<Promise<unknown>>();
  context(job: JobContext): JobContext {
    throwIfCancelled(this.abort.signal);
    // Cancelled readers keep their slot until the Worker acknowledges cancellation.
    // Bound even hostile-parser/rapid-navigation teardown bookkeeping before new I/O.
    if (this.pending.size >= 64) throw new PdfError('resource-limit');
    return { ...job, signal: AbortSignal.any([job.signal, this.abort.signal]) };
  }
  track<T>(operation: Promise<T>): Promise<T> {
    this.pending.add(operation);
    const settled = () => this.pending.delete(operation);
    // Drain observes settlement; each caller still receives the original result/error.
    void operation.then(settled, settled);
    return operation;
  }
  async stop(): Promise<void> {
    this.abort.abort();
    await Promise.allSettled([...this.pending]);
  }
}
