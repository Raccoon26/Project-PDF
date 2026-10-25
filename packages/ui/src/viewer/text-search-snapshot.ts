import type { SearchResult, SearchState } from '@pdf/viewer';

interface PageSearchSnapshot {
  readonly results: readonly SearchResult[];
  readonly active: SearchResult | undefined;
  readonly revision: number;
}

/** One mounted page retains only its highlights, not every progress publication. */
export function textSearchSnapshot(
  read: () => SearchState,
  page: number,
): () => PageSearchSnapshot {
  let previous: PageSearchSnapshot | undefined;
  return (): PageSearchSnapshot => {
    const state = read();
    const results = state.results.filter((match) => match.page === page);
    const selected = state.results[state.current];
    const active = selected?.page === page ? selected : undefined;
    if (
      previous &&
      previous.revision === state.revision &&
      previous.active === active &&
      previous.results.length === results.length &&
      results.every((match, index) => match === previous!.results[index])
    )
      return previous;
    return (previous = { results, active, revision: state.revision });
  };
}
