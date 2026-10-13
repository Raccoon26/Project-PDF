import {
  PdfError,
  textPolicy,
  throwIfCancelled,
  type PdfTextItem,
  type PdfTextPage,
  type TextMatch,
  type TextPosition,
} from '@pdf/pdf-core';

/** Match-only normalization, retaining offsets across PDF item boundaries and graphemes.
 * Typed maps bound transient indexing memory; cooperative batches keep cancellation responsive. */
function* normalizedBatches(items: readonly PdfTextItem[]) {
  const offsets: number[] = [];
  let source = '';
  for (const item of items) {
    offsets.push(source.length);
    source += item.text + (item.eol ? '\n' : '');
  }
  if (source.length > textPolicy.maxCharacters + textPolicy.maxItems)
    throw new PdfError('resource-limit');
  const capacity = Math.min(2_000_000, source.length * 4 + 1);
  const starts = new Uint32Array(capacity),
    ends = new Uint32Array(capacity);
  let value = '',
    count = 0,
    processed = 0;
  for (const part of new Intl.Segmenter(undefined, {
    granularity: 'grapheme',
  }).segment(source)) {
    for (const char of part.segment.normalize('NFKC').toLowerCase()) {
      const text = /\s/u.test(char) ? ' ' : char;
      if (text === ' ' && value.endsWith(' ')) continue;
      if (count + text.length > capacity) throw new PdfError('resource-limit');
      value += text;
      for (let n = 0; n < text.length; n++) {
        starts[count] = part.index;
        ends[count++] = part.index + part.segment.length;
      }
    }
    if (++processed % 1024 === 0) yield;
  }
  function position(raw: number, end: boolean): TextPosition {
    let low = 0,
      high = offsets.length - 1;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (offsets[mid]! < raw || (!end && offsets[mid] === raw)) low = mid;
      else high = mid - 1;
    }
    return {
      item: low,
      offset: Math.min(items[low]!.text.length, raw - offsets[low]!),
    };
  }
  return { value, starts, ends, position };
}
function matchesIn(
  text: ReturnType<typeof normalizedBatches> extends Generator<unknown, infer T>
    ? T
    : never,
  query: string,
  limit: number,
): TextMatch[] {
  const needle = query
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/gu, ' ')
    .trim();
  if (!needle) return [];
  const matches: TextMatch[] = [];
  let cursor = 0;
  while ((cursor = text.value.indexOf(needle, cursor)) !== -1) {
    if (matches.length >= limit) throw new PdfError('resource-limit');
    matches.push({
      start: text.position(text.starts[cursor]!, false),
      end: text.position(text.ends[cursor + needle.length - 1]!, true),
    });
    cursor += needle.length;
  }
  return matches;
}
export function matchText(
  items: readonly PdfTextItem[],
  query: string,
  limit: number = textPolicy.maxResults,
): TextMatch[] {
  const batches = normalizedBatches(items);
  let next = batches.next();
  while (!next.done) next = batches.next();
  return matchesIn(next.value, query, limit);
}
export async function matchTextAsync(
  items: readonly PdfTextItem[],
  query: string,
  signal: AbortSignal,
  limit: number = textPolicy.maxResults,
): Promise<TextMatch[]> {
  const batches = normalizedBatches(items);
  for (;;) {
    throwIfCancelled(signal);
    const next = batches.next();
    if (next.done) return matchesIn(next.value, query, limit);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}
export interface SearchResult extends TextMatch {
  readonly page: number;
}
export interface SearchState {
  readonly query: string;
  readonly phase: 'idle' | 'searching' | 'complete' | 'cancelled' | 'error';
  readonly results: readonly SearchResult[];
  readonly current: number;
  readonly scanned: number;
  readonly total: number;
  readonly revision: number;
}
const initial = (revision: number): SearchState => ({
  query: '',
  phase: 'idle',
  results: [],
  current: -1,
  scanned: 0,
  total: 0,
  revision,
});
/** One extraction at a time; results capped explicitly. No document-wide retained text index. */
export class DocumentSearch {
  private state = initial(0);
  private listeners = new Set<() => void>();
  private abort: AbortController | undefined;
  constructor(
    private readonly read: (
      page: number,
      signal: AbortSignal,
    ) => Promise<PdfTextPage>,
    private readonly count: () => number,
    private readonly navigate: (page: number) => void,
  ) {}
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private set(value: Partial<SearchState>) {
    this.state = { ...this.state, ...value };
    for (const listener of this.listeners) listener();
  }
  clear() {
    this.abort?.abort();
    this.abort = undefined;
    this.state = initial(this.state.revision + 1);
    for (const listener of this.listeners) listener();
  }
  cancel() {
    this.abort?.abort();
    this.abort = undefined;
    if (this.state.phase === 'searching') this.set({ phase: 'cancelled' });
  }
  async find(query: string): Promise<void> {
    this.clear();
    if (!query.trim()) return;
    if (query.length > textPolicy.maxQuery) {
      this.set({ query, phase: 'error' });
      return;
    }
    const abort = new AbortController();
    this.abort = abort;
    this.set({ query, phase: 'searching', total: this.count() });
    try {
      for (let page = 0; page < this.state.total; page++) {
        throwIfCancelled(abort.signal);
        const content = await this.read(page, abort.signal);
        throwIfCancelled(abort.signal);
        const matches = (
          await matchTextAsync(
            content.items,
            query,
            abort.signal,
            textPolicy.maxResults - this.state.results.length,
          )
        ).map((match) => ({ ...match, page }));
        throwIfCancelled(abort.signal);
        const first = this.state.current < 0 && matches.length > 0;
        this.set({
          results: matches.length
            ? [...this.state.results, ...matches]
            : this.state.results,
          scanned: page + 1,
          ...(first ? { current: 0 } : {}),
        });
        if (first) this.navigate(page + 1);
        // Yield between page batches so input, cancellation and visible rendering win.
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
      throwIfCancelled(abort.signal);
      this.set({ phase: 'complete' });
    } catch {
      if (this.abort === abort && !abort.signal.aborted)
        this.set({ phase: 'error' });
    } finally {
      if (this.abort === abort) this.abort = undefined;
    }
  }
  move(delta: number) {
    if (!this.state.results.length) return;
    const current =
      (this.state.current + delta + this.state.results.length) %
      this.state.results.length;
    this.set({ current });
    this.navigate(this.state.results[current]!.page + 1);
  }
}
