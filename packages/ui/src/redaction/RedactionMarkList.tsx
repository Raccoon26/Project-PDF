import { useState } from 'react';
import type { Messages } from '@pdf/i18n';
import {
  redactionPolicy,
  visibleBox,
  type PageBox,
  type RedactionInspection,
} from '@pdf/pdf-core';
import type { DraftMark } from './RedactionSearchPanel';

const coordinates = ['x0', 'y0', 'x1', 'y1'] as const;

export function RedactionMarkList({
  marks,
  inspection,
  text,
  disabled,
  canUndo,
  canRedo,
  undo,
  redo,
  update,
  moveToPage,
}: {
  marks: DraftMark[];
  inspection: RedactionInspection;
  text: Messages['redaction'];
  disabled: boolean;
  canUndo: boolean;
  canRedo: boolean;
  undo(): void;
  redo(): void;
  update(marks: DraftMark[]): void;
  moveToPage(page: number): void;
}) {
  const [index, setIndex] = useState(0);
  const [invalid, setInvalid] = useState(false);
  const activeIndex = Math.min(index, marks.length - 1);
  const mark = marks[activeIndex];
  const geometry = mark && inspection.pages[mark.page];
  const bounds = geometry && visibleBox(geometry);
  const pageCount = inspection.pages.length;
  return (
    <div className="security-panel">
      <h2>{text.queue}</h2>
      <div className="redaction-toolbar">
        <button
          type="button"
          data-control="redaction.undo"
          disabled={disabled || !canUndo}
          onClick={undo}
        >
          {text.undo}
        </button>
        <button
          type="button"
          data-control="redaction.redo"
          disabled={disabled || !canRedo}
          onClick={redo}
        >
          {text.redo}
        </button>
      </div>
      {!mark || !bounds ? (
        <p>{text.none}</p>
      ) : (
        <>
          <select
            aria-label={text.queue}
            data-control="redaction.mark-select"
            disabled={disabled}
            value={activeIndex}
            onChange={(event) => {
              setInvalid(false);
              setIndex(Number(event.currentTarget.value));
              moveToPage(marks[Number(event.currentTarget.value)]!.page);
            }}
          >
            {marks.map((entry, entryIndex) => (
              <option key={entryIndex} value={entryIndex}>
                {text.page} {entry.page + 1} · {entryIndex + 1}
              </option>
            ))}
          </select>
          <div className="redaction-toolbar">
            <button
              type="button"
              data-control="redaction.mark-page"
              disabled={disabled}
              onClick={() => moveToPage(mark.page)}
            >
              {text.move}
            </button>
            <button
              type="button"
              data-control="redaction.mark-duplicate"
              disabled={disabled || marks.length >= redactionPolicy.maxMarks}
              onClick={() => {
                update([...marks, mark]);
                setIndex(marks.length);
              }}
            >
              {text.duplicate}
            </button>
            <button
              type="button"
              data-control="redaction.mark-remove"
              disabled={disabled}
              onClick={() => {
                setInvalid(false);
                update(
                  marks.filter((_, entryIndex) => entryIndex !== activeIndex),
                );
              }}
            >
              {text.remove}
            </button>
          </div>
          <details>
            <summary data-control="redaction.coordinates-panel">
              {text.coordinate}
            </summary>
            <form
              key={`${activeIndex}:${mark.page}:${mark.box.join(',')}`}
              className="redaction-fields"
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                const box = coordinates.map((coordinate) =>
                  Number(data.get(coordinate)),
                ) as unknown as PageBox;
                const [x0, y0, x1, y1] = box;
                const [left, bottom, right, top] = bounds;
                if (
                  x0 < left - 0.01 ||
                  y0 < bottom - 0.01 ||
                  x1 > right + 0.01 ||
                  y1 > top + 0.01 ||
                  x1 - x0 <= 0.01 ||
                  y1 - y0 <= 0.01
                ) {
                  setInvalid(true);
                  return;
                }
                setInvalid(false);
                update(
                  marks.map((original, entryIndex) =>
                    entryIndex === activeIndex
                      ? { page: original.page, box }
                      : original,
                  ),
                );
              }}
            >
              <div className="redaction-range">
                {coordinates.map((coordinate, dimension) => (
                  <label key={coordinate} className="security-label">
                    {text[coordinate]}
                    <input
                      type="number"
                      name={coordinate}
                      data-control={`redaction.coordinate-${coordinate}`}
                      defaultValue={Number(mark.box[dimension]!.toFixed(3))}
                      step="any"
                      required
                      disabled={disabled}
                    />
                  </label>
                ))}
              </div>
              <button
                type="submit"
                data-control="redaction.coordinates-apply"
                disabled={disabled}
              >
                {text.continue}
              </button>
            </form>
          </details>
          {pageCount > 1 && (
            <details>
              <summary data-control="redaction.repeat-panel">
                {text.multiple}
              </summary>
              <form
                className="redaction-fields"
                onSubmit={(event) => {
                  event.preventDefault();
                  const data = new FormData(event.currentTarget);
                  const start = Number(data.get('first')) - 1;
                  const end = Number(data.get('last')) - 1;
                  if (
                    end < start ||
                    end - start + marks.length > redactionPolicy.maxMarks
                  ) {
                    setInvalid(true);
                    return;
                  }
                  const next: DraftMark[] = [];
                  for (let page = start; page <= end; page++) {
                    if (page === mark.page) continue;
                    const candidate = inspection.pages[page]!;
                    const other = visibleBox(candidate);
                    if (
                      candidate.rotation !== geometry.rotation ||
                      candidate.userUnit !== geometry.userUnit ||
                      other.some(
                        (point, dimension) => point !== bounds[dimension],
                      )
                    ) {
                      setInvalid(true);
                      return;
                    }
                    next.push({ page, box: mark.box });
                  }
                  setInvalid(false);
                  if (next.length) update([...marks, ...next]);
                }}
              >
                <div className="redaction-range">
                  <label className="security-label">
                    {text.first}
                    <input
                      name="first"
                      data-control="redaction.repeat-first"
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
                      data-control="redaction.repeat-last"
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
                  data-control="redaction.repeat"
                  disabled={disabled}
                >
                  {text.repeat}
                </button>
              </form>
            </details>
          )}
          {invalid && <p role="alert">{text.errors['invalid-plan']}</p>}
        </>
      )}
    </div>
  );
}
