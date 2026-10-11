import {
  MutationError,
  compositionPolicy,
  type CompositionPage,
  type OutputPlan,
} from '@pdf/pdf-core';
import { exportFilename } from './editor';

export interface PlanSource {
  readonly id: string;
  readonly name: string;
  readonly sizeBytes: number;
  readonly pageCount: number;
}
export interface CompositionSnapshot {
  readonly sources: readonly PlanSource[];
  readonly pages: readonly CompositionPage[];
}
/** Pure, serializable plan. The owner separately manages read grants/password/preview lifetimes. */
export class CompositionPlan {
  private sequence = 0;
  private state: CompositionSnapshot = { sources: [], pages: [] };
  getSnapshot = (): CompositionSnapshot => this.state;
  add(name: string, sizeBytes: number, pageCount: number): string {
    if (
      !Number.isSafeInteger(sizeBytes) ||
      sizeBytes < 1 ||
      !Number.isSafeInteger(pageCount) ||
      pageCount < 1
    )
      throw new MutationError('invalid-operation');
    if (
      this.state.sources.length >= compositionPolicy.maxSources ||
      this.state.sources.reduce(
        (sum, source) => sum + source.sizeBytes,
        sizeBytes,
      ) > compositionPolicy.maxAggregateSourceBytes ||
      this.state.pages.length + pageCount > compositionPolicy.maxPages
    )
      throw new MutationError('memory-pressure');
    const id = `source-${++this.sequence}`;
    const source = { id, name, sizeBytes, pageCount };
    this.state = {
      sources: [...this.state.sources, source],
      pages: [
        ...this.state.pages,
        ...Array.from({ length: pageCount }, (_, sourceIndex) => ({
          id: `${id}:page-${sourceIndex}`,
          kind: 'source' as const,
          sourceId: id,
          sourceIndex,
          rotation: 0,
        })),
      ],
    };
    return id;
  }
  removeSource(id: string): void {
    this.state = {
      sources: this.state.sources.filter((s) => s.id !== id),
      pages: this.state.pages.filter((p) => p.sourceId !== id),
    };
  }
  reorderSource(id: string, before: number): void {
    const source = this.state.sources.find((s) => s.id === id);
    if (
      !source ||
      !Number.isInteger(before) ||
      before < 0 ||
      before > this.state.sources.length
    )
      throw new MutationError('invalid-operation');
    const previous = this.state.sources.indexOf(source);
    const sources = this.state.sources.filter((s) => s.id !== id);
    sources.splice(before - (previous < before ? 1 : 0), 0, source);
    // Explicit file move groups pages by the new file order, retaining order within each source.
    this.state = {
      sources,
      pages: sources.flatMap((s) =>
        this.state.pages.filter((p) => p.sourceId === s.id),
      ),
    };
  }
  reorderPages(ids: readonly string[], before: number): void {
    const selected = new Set(ids);
    if (
      !ids.length ||
      selected.size !== ids.length ||
      !Number.isInteger(before) ||
      before < 0 ||
      before > this.state.pages.length ||
      ids.some((id) => !this.state.pages.some((p) => p.id === id))
    )
      throw new MutationError('invalid-operation');
    const moving = this.state.pages.filter((p) => selected.has(p.id));
    const removedBefore = this.state.pages
      .slice(0, before)
      .filter((p) => selected.has(p.id)).length;
    const pages = this.state.pages.filter((p) => !selected.has(p.id));
    pages.splice(before - removedBefore, 0, ...moving);
    this.state = { ...this.state, pages };
  }
  removePages(ids: readonly string[]): void {
    const selected = new Set(ids);
    if (
      !ids.length ||
      ids.some((id) => !this.state.pages.some((p) => p.id === id))
    )
      throw new MutationError('invalid-operation');
    const pages = this.state.pages.filter((p) => !selected.has(p.id));
    if (!pages.length) throw new MutationError('last-page');
    this.state = { ...this.state, pages };
  }
  merge(name: string): OutputPlan {
    if (!this.state.pages.length) throw new MutationError('invalid-operation');
    return {
      name: compositionFilename(name, 'merged'),
      pages: this.state.pages,
    };
  }
  clear(): void {
    this.state = { sources: [], pages: [] };
  }
}

export class RangeError extends Error {
  constructor(readonly reason: 'syntax' | 'bounds' | 'duplicate' | 'too-many') {
    super(reason);
    this.name = 'SplitRangeError';
  }
}
/** Commas separate outputs; + joins disjoint spans within ONE output; newline/semicolon also separate outputs. */
export function parseSplitRanges(
  input: string,
  pageCount: number,
): readonly (readonly number[])[] {
  if (
    !Number.isSafeInteger(pageCount) ||
    pageCount < 1 ||
    pageCount > compositionPolicy.maxPages
  )
    throw new RangeError('bounds');
  if (input.length > compositionPolicy.maxRangeCharacters)
    throw new RangeError('too-many');
  const groups = input.trim().split(/[,;\n]/);
  if (groups.length > compositionPolicy.maxOutputs)
    throw new RangeError('too-many');
  let total = 0;
  return groups.map((group) => {
    const values: number[] = [];
    const seen = new Set<number>();
    for (const span of group.split('+')) {
      const match = /^\s*([1-9]\d*)(?:\s*-\s*([1-9]\d*))?\s*$/.exec(span);
      if (!match) throw new RangeError('syntax');
      const first = Number(match[1]),
        last = Number(match[2] ?? match[1]);
      if (
        !Number.isSafeInteger(first) ||
        !Number.isSafeInteger(last) ||
        first > last ||
        last > pageCount
      )
        throw new RangeError('bounds');
      for (let n = first; n <= last; n++) {
        if (seen.has(n)) throw new RangeError('duplicate');
        if (++total > compositionPolicy.maxPages)
          throw new RangeError('too-many');
        seen.add(n);
        values.push(n - 1);
      }
    }
    return values;
  });
}
export function everyNPages(
  pageCount: number,
  count: number,
): readonly (readonly number[])[] {
  if (
    !Number.isSafeInteger(pageCount) ||
    pageCount < 1 ||
    pageCount > compositionPolicy.maxPages ||
    !Number.isSafeInteger(count) ||
    count < 1
  )
    throw new RangeError('bounds');
  if (Math.ceil(pageCount / count) > compositionPolicy.maxOutputs)
    throw new RangeError('too-many');
  return Array.from({ length: Math.ceil(pageCount / count) }, (_, group) =>
    Array.from(
      { length: Math.min(count, pageCount - group * count) },
      (_, i) => group * count + i,
    ),
  );
}
export function compositionFilename(name: string, suffix: string): string {
  if (!/^[a-z0-9-]{1,32}$/i.test(suffix))
    throw new MutationError('invalid-operation');
  // Reuse the tested platform-safe DEV-02 sanitizer; normalize canonically equivalent spellings.
  return exportFilename(
    name.replace(/[\uD800-\uDFFF]/gu, '_').normalize('NFC'),
  ).replace(/-edited\.pdf$/, `-${suffix}.pdf`);
}
export function splitOutputs(
  name: string,
  pages: readonly CompositionPage[],
  ranges: readonly (readonly number[])[],
): readonly OutputPlan[] {
  if (
    !ranges.length ||
    ranges.length > compositionPolicy.maxOutputs ||
    ranges.reduce((n, r) => n + r.length, 0) > compositionPolicy.maxPages
  )
    throw new RangeError('too-many');
  return ranges.map((range, i) => {
    if (
      !range.length ||
      range.some((n) => !Number.isInteger(n) || n < 0 || n >= pages.length)
    )
      throw new RangeError('bounds');
    if (new Set(range).size !== range.length) throw new RangeError('duplicate');
    return {
      name: compositionFilename(name, String(i + 1).padStart(3, '0')),
      pages: range.map((n) => pages[n]!),
    };
  });
}
