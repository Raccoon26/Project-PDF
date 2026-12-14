import { useState } from 'react';
import type { Messages } from '@pdf/i18n';
import {
  redactionPolicy,
  type RedactionMark,
  type RedactionPattern,
  type RedactionSearch,
  type RedactionSearchResult,
} from '@pdf/pdf-core';

export type DraftMark = RedactionMark & { readonly term?: string };
const patterns = ['literal', 'email', 'phone', 'postal', 'date'] as const;

export function RedactionSearchPanel({
  text,
  pageCount,
  disabled,
  search,
  add,
}: {
  text: Messages['redaction'];
  pageCount: number;
  disabled: boolean;
  search(query: RedactionSearch): Promise<RedactionSearchResult | undefined>;
  add(marks: DraftMark[]): void;
}) {
  const [pattern, setPattern] = useState<RedactionPattern>('literal');
  const [result, setResult] = useState<RedactionSearchResult>();
  const [visible, setVisible] = useState(20);
  return (
    <details className="security-panel">
      <summary data-control="redaction.search-panel">{text.search}</summary>
      <form
        className="redaction-fields"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          setResult(undefined);
          setVisible(20);
          void search({
            pattern,
            query: String(data.get('query') ?? '').trim(),
            caseSensitive: data.has('case'),
            first: Number(data.get('first')) - 1,
            last: Number(data.get('last')) - 1,
          }).then(setResult);
        }}
      >
        <select
          data-control="redaction.search-pattern"
          aria-label={text.search}
          value={pattern}
          disabled={disabled}
          onChange={(event) => {
            setResult(undefined);
            setPattern(event.currentTarget.value as RedactionPattern);
          }}
        >
          {patterns.map((entry) => (
            <option key={entry} value={entry}>
              {text.patterns[entry]}
            </option>
          ))}
        </select>
        {pattern === 'literal' && (
          <>
            <label className="security-label">
              {text.query}
              <input
                name="query"
                data-control="redaction.search-query"
                type="text"
                required
                maxLength={redactionPolicy.maxQuery}
                disabled={disabled}
              />
            </label>
            <label className="security-option">
              <input
                name="case"
                type="checkbox"
                data-control="redaction.search-case"
                disabled={disabled}
              />
              {text.caseSensitive}
            </label>
          </>
        )}
        <div className="redaction-range">
          <label className="security-label">
            {text.first}
            <input
              name="first"
              data-control="redaction.search-first"
              type="number"
              min={1}
              max={pageCount}
              defaultValue={1}
              required
              disabled={disabled}
            />
          </label>
          <label className="security-label">
            {text.last}
            <input
              name="last"
              data-control="redaction.search-last"
              type="number"
              min={1}
              max={pageCount}
              defaultValue={pageCount}
              required
              disabled={disabled}
            />
          </label>
        </div>
        <button
          type="submit"
          data-control="redaction.search-run"
          disabled={disabled}
        >
          {text.searchButton}
        </button>
      </form>
      {result && (
        <div>
          {!result.matches.length && <p role="status">{text.emptySearch}</p>}
          {!result.pagesWithText && <p>{text.ocr}</p>}
          {result.limited && <p role="status">{text.limited}</p>}
          {!!result.matches.length && (
            <button
              type="button"
              data-control="redaction.search-add-all"
              disabled={disabled}
              onClick={() =>
                add(
                  result.matches.flatMap((match) =>
                    match.marks.map((mark) => ({ ...mark, term: match.text })),
                  ),
                )
              }
            >
              {text.addAll}
            </button>
          )}
          <ul className="redaction-matches">
            {result.matches.slice(0, visible).map((match, index) => (
              <li key={index}>
                <span>
                  {match.marks[0]!.page + 1} · {match.text}
                </span>
                <button
                  type="button"
                  data-control="redaction.search-add"
                  disabled={disabled}
                  onClick={() =>
                    add(
                      match.marks.map((mark) => ({
                        ...mark,
                        term: match.text,
                      })),
                    )
                  }
                >
                  {text.addMatch}
                </button>
              </li>
            ))}
          </ul>
          {result.matches.length > visible && (
            <button
              type="button"
              data-control="redaction.search-more"
              disabled={disabled}
              onClick={() => setVisible(visible + 20)}
            >
              {text.more}
            </button>
          )}
        </div>
      )}
    </details>
  );
}
