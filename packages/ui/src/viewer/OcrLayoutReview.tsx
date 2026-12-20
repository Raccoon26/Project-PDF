import { useState } from 'react';
import type { Messages } from '@pdf/i18n';
import {
  layoutAreasOverlap,
  ocrLayoutKinds,
  ocrLayoutPolicy,
  ocrHorizontalLanguages,
  validLayoutArea,
  validTableGrid,
  safeOcrTsv,
  tableColumnSpan,
  type OcrLanguage,
  type OcrLayoutKind,
  type PageBox,
} from '@pdf/pdf-core';
import {
  blockRawRecognition,
  blockText,
  cellRecognitionArea,
  completeLayout,
  copyLayoutTable,
  correctLayoutLine,
  layoutTable,
  type LayoutBlock,
} from './ocr-layout';

export function OcrLayoutReview({
  text,
  blocks,
  busy,
  onApply,
  onDirty,
  recognize,
}: {
  text: Messages['viewer']['ocr'];
  blocks: readonly LayoutBlock[];
  busy: boolean;
  onApply: (blocks: readonly LayoutBlock[]) => boolean;
  onDirty: (dirty: boolean) => void;
  recognize: (block: LayoutBlock) => Promise<LayoutBlock | undefined>;
}) {
  const t = text.layout;
  const [draft, setDraft] = useState<readonly LayoutBlock[]>();
  const [selected, setSelected] = useState(0);
  const [axis, setAxis] = useState<'horizontal' | 'vertical'>('horizontal');
  const [problem, setProblem] = useState(false);
  const [copied, setCopied] = useState(false);
  const [row, setRow] = useState(0),
    [column, setColumn] = useState(0);
  const [coordinates, setCoordinates] = useState<string[]>();
  const [gridRows, setGridRows] = useState<string>(),
    [gridColumns, setGridColumns] = useState<string>();
  const [gridSpans, setGridSpans] = useState<string>();
  const [sequence, setSequence] = useState(0);
  const [lineIndex, setLineIndex] = useState(0);
  const [correction, setCorrection] = useState<string>();
  const visible = draft ?? blocks;
  const current = visible[Math.min(selected, visible.length - 1)];
  const table = current ? layoutTable(current) : [];
  const failedCell = (r: number, c: number) =>
    current?.cells?.find((cell) => cell.row === r && cell.column === c)?.error;
  const selectedCell = current?.cells?.find(
    (cell) => cell.row === row && cell.column === column,
  );
  const editable = selectedCell
    ? (selectedCell.reviewed ?? selectedCell.recognition)
    : (current?.reviewed ?? current?.recognition);
  const languageLabels: Record<OcrLanguage, string> = {
    eng: text.english,
    jpn: text.japanese,
    kor: text.korean,
    'jpn+eng': text.japaneseEnglish,
    'kor+eng': text.koreanEnglish,
    'jpn+kor+eng': text.japaneseKoreanEnglish,
    jpn_vert: text.verticalJapanese,
  };

  function change(next: readonly LayoutBlock[]) {
    setDraft(next);
    setProblem(false);
    setCopied(false);
    onDirty(true);
  }
  function select(index: number) {
    setSelected(index);
    setCoordinates(undefined);
    setGridRows(undefined);
    setGridColumns(undefined);
    setGridSpans(undefined);
    setRow(0);
    setColumn(0);
    setLineIndex(0);
    setCorrection(undefined);
  }
  function update(block: LayoutBlock) {
    change(visible.map((item, index) => (index === selected ? block : item)));
  }
  function pending(
    block: LayoutBlock,
    patch: Partial<LayoutBlock>,
    keepGrid = true,
  ): LayoutBlock {
    return {
      id: block.id,
      area: block.area,
      kind: block.kind,
      language: block.language,
      ...(block.excluded ? { excluded: true } : {}),
      ...(keepGrid && block.grid ? { grid: block.grid } : {}),
      ...patch,
      review: true,
    };
  }
  function move(offset: number) {
    const index = selected + offset;
    if (index < 0 || index >= visible.length) return;
    const next = [...visible];
    [next[selected], next[index]] = [next[index]!, next[selected]!];
    change(next);
    select(index);
  }
  function split() {
    if (
      !current ||
      current.grid ||
      visible.length >= ocrLayoutPolicy.maxRegions
    )
      return;
    const [l, t, r, b] = current.area;
    const midpoint = axis === 'horizontal' ? (t + b) / 2 : (l + r) / 2;
    const boxes: PageBox[] =
      axis === 'horizontal'
        ? [
            [l, t, r, midpoint],
            [l, midpoint, r, b],
          ]
        : [
            [l, t, midpoint, b],
            [midpoint, t, r, b],
          ];
    if (!boxes.every(validLayoutArea)) {
      setProblem(true);
      return;
    }
    const next = [...visible];
    next.splice(
      selected,
      1,
      ...boxes.map((area, index) =>
        pending(current, { id: `review-${sequence}-${index}`, area }),
      ),
    );
    setSequence(sequence + 1);
    change(next);
    select(selected);
  }
  function merge() {
    const other = visible[selected + 1];
    if (!current || !other || current.grid || other.grid) return;
    const area: PageBox = [
      Math.min(current.area[0], other.area[0]),
      Math.min(current.area[1], other.area[1]),
      Math.max(current.area[2], other.area[2]),
      Math.max(current.area[3], other.area[3]),
    ];
    if (
      visible.some(
        (block, i) =>
          i !== selected &&
          i !== selected + 1 &&
          layoutAreasOverlap(area, block.area),
      )
    ) {
      setProblem(true);
      return;
    }
    const next = [...visible];
    next.splice(selected, 2, pending(current, { area, kind: 'text' }));
    change(next);
    select(selected);
  }
  async function retry(block: LayoutBlock) {
    const result = await recognize(block);
    if (result) update(result);
  }
  async function retryCell() {
    if (!current?.cells) return;
    const cell = current.cells.find(
      (item) => item.row === row && item.column === column,
    );
    if (!cell) return;
    const result = await recognize({
      id: current.id,
      area: cellRecognitionArea(cell.area),
      kind: 'text',
      language: current.language,
      review: true,
    });
    if (!result) return;
    update({
      ...current,
      cells: current.cells.map((item) =>
        item === cell
          ? {
              row,
              column,
              area: cell.area,
              ...(result.recognition
                ? { recognition: result.recognition }
                : {}),
              ...(result.error ? { error: result.error } : {}),
            }
          : item,
      ),
    });
  }
  function correct() {
    if (!current || !editable || correction === undefined) return;
    try {
      const reviewed = correctLayoutLine(editable, lineIndex, correction);
      update(
        selectedCell && current.cells
          ? {
              ...current,
              cells: current.cells.map((cell) =>
                cell === selectedCell ? { ...cell, reviewed } : cell,
              ),
            }
          : { ...current, reviewed },
      );
      setCorrection(undefined);
    } catch {
      setProblem(true);
    }
  }
  function applyArea() {
    if (!current || !coordinates) return;
    const area = coordinates.map((edge) =>
      edge.trim() === '' ? NaN : Number(edge) / 100,
    ) as unknown as PageBox;
    if (
      !validLayoutArea(area) ||
      visible.some(
        (block, index) =>
          index !== selected && layoutAreasOverlap(area, block.area),
      )
    ) {
      setProblem(true);
      return;
    }
    update(pending(current, { area }, false));
    setCoordinates(undefined);
  }
  function applyGrid() {
    if (!current) return;
    const edges = (value: string) =>
      value
        .split(',')
        .map((edge) => (edge.trim() === '' ? NaN : Number(edge) / 100));
    const grid = {
      rows:
        gridRows === undefined ? (current.grid?.rows ?? []) : edges(gridRows),
      columns:
        gridColumns === undefined
          ? (current.grid?.columns ?? [])
          : edges(gridColumns),
      ruled: current.grid?.ruled ?? false,
      ...(gridSpans !== undefined
        ? {
            spans: gridSpans.trim().length
              ? gridSpans
                  .trim()
                  .split(/\r?\n/u)
                  .map((line) => {
                    const [row, column, columns] = line.split(',').map(Number);
                    return {
                      row: (row ?? 0) - 1,
                      column: (column ?? 0) - 1,
                      columns: columns ?? 0,
                    };
                  })
              : [],
          }
        : current.grid?.spans
          ? { spans: current.grid.spans }
          : {}),
    };
    if (!validTableGrid(grid, current.area)) {
      setProblem(true);
      return;
    }
    update(pending(current, { grid, kind: 'table' }));
    setRow(0);
    setColumn(0);
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      setProblem(true);
    }
  }
  if (!current) return null;
  return (
    <details className="ocr-layout-review" open>
      <summary data-control="ocr.layout.review">{t.review}</summary>
      <p>{t.reviewNotice}</p>
      <p>
        {t.included
          .replace(
            '{included}',
            String(visible.filter((block) => !block.excluded).length),
          )
          .replace(
            '{excluded}',
            String(visible.filter((block) => block.excluded).length),
          )}
      </p>
      <label className="ocr-setting">
        {t.regions}
        <select
          data-control="ocr.layout.region"
          disabled={busy}
          value={selected}
          onChange={(event) => select(Number(event.currentTarget.value))}
        >
          {visible.map((block, index) => (
            <option key={block.id} value={index}>
              {index + 1}. {t.kinds[block.kind]} ·{' '}
              {languageLabels[block.language]}
              {block.review ? ` · ${t.check}` : ''}
            </option>
          ))}
        </select>
      </label>
      <label className="ocr-controls">
        <input
          type="checkbox"
          data-control="ocr.layout.reviewed"
          checked={!current.review}
          disabled={busy}
          onChange={(event) =>
            update({ ...current, review: !event.currentTarget.checked })
          }
        />
        {t.reviewed}
      </label>
      <label className="ocr-controls">
        <input
          type="checkbox"
          data-control="ocr.layout.exclude"
          checked={!!current.excluded}
          disabled={busy}
          onChange={(event) =>
            update({ ...current, excluded: event.currentTarget.checked })
          }
        />
        {t.exclude}
      </label>
      <div className="ocr-controls">
        <button
          type="button"
          data-control="ocr.layout.up"
          disabled={busy || selected === 0}
          onClick={() => move(-1)}
        >
          {t.up}
        </button>
        <button
          type="button"
          data-control="ocr.layout.down"
          disabled={busy || selected >= visible.length - 1}
          onClick={() => move(1)}
        >
          {t.down}
        </button>
      </div>
      <label className="ocr-setting">
        {t.kind}
        <select
          data-control="ocr.layout.kind"
          disabled={busy}
          value={current.kind}
          onChange={(event) =>
            update({
              ...current,
              kind: event.currentTarget.value as OcrLayoutKind,
              review: true,
            })
          }
        >
          {ocrLayoutKinds.map((kind) => (
            <option key={kind} value={kind}>
              {t.kinds[kind]}
            </option>
          ))}
        </select>
      </label>
      <label className="ocr-setting">
        {text.language}
        <select
          data-control="ocr.layout.language"
          disabled={busy}
          value={current.language}
          onChange={(event) =>
            update(
              pending(current, {
                language: event.currentTarget.value as OcrLanguage,
              }),
            )
          }
        >
          {[...ocrHorizontalLanguages, 'jpn_vert' as const].map((model) => (
            <option key={model} value={model}>
              {languageLabels[model]}
            </option>
          ))}
        </select>
      </label>
      <p>{t.originalText}</p>
      <textarea
        data-control="ocr.layout.region-text"
        aria-label={t.originalText}
        rows={3}
        readOnly
        value={blockRawRecognition(current)
          .map((item) => item.rawText)
          .join('\n')}
      />
      {!current.recognition && !current.cells && (
        <p role="status">
          {current.error ? text.errors[current.error] : t.needsRecognition}
        </p>
      )}
      <button
        type="button"
        data-control="ocr.layout.recognize"
        disabled={busy}
        onClick={() => void retry(current)}
      >
        {t.recognizeRegion}
      </button>
      <button
        type="button"
        data-control="ocr.layout.copy-region"
        disabled={!blockText(current)}
        onClick={() => void copy(blockText(current))}
      >
        {t.copyRegion}
      </button>
      <details>
        <summary data-control="ocr.layout.geometry">{t.geometry}</summary>
        <div className="ocr-controls">
          {(
            coordinates ?? current.area.map((value) => (value * 100).toFixed(2))
          ).map((value, index) => (
            <label key={index}>
              {t.edges[index]}
              <input
                data-control={`ocr.layout.edge-${index}`}
                inputMode="decimal"
                value={value}
                disabled={busy}
                onChange={(event) => {
                  const next = [
                    ...(coordinates ??
                      current.area.map((n) => (n * 100).toFixed(2))),
                  ];
                  next[index] = event.currentTarget.value;
                  setCoordinates(next);
                }}
              />
            </label>
          ))}
          <button
            type="button"
            data-control="ocr.layout.set-area"
            disabled={busy || !coordinates}
            onClick={applyArea}
          >
            {t.setArea}
          </button>
        </div>
        <label>
          {t.splitDirection}
          <select
            data-control="ocr.layout.split-direction"
            value={axis}
            disabled={busy}
            onChange={(event) =>
              setAxis(
                event.currentTarget.value === 'vertical'
                  ? 'vertical'
                  : 'horizontal',
              )
            }
          >
            <option value="horizontal">{text.horizontal}</option>
            <option value="vertical">{t.verticalSplit}</option>
          </select>
        </label>
        <div className="ocr-controls">
          <button
            type="button"
            data-control="ocr.layout.split"
            disabled={
              busy ||
              !!current.grid ||
              visible.length >= ocrLayoutPolicy.maxRegions
            }
            onClick={split}
          >
            {t.split}
          </button>
          <button
            type="button"
            data-control="ocr.layout.merge"
            disabled={
              busy ||
              !!current.grid ||
              !visible[selected + 1] ||
              !!visible[selected + 1]?.grid
            }
            onClick={merge}
          >
            {t.merge}
          </button>
        </div>
      </details>
      {current.kind === 'table' && (
        <details open>
          <summary data-control="ocr.layout.table">{t.table}</summary>
          <p>{t.tableNotice}</p>
          {table.length > 0 && (
            <>
              <div className="ocr-table-scroll">
                <table>
                  <tbody>
                    {table.map((cells, r) => (
                      <tr key={r}>
                        {cells.map((cell, c) =>
                          current.grid &&
                          tableColumnSpan(current.grid, r, c) > 0 ? (
                            <td
                              key={c}
                              colSpan={tableColumnSpan(current.grid, r, c)}
                            >
                              <button
                                type="button"
                                data-control={`ocr.layout.cell-${r}-${c}`}
                                aria-label={`${t.row} ${r + 1}, ${t.column} ${c + 1}: ${failedCell(r, c) ? text.errors[failedCell(r, c)!] : cell || t.empty}`}
                                aria-pressed={row === r && column === c}
                                disabled={busy}
                                onClick={() => {
                                  setRow(r);
                                  setColumn(c);
                                  setLineIndex(0);
                                  setCorrection(undefined);
                                }}
                              >
                                {failedCell(r, c) ? '!' : cell || '—'}
                              </button>
                            </td>
                          ) : null,
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="ocr-controls">
                <button
                  type="button"
                  data-control="ocr.layout.copy-row"
                  disabled={
                    busy ||
                    !!current.cells?.some(
                      (cell) => cell.row === row && !!cell.error,
                    )
                  }
                  onClick={() => void copy(safeOcrTsv([table[row] ?? []]))}
                >
                  {t.copyRow}
                </button>
                <button
                  type="button"
                  data-control="ocr.layout.copy-column"
                  disabled={
                    busy ||
                    !!current.cells?.some(
                      (cell) => cell.column === column && !!cell.error,
                    )
                  }
                  onClick={() =>
                    void copy(
                      safeOcrTsv(table.map((cells) => [cells[column] ?? ''])),
                    )
                  }
                >
                  {t.copyColumn}
                </button>
                <button
                  type="button"
                  data-control="ocr.layout.copy-table"
                  disabled={
                    busy || !!current.cells?.some((cell) => !!cell.error)
                  }
                  onClick={() => void copy(copyLayoutTable(current))}
                >
                  {t.copyTable}
                </button>
                <button
                  type="button"
                  data-control="ocr.layout.retry-cell"
                  disabled={busy}
                  onClick={() => void retryCell()}
                >
                  {t.retryCell}
                </button>
              </div>
            </>
          )}
          <label className="ocr-setting">
            {t.rows}
            <input
              data-control="ocr.layout.grid-rows"
              disabled={busy}
              value={
                gridRows ??
                current.grid?.rows.map((n) => (n * 100).toFixed(6)).join(',') ??
                ''
              }
              onChange={(event) => setGridRows(event.currentTarget.value)}
            />
          </label>
          <label className="ocr-setting">
            {t.columns}
            <input
              data-control="ocr.layout.grid-columns"
              disabled={busy}
              value={
                gridColumns ??
                current.grid?.columns
                  .map((n) => (n * 100).toFixed(6))
                  .join(',') ??
                ''
              }
              onChange={(event) => setGridColumns(event.currentTarget.value)}
            />
          </label>
          <label className="ocr-setting">
            {t.spans}
            <textarea
              data-control="ocr.layout.grid-spans"
              rows={2}
              disabled={busy}
              value={
                gridSpans ??
                current.grid?.spans
                  ?.map(
                    (span) =>
                      `${span.row + 1},${span.column + 1},${span.columns}`,
                  )
                  .join('\n') ??
                ''
              }
              onChange={(event) => setGridSpans(event.currentTarget.value)}
            />
          </label>
          <button
            type="button"
            data-control="ocr.layout.set-grid"
            disabled={busy}
            onClick={applyGrid}
          >
            {t.setGrid}
          </button>
        </details>
      )}
      {!!editable?.lines.length && (
        <details>
          <summary data-control="ocr.layout.correct">{t.correctText}</summary>
          <label className="ocr-setting">
            {t.line}
            <select
              data-control="ocr.layout.correct-line"
              disabled={busy}
              value={lineIndex}
              onChange={(event) => {
                setLineIndex(Number(event.currentTarget.value));
                setCorrection(undefined);
              }}
            >
              {editable.lines.map((item, index) => (
                <option key={index} value={index}>
                  {index + 1}. {item.text}
                </option>
              ))}
            </select>
          </label>
          <label className="ocr-setting">
            {t.correctText}
            <input
              data-control="ocr.layout.correct-value"
              disabled={busy}
              value={correction ?? editable.lines[lineIndex]?.text ?? ''}
              onChange={(event) => setCorrection(event.currentTarget.value)}
            />
          </label>
          <button
            type="button"
            data-control="ocr.layout.correct-apply"
            disabled={busy || correction === undefined}
            onClick={correct}
          >
            {t.applyCorrection}
          </button>
        </details>
      )}
      {copied && <p role="status">{text.copied}</p>}
      {problem && <p role="alert">{t.invalid}</p>}
      {draft && (
        <div className="ocr-controls">
          <button
            type="button"
            className="primary-action"
            data-control="ocr.layout.apply"
            disabled={busy || !completeLayout(draft)}
            onClick={() => {
              if (onApply(draft)) {
                setDraft(undefined);
                onDirty(false);
              }
            }}
          >
            {t.apply}
          </button>
          <button
            type="button"
            data-control="ocr.layout.cancel"
            disabled={busy}
            onClick={() => {
              setDraft(undefined);
              setProblem(false);
              select(0);
              onDirty(false);
            }}
          >
            {text.cancel}
          </button>
        </div>
      )}
    </details>
  );
}
