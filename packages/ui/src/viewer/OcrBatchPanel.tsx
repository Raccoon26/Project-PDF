import { useEffect, useRef, useState } from 'react';
import type { Messages } from '@pdf/i18n';
import {
  compositionPolicy,
  ocrLayoutPolicy,
  type PdfDocumentSource,
} from '@pdf/pdf-core';
import type { ViewerRuntime } from './Viewer';
import {
  processOcrBatchFile,
  type OcrBatchResult,
  type OcrBatchStatus,
  type OcrBatchSettings,
} from './ocr-batch';

interface Entry {
  readonly id: number;
  readonly source: PdfDocumentSource;
  readonly status: OcrBatchStatus;
  readonly result?: OcrBatchResult;
}
export function OcrBatchPanel({
  runtime,
  platform,
  settings,
  text,
  disabled,
  onBusy,
}: {
  runtime: ViewerRuntime;
  platform: 'web' | 'desktop';
  settings: Omit<OcrBatchSettings, 'range' | 'skipText'>;
  text: Messages['viewer']['ocr'];
  disabled: boolean;
  onBusy: (busy: boolean) => void;
}) {
  const t = text.layout;
  const [entries, setEntries] = useState<readonly Entry[]>([]);
  const ownEntries = useRef<readonly Entry[]>([]);
  const [running, setRunning] = useState(false),
    [picking, setPicking] = useState(false);
  const [first, setFirst] = useState('1'),
    [last, setLast] = useState('1');
  const [range, setRange] = useState(false),
    [skipText, setSkipText] = useState(true);
  const [error, setError] = useState(false);
  const [progress, setProgress] = useState({
    completed: 0,
    total: 0,
    fraction: 0,
  });
  const input = useRef<HTMLInputElement>(null);
  const alive = useRef(true);
  const owner = useRef<AbortController | null>(null),
    current = useRef<AbortController | null>(null);
  const work = useRef<Promise<void> | undefined>(undefined);
  const cancelledEntries = useRef(new Set<number>());
  const chooseOwner = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      owner.current?.abort();
      const sources = ownEntries.current.map(({ source }) => source);
      ownEntries.current = [];
      void (work.current ?? Promise.resolve()).finally(() =>
        Promise.allSettled(sources.map((source) => source.close())),
      );
    };
  }, []);
  function update(next: readonly Entry[]) {
    ownEntries.current = next;
    if (alive.current) setEntries(next);
  }
  async function intake(sources: readonly PdfDocumentSource[]) {
    if (!sources.length) return;
    if (
      !alive.current ||
      sources.length > ocrLayoutPolicy.maxFiles ||
      sources.reduce((sum, source) => sum + source.sizeBytes, 0) >
        compositionPolicy.maxAggregateSourceBytes
    ) {
      await Promise.allSettled(sources.map((source) => source.close()));
      if (alive.current) setError(true);
      return;
    }
    const previous = ownEntries.current;
    update(sources.map((source, id) => ({ source, id, status: 'queued' })));
    setError(false);
    await Promise.allSettled(previous.map(({ source }) => source.close()));
  }
  async function choose() {
    if (owner.current || chooseOwner.current || disabled) return;
    if (!runtime.composition?.chooseMany) {
      input.current?.click();
      return;
    }
    chooseOwner.current = true;
    setPicking(true);
    onBusy(true);
    try {
      await intake(await runtime.composition.chooseMany(t.chooseFiles));
    } catch {
      if (alive.current) setError(true);
    } finally {
      chooseOwner.current = false;
      if (alive.current) {
        setPicking(false);
        onBusy(false);
      }
    }
  }
  function start(retry: boolean) {
    if (owner.current || chooseOwner.current || disabled) return;
    const queue = ownEntries.current.filter((entry) =>
      retry
        ? entry.status === 'failed' ||
          entry.status === 'cancelled' ||
          entry.status === 'partial'
        : entry.status === 'queued',
    );
    if (!queue.length) return;
    const abort = new AbortController();
    cancelledEntries.current.clear();
    owner.current = abort;
    setRunning(true);
    onBusy(true);
    setError(false);
    const config = {
      ...settings,
      ...(range ? { range: { first, last } } : {}),
      skipText,
    };
    work.current = (async () => {
      for (const [index, entry] of queue.entries()) {
        if (abort.signal.aborted) break;
        if (cancelledEntries.current.has(entry.id)) {
          if (alive.current)
            setProgress({
              completed: index + 1,
              total: queue.length,
              fraction: 0,
            });
          continue;
        }
        const file = new AbortController();
        current.current = file;
        const signal = AbortSignal.any([abort.signal, file.signal]);
        update(
          ownEntries.current.map((item) =>
            item.id === entry.id ? { ...item, status: 'running' } : item,
          ),
        );
        if (alive.current)
          setProgress({ completed: index, total: queue.length, fraction: 0 });
        const result = await processOcrBatchFile(
          runtime,
          entry.source,
          platform,
          config,
          text.searchableSave,
          signal,
          (fraction) => {
            if (alive.current && !signal.aborted)
              setProgress({ completed: index, total: queue.length, fraction });
          },
        );
        if (alive.current) {
          update(
            ownEntries.current.map((item) =>
              item.id === entry.id
                ? { ...item, status: result.status, result }
                : item,
            ),
          );
          setProgress({
            completed: index + 1,
            total: queue.length,
            fraction: 0,
          });
        }
      }
    })().finally(() => {
      if (abort.signal.aborted && alive.current)
        update(
          ownEntries.current.map((entry) =>
            queue.some((item) => item.id === entry.id) &&
            entry.status === 'queued'
              ? { ...entry, status: 'cancelled' }
              : entry,
          ),
        );
      owner.current = null;
      current.current = null;
      if (alive.current) {
        setRunning(false);
        onBusy(false);
      }
    });
  }
  async function clear() {
    const previous = ownEntries.current;
    update([]);
    setProgress({ completed: 0, total: 0, fraction: 0 });
    await Promise.allSettled(previous.map(({ source }) => source.close()));
  }
  function cancelQueued(id: number) {
    cancelledEntries.current.add(id);
    update(
      ownEntries.current.map((entry) =>
        entry.id === id && entry.status === 'queued'
          ? { ...entry, status: 'cancelled' }
          : entry,
      ),
    );
  }
  const locked = running || picking || disabled;
  return (
    <details
      className="ocr-advanced"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && running) {
          event.stopPropagation();
          abortBatch();
        }
      }}
    >
      <summary data-control="ocr.batch.open">{t.batch}</summary>
      <p>{t.batchNotice}</p>
      <button
        type="button"
        data-control="ocr.batch.choose"
        disabled={locked}
        aria-busy={picking}
        onClick={() => void choose()}
      >
        {t.chooseFiles}
      </button>
      {!runtime.composition?.chooseMany && (
        <input
          hidden
          ref={input}
          type="file"
          multiple
          accept="application/pdf,.pdf"
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = '';
            if (runtime.fromFile) void intake(files.map(runtime.fromFile));
          }}
        />
      )}
      <label className="ocr-setting">
        {text.pages}
        <select
          data-control="ocr.batch.scope"
          value={range ? 'range' : 'all'}
          disabled={locked}
          onChange={(event) => setRange(event.currentTarget.value === 'range')}
        >
          <option value="all">{t.batchAll}</option>
          <option value="range">{text.range}</option>
        </select>
      </label>
      {range && (
        <div className="ocr-controls">
          <label>
            {text.from}
            <input
              data-control="ocr.batch.first"
              inputMode="numeric"
              disabled={locked}
              value={first}
              onChange={(event) => setFirst(event.currentTarget.value)}
            />
          </label>
          <label>
            {text.to}
            <input
              data-control="ocr.batch.last"
              inputMode="numeric"
              disabled={locked}
              value={last}
              onChange={(event) => setLast(event.currentTarget.value)}
            />
          </label>
        </div>
      )}
      <label className="ocr-controls">
        <input
          type="checkbox"
          data-control="ocr.batch.skip"
          checked={skipText}
          disabled={locked}
          onChange={(event) => setSkipText(event.currentTarget.checked)}
        />
        {text.skipText}
      </label>
      <div className="ocr-controls">
        <button
          type="button"
          data-control="ocr.batch.start"
          disabled={
            locked || !entries.some((entry) => entry.status === 'queued')
          }
          onClick={() => start(false)}
        >
          {t.batchStart}
        </button>
        <button
          type="button"
          data-control="ocr.batch.retry"
          disabled={
            locked ||
            !entries.some(
              (entry) =>
                entry.status === 'failed' ||
                entry.status === 'cancelled' ||
                entry.status === 'partial',
            )
          }
          onClick={() => start(true)}
        >
          {t.batchRetry}
        </button>
        <button
          type="button"
          data-control="ocr.batch.clear"
          disabled={locked || !entries.length}
          onClick={() => void clear()}
        >
          {t.batchClear}
        </button>
      </div>
      {running && (
        <div className="ocr-controls">
          <button
            type="button"
            data-control="ocr.batch.cancel-file"
            onClick={() => current.current?.abort()}
          >
            {t.batchCancelFile}
          </button>
          <button
            type="button"
            data-control="ocr.batch.cancel"
            onClick={abortBatch}
          >
            {t.batchCancel}
          </button>
        </div>
      )}
      {entries.length > 0 && (
        <>
          <progress
            data-control="ocr.batch.progress"
            aria-label={t.batchProgress}
            value={progress.completed + progress.fraction}
            max={Math.max(progress.total, 1)}
          />
          <progress
            data-control="ocr.batch.file-progress"
            aria-label={t.batchFileProgress}
            value={progress.fraction}
            max={1}
          />
          <ul className="ocr-batch-results">
            {entries.map((entry) => (
              <li key={entry.id} data-batch-status={entry.status}>
                <span>{entry.source.name}</span> · {t.batchStatus[entry.status]}
                {entry.status === 'queued' && (
                  <button
                    type="button"
                    data-control={`ocr.batch.cancel-${entry.id}`}
                    aria-label={`${t.batchCancelFile} ${entry.source.name}`}
                    onClick={() => cancelQueued(entry.id)}
                  >
                    {text.cancel}
                  </button>
                )}
                {entry.result && (
                  <span>
                    {' '}
                    ({entry.result.recognized}/
                    {entry.result.recognized +
                      entry.result.skipped +
                      entry.result.failed}
                    )
                  </span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {error && <p role="alert">{t.batchLimit}</p>}
      {entries.some((entry) => entry.status === 'partial') && (
        <p role="status">{t.batchPartial}</p>
      )}
    </details>
  );
  function abortBatch() {
    owner.current?.abort();
  }
}
