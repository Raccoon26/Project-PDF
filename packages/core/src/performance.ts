/** Conservative hints, not a claim to know free RAM. Pressure always wins over hardware hints. */
export interface PerformanceHints {
  readonly memoryGiB?: number;
  readonly cores?: number;
  readonly pressure?: boolean;
  readonly workloadBytes?: number;
}
export function performancePolicy(hints: PerformanceHints = {}) {
  const memory = Number.isFinite(hints.memoryGiB) ? hints.memoryGiB! : 2;
  const cores = Number.isFinite(hints.cores) ? hints.cores! : 2;
  const pressured =
    hints.pressure === true || (hints.workloadBytes ?? 0) > 64 * 1024 * 1024;
  const tier =
    pressured || memory <= 2 || cores <= 2
      ? 0
      : memory >= 8 && cores >= 8
        ? 2
        : 1;
  return Object.freeze({
    maxConcurrency: [1, 2, 3][tier]!,
    maxQueuedJobs: [24, 28, 32][tier]!,
    maxMemoryBytes: [96, 192, 384][tier]! * 1024 * 1024,
    maxImagePixels: [8, 16, 32][tier]! * 1_000_000,
    cacheBytes: [4, 12, 24][tier]! * 1024 * 1024,
    prefetch: [0, 1, 2][tier]!,
  });
}
/** Exact-key, byte-bounded LRU. Owners include document revision, page, scale and options in keys. */
export class ResourceCache<T> {
  private entries = new Map<string, { value: T; bytes: number }>();
  private bytes = 0;
  constructor(
    private limit: number,
    private readonly release: (value: T) => void,
  ) {}
  get sizeBytes() {
    return this.bytes;
  }
  get(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }
  set(key: string, value: T, bytes: number): boolean {
    if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes > this.limit) {
      this.release(value);
      return false;
    }
    this.delete(key);
    this.entries.set(key, { value, bytes });
    this.bytes += bytes;
    this.trim();
    return true;
  }
  delete(key: string) {
    const entry = this.entries.get(key);
    if (entry) {
      this.entries.delete(key);
      this.bytes -= entry.bytes;
      this.release(entry.value);
    }
  }
  resize(limit: number) {
    this.limit = Math.max(0, limit);
    this.trim();
  }
  clear() {
    for (const key of this.entries.keys()) this.delete(key);
  }
  private trim() {
    while (this.bytes > this.limit)
      this.delete(this.entries.keys().next().value!);
  }
}
