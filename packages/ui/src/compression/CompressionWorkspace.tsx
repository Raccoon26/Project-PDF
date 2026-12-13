import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  CompatibilityError,
  MutationError,
  compressionPolicy,
  defaultCompressionOptions,
  mutationErrorCode,
  validateCompressionOptions,
  type CompressionAnalysis,
  type CompressionOptions,
  type CompressionProgress,
  type CompressionResult,
  type CompressionSession,
  type PdfDocumentSource,
} from '@pdf/pdf-core';
import type { Messages } from '@pdf/i18n';
import type { RegisterGuard } from '../composition/runtime';
import { devicePolicy, useConversionJob } from '../conversion/job';
import { Modal } from '../viewer/Modal';
import type { ViewerRuntime } from '../viewer/Viewer';
import { CompressionPreview } from './CompressionPreview';
import { CompressionSettings } from './CompressionSettings';

type Status = 'queued' | 'running' | 'done' | 'cancelled' | 'failed';
type Item = {
  id: number;
  source: PdfDocumentSource;
  status: Status;
  analysis?: CompressionAnalysis;
  result?: Omit<CompressionResult, 'bytes'> | undefined;
  output?: Blob | undefined;
  preset?: CompressionOptions['preset'];
  error?: string | undefined;
  saved?: boolean;
};
type ActiveRun = {
  stop: boolean;
  item?: number;
  cancelled: Set<number>;
  abort?: AbortController;
};

function outputName(item: Item) {
  const stem = item.source.name
    .replace(/\.pdf$/iu, '')
    // Windows file names exclude ASCII control characters.
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/gu, '-');
  return `compressed-${item.id}-${[...stem].slice(0, 38).join('').normalize('NFC')}.pdf`;
}

export function CompressionWorkspace({
  runtime,
  allText,
  locale,
  interactive,
  registerGuard,
}: {
  runtime: ViewerRuntime;
  allText: Messages;
  locale: string;
  interactive: boolean;
  registerGuard: RegisterGuard;
}) {
  const text = allText.compression;
  const [rows, setRows] = useState<readonly Item[]>([]);
  const current = useRef<readonly Item[]>([]);
  const [id, setId] = useState<number>();
  const serial = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const [options, setOptions] = useState<CompressionOptions>(
    defaultCompressionOptions,
  );
  const [inspecting, setInspecting] = useState(false);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [batch, setBatch] = useState<{ completed: number; total: number }>();
  const [progress, setProgress] = useState<CompressionProgress>();
  const [error, setError] = useState<string>();
  const [leave, setLeave] = useState<() => void>();
  const [side, setSide] = useState<'before' | 'after'>('before');
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(1);
  const active = useRef<ActiveRun | undefined>(undefined);
  const detecting = useRef<AbortController | undefined>(undefined);
  const prepared = useRef<
    { id: number; session: CompressionSession } | undefined
  >(undefined);
  const alive = useRef(false);
  const discardNavigation = useRef(false);
  const saveJob = useConversionJob();
  const selected = rows.find((row) => row.id === id);
  const results = rows.filter((row) => row.output);
  const exact = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const ratio = useMemo(
    () =>
      new Intl.NumberFormat(locale, {
        style: 'percent',
        maximumFractionDigits: 1,
      }),
    [locale],
  );

  const changeRows = useCallback(
    (change: (value: readonly Item[]) => readonly Item[]) => {
      current.current = change(current.current);
      if (alive.current) setRows(current.current);
    },
    [],
  );
  const update = useCallback(
    (item: number, changes: Partial<Item>) => {
      changeRows((value) =>
        value.map((row) => (row.id === item ? { ...row, ...changes } : row)),
      );
    },
    [changeRows],
  );
  const errorText = useCallback(
    (failure: unknown) => {
      if (
        failure instanceof CompatibilityError &&
        failure.reason.startsWith('signature-')
      )
        return text.protected;
      if (failure instanceof CompatibilityError)
        return allText.viewer.management.capabilities[failure.reason];
      return allText.viewer.management.errors[mutationErrorCode(failure)];
    },
    [allText.viewer.management, text.protected],
  );
  function cancelBatch() {
    const run = active.current;
    if (!run) return;
    run.stop = true;
    run.abort?.abort();
  }
  useLayoutEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      detecting.current?.abort();
      prepared.current?.session.close();
      cancelBatch();
      for (const item of current.current) void item.source.close();
    };
  }, []);
  useEffect(() => {
    if (runtime.listenClose) return;
    const protect = (event: BeforeUnloadEvent) => {
      if (
        !discardNavigation.current &&
        (active.current ||
          saveJob.busy ||
          current.current.some((item) => item.output && !item.saved))
      ) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [runtime.listenClose, saveJob.busy]);
  const confirmLeave = useCallback(
    (action: () => void) => {
      if (
        active.current ||
        current.current.some((item) => item.output && !item.saved) ||
        saveJob.busy
      )
        setLeave(() => action);
      else action();
    },
    [saveJob.busy],
  );
  useEffect(() => registerGuard(confirmLeave), [registerGuard, confirmLeave]);
  useEffect(() => {
    let disposed = false;
    let stop: (() => void) | undefined;
    void runtime.listenClose?.(confirmLeave).then((fn) => {
      if (disposed) fn();
      else stop = fn;
    });
    return () => {
      disposed = true;
      stop?.();
    };
  }, [runtime, confirmLeave]);

  const add = useCallback(
    (sources: readonly PdfDocumentSource[]) => {
      let total = current.current.reduce(
        (sum, item) => sum + item.source.sizeBytes,
        0,
      );
      const accepted: Item[] = [];
      let rejected = false;
      for (const source of sources) {
        if (
          !alive.current ||
          active.current ||
          current.current.length + accepted.length >=
            compressionPolicy.maxFiles ||
          source.sizeBytes < 1 ||
          source.sizeBytes > compressionPolicy.maxInputBytes ||
          total + source.sizeBytes > compressionPolicy.maxBatchBytes
        ) {
          rejected = true;
          void source.close();
          continue;
        }
        total += source.sizeBytes;
        accepted.push({ id: ++serial.current, source, status: 'queued' });
      }
      if (!alive.current) return;
      setError(rejected ? text.limits : undefined);
      if (accepted.length) {
        changeRows((previous) => [...previous, ...accepted]);
        setId((previous) => previous ?? accepted[0]!.id);
      }
    },
    [changeRows, text.limits],
  );
  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void runtime.composition
      ?.listenManyDrops?.(
        (sources) => {
          if (disposed) for (const source of sources) void source.close();
          else add(sources);
        },
        () => {
          if (!disposed) setError(text.fileError);
        },
      )
      .then((stop) => {
        if (disposed) stop();
        else unlisten = stop;
      })
      .catch(() => {
        if (!disposed) setError(text.fileError);
      });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [add, runtime, text.fileError]);

  const inspectId = selected?.id;
  useEffect(() => {
    const row = current.current.find((item) => item.id === inspectId);
    if (!row || row.analysis || !runtime.createCompressionEngine) return;
    const ctrl = new AbortController();
    detecting.current = ctrl;
    setInspecting(true);
    void runtime
      .createCompressionEngine()
      .then(async (engine) => {
        if (ctrl.signal.aborted) return;
        const session = await engine.open(row.source, {
          signal: ctrl.signal,
          budget: devicePolicy(row.source.sizeBytes),
        });
        if (ctrl.signal.aborted) session.close();
        else {
          prepared.current = { id: row.id, session };
          update(row.id, { analysis: session.analysis, error: undefined });
        }
      })
      .catch((failure) => {
        if (!ctrl.signal.aborted)
          update(row.id, { status: 'failed', error: errorText(failure) });
      })
      .finally(() => {
        if (!ctrl.signal.aborted) {
          detecting.current = undefined;
          setInspecting(false);
        }
      });
    return () => {
      ctrl.abort();
      if (prepared.current?.id === row.id) {
        prepared.current.session.close();
        prepared.current = undefined;
      }
    };
  }, [inspectId, runtime, update, errorText]);

  async function selectFiles() {
    if (adding || busy) return;
    if (!runtime.composition?.chooseMany) {
      input.current?.click();
      return;
    }
    setAdding(true);
    try {
      add(await runtime.composition.chooseMany(text.open));
    } catch {
      if (alive.current) setError(text.fileError);
    } finally {
      if (alive.current) setAdding(false);
    }
  }
  function selectItem(next: number | undefined) {
    setInspecting(false);
    setId(next);
    setSide('before');
    setPage(0);
    setZoom(1);
  }
  function remove(item: Item) {
    changeRows((value) => value.filter((row) => row.id !== item.id));
    if (item.id === id) selectItem(current.current[0]?.id);
    void item.source.close();
  }
  async function run(only?: number) {
    if (active.current || inspecting || !runtime.createCompressionEngine)
      return;
    try {
      validateCompressionOptions(options);
    } catch {
      setError(text.invalidSettings);
      return;
    }
    const targets = current.current.filter(
      (item) => only === undefined || only === item.id,
    );
    if (!targets.length) return;
    const work: ActiveRun = { stop: false, cancelled: new Set() };
    active.current = work;
    setBusy(true);
    setError(undefined);
    setBatch({ total: targets.length, completed: 0 });
    setSide('before');
    for (const item of targets) update(item.id, { status: 'queued' });
    try {
      const engine = await runtime.createCompressionEngine();
      for (const [index, item] of targets.entries()) {
        if (!alive.current || work.stop) break;
        if (work.cancelled.has(item.id)) continue;
        const ctrl = new AbortController();
        work.item = item.id;
        work.abort = ctrl;
        const job = {
          signal: ctrl.signal,
          budget: devicePolicy(item.source.sizeBytes),
        };
        setProgress({ phase: 'analysis' });
        update(item.id, { status: 'running', error: undefined });
        let session: CompressionSession | undefined;
        try {
          if (prepared.current?.id === item.id)
            session = prepared.current.session;
          else prepared.current?.session.close();
          prepared.current = undefined;
          session ??= await engine.open(item.source, job);
          if (!alive.current || ctrl.signal.aborted)
            throw new MutationError('cancelled');
          update(item.id, { analysis: session.analysis });
          const { bytes, ...result } = await session.run(
            options,
            job,
            (value) => {
              if (alive.current && !ctrl.signal.aborted) setProgress(value);
            },
          );
          if (!alive.current || ctrl.signal.aborted)
            throw new MutationError('cancelled');
          update(item.id, {
            result,
            preset: options.preset,
            output: bytes && new Blob([bytes], { type: 'application/pdf' }),
            status: 'done',
            saved: false,
          });
        } catch (failure) {
          if (alive.current)
            update(
              item.id,
              ctrl.signal.aborted
                ? { status: 'cancelled' }
                : { status: 'failed', error: errorText(failure) },
            );
        } finally {
          session?.close();
        }
        if (alive.current)
          setBatch({ total: targets.length, completed: index + 1 });
      }
    } catch (failure) {
      if (alive.current) setError(errorText(failure));
    } finally {
      if (alive.current) {
        const ids = new Set(targets.map((item) => item.id));
        changeRows((value) =>
          value.map((item) =>
            ids.has(item.id) && item.status === 'queued'
              ? { ...item, status: 'cancelled' }
              : item,
          ),
        );
        setBusy(false);
        setProgress(undefined);
      }
      active.current = undefined;
    }
  }
  function cancelItem(item: Item) {
    const work = active.current;
    if (!work) return;
    work.cancelled.add(item.id);
    if (work.item === item.id) work.abort?.abort();
    else update(item.id, { status: 'cancelled' });
  }
  function save(items: readonly Item[]) {
    const total = items.reduce(
      (sum, item) => sum + (item.output?.size ?? 0),
      0,
    );
    void saveJob.run(async (job) => {
      if (items.length === 1) {
        const item = items[0]!;
        const bytes = new Uint8Array(await item.output!.arrayBuffer());
        await runtime.saveTarget.save(bytes, outputName(item), text.save, job);
      } else {
        const target = await runtime.composition!.batchSaveTarget.begin(
          items.map(outputName),
          text.saveAll,
          'pdfneko-compressed.zip',
          job,
        );
        try {
          for (const item of items)
            await target.write(
              outputName(item),
              new Uint8Array(await item.output!.arrayBuffer()),
              job,
            );
          await target.commit(job);
        } catch (failure) {
          await target.abort();
          throw failure;
        }
      }
      for (const item of items) update(item.id, { saved: true });
    }, total);
  }

  const after = useMemo<PdfDocumentSource | undefined>(() => {
    const blob = selected?.output;
    if (!blob || !selected) return;
    return {
      name: outputName(selected),
      sizeBytes: blob.size,
      async readRange(offset, length, job) {
        if (job.signal.aborted) throw new MutationError('cancelled');
        return new Uint8Array(
          await blob.slice(offset, offset + length).arrayBuffer(),
        );
      },
      async close() {},
    };
  }, [selected]);
  const source = side === 'after' && after ? after : selected?.source;
  const disabled = !interactive || busy || saveJob.busy || adding;
  const result = selected?.result;
  const analysis = selected?.analysis;

  return (
    <section
      className="compression-workspace"
      aria-label={text.title}
      onDragOver={runtime.fromFile ? (e) => e.preventDefault() : undefined}
      onDrop={
        runtime.fromFile
          ? (e) => {
              e.preventDefault();
              if (disabled) return;
              add(
                [...e.dataTransfer.files].map((file) =>
                  runtime.fromFile!(file),
                ),
              );
            }
          : undefined
      }
    >
      <aside className="compression-controls">
        <h2>{text.title}</h2>
        <button
          type="button"
          data-control="compression.open"
          className="primary-action"
          disabled={disabled}
          onClick={() => void selectFiles()}
        >
          {text.open}
        </button>
        {!!runtime.fromFile && (
          <input
            ref={input}
            hidden
            data-control="compression.file"
            accept="application/pdf,.pdf"
            disabled={disabled}
            multiple
            type="file"
            onChange={(e) => {
              add(
                [...(e.currentTarget.files ?? [])].map((file) =>
                  runtime.fromFile!(file),
                ),
              );
              e.currentTarget.value = '';
            }}
          />
        )}
        {!rows.length && <p>{text.drop}</p>}
        <ul className="compression-queue" aria-label={text.queue}>
          {rows.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                data-control="compression.select"
                aria-pressed={item.id === id}
                disabled={busy}
                onClick={() => selectItem(item.id)}
              >
                {item.source.name}
              </button>
              <small>
                {exact.format(item.source.sizeBytes)} {text.bytes} ·{' '}
                {text.status[item.status]}
              </small>
              {busy && ['queued', 'running'].includes(item.status) ? (
                <button
                  type="button"
                  data-control="compression.cancel-item"
                  onClick={() => cancelItem(item)}
                >
                  {text.cancel}
                </button>
              ) : (
                <button
                  type="button"
                  data-control="compression.remove"
                  disabled={disabled}
                  onClick={() => remove(item)}
                >
                  {text.remove}
                </button>
              )}
              {item.error && <small role="alert">{item.error}</small>}
            </li>
          ))}
        </ul>
        <CompressionSettings
          text={text}
          options={options}
          setOptions={setOptions}
          disabled={disabled}
        />
        <div className="compression-actions">
          <button
            type="button"
            data-control="compression.start"
            className="primary-action"
            disabled={disabled || inspecting || !rows.length}
            onClick={() => void run()}
          >
            {text.start}
          </button>
          {selected && ['failed', 'cancelled'].includes(selected.status) && (
            <button
              type="button"
              data-control="compression.retry"
              disabled={disabled || inspecting}
              onClick={() => void run(selected.id)}
            >
              {text.retry}
            </button>
          )}
          <button
            type="button"
            data-control="compression.cancel"
            disabled={!busy}
            onClick={cancelBatch}
          >
            {text.cancelAll}
          </button>
          {results.length > 1 && (
            <button
              type="button"
              data-control="compression.save-all"
              disabled={disabled}
              onClick={() => save(results)}
            >
              {text.saveAll}
            </button>
          )}
        </div>
        {busy && (
          <div role="status">
            {batch && (
              <progress
                aria-label={text.queueProgress}
                value={batch.completed}
                max={batch.total}
              />
            )}
            {progress && (
              <>
                <p>{text.phases[progress.phase]}</p>
                <progress
                  aria-label={text.phases[progress.phase]}
                  value={progress.fraction}
                  max={1}
                />
              </>
            )}
          </div>
        )}
        {inspecting && <p role="status">{text.phases.analysis}</p>}
        {error && <p role="alert">{error}</p>}
        {saveJob.error && (
          <p role="alert">{allText.viewer.management.errors[saveJob.error]}</p>
        )}
      </aside>
      <div className="compression-document">
        {analysis && (
          <dl
            className="compression-metrics"
            data-control="compression.analysis"
          >
            <div>
              <dt>{text.pages}</dt>
              <dd>{exact.format(analysis.pages)}</dd>
            </div>
            <div>
              <dt>{text.images}</dt>
              <dd>
                {exact.format(analysis.images)} ·{' '}
                {exact.format(analysis.imageBytes)} {text.bytes}
              </dd>
            </div>
            <div>
              <dt>{text.eligibleImages}</dt>
              <dd>{exact.format(analysis.editableImages)}</dd>
            </div>
            <div>
              <dt>{text.fonts}</dt>
              <dd>{exact.format(analysis.fonts)}</dd>
            </div>
            <div>
              <dt>{text.rawStreams}</dt>
              <dd>{exact.format(analysis.rawStreams)}</dd>
            </div>
            <div>
              <dt>{text.compressedStreams}</dt>
              <dd>{exact.format(analysis.compressedStreams)}</dd>
            </div>
            <div>
              <dt>{text.duplicates}</dt>
              <dd>{exact.format(analysis.potentialDuplicates)}</dd>
            </div>
            {(analysis.forms || analysis.annotations) && (
              <div>
                <dt>{text.structure}</dt>
                <dd>
                  {[
                    analysis.forms && text.forms,
                    analysis.annotations && text.annotations,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </dd>
              </div>
            )}
          </dl>
        )}
        {result && (
          <div
            className="compression-result"
            data-control="compression.result"
            role="status"
          >
            <p>
              <strong>
                {selected.output ? text.verified : text.unchanged}
              </strong>
            </p>
            <dl className="compression-metrics">
              <div>
                <dt>{text.before}</dt>
                <dd>
                  {exact.format(result.inputBytes)} {text.bytes}
                </dd>
              </div>
              <div>
                <dt>{text.after}</dt>
                <dd>
                  {exact.format(result.outputBytes)} {text.bytes}
                </dd>
              </div>
              <div>
                <dt>{text.savings}</dt>
                <dd>
                  {exact.format(result.inputBytes - result.outputBytes)}{' '}
                  {text.bytes} ·{' '}
                  {ratio.format(1 - result.outputBytes / result.inputBytes)}
                </dd>
              </div>
              <div>
                <dt>{text.duration}</dt>
                <dd>
                  {exact.format(Math.round(result.elapsedMs))}{' '}
                  {text.milliseconds}
                </dd>
              </div>
              <div>
                <dt>{text.optimizedImages}</dt>
                <dd>{exact.format(result.images)}</dd>
              </div>
              <div>
                <dt>{text.reused}</dt>
                <dd>{exact.format(result.duplicates)}</dd>
              </div>
              <div>
                <dt>{text.compressedStreams}</dt>
                <dd>{exact.format(result.streams)}</dd>
              </div>
              <div>
                <dt>{text.settings}</dt>
                <dd>
                  {text.presets[selected.preset!]}
                  {selected.preset !== 'lossless' &&
                    ` · ${result.appliedDpi} DPI · ${result.appliedQuality}%`}
                </dd>
              </div>
            </dl>
            {result.targetMet !== undefined && (
              <p data-control="compression.target-result">
                {result.targetMet ? text.targetMet : text.targetMissed}
              </p>
            )}
            {result.skippedImages > 0 && (
              <details>
                <summary data-control="compression.exclusions">
                  {text.exclusions} ({exact.format(result.skippedImages)})
                </summary>
                <ul>
                  {Object.entries(result.exclusions)
                    .filter(([, count]) => count > 0)
                    .map(([key, count]) => (
                      <li key={key}>
                        {text.skip[key as keyof typeof text.skip]} ·{' '}
                        {exact.format(count)}
                      </li>
                    ))}
                </ul>
              </details>
            )}
            <button
              type="button"
              className="primary-action"
              data-control="compression.save"
              disabled={disabled || !selected.output}
              onClick={() => save([selected])}
            >
              {text.save}
            </button>
            <button
              type="button"
              data-control="compression.reset"
              disabled={disabled}
              onClick={() => {
                setOptions(defaultCompressionOptions);
                update(selected.id, {
                  output: undefined,
                  result: undefined,
                  status: 'queued',
                });
                setSide('before');
              }}
            >
              {text.reset}
            </button>
          </div>
        )}
        {source && analysis && !busy && (
          <>
            <div className="compression-actions" aria-label={text.preview}>
              <button
                type="button"
                data-control="compression.before"
                aria-pressed={side === 'before'}
                onClick={() => setSide('before')}
              >
                {text.before}
              </button>
              <button
                type="button"
                data-control="compression.after"
                aria-pressed={side === 'after'}
                disabled={!after}
                onClick={() => setSide('after')}
              >
                {text.after}
              </button>
              <button
                type="button"
                data-control="compression.previous"
                disabled={page === 0}
                onClick={() => setPage(page - 1)}
              >
                {text.previous}
              </button>
              <span>
                {exact.format(page + 1)} / {exact.format(analysis.pages)}
              </span>
              <button
                type="button"
                data-control="compression.next"
                disabled={page >= analysis.pages - 1}
                onClick={() => setPage(page + 1)}
              >
                {text.next}
              </button>
              <button
                type="button"
                data-control="compression.zoom-out"
                disabled={zoom <= 0.5}
                onClick={() => setZoom(zoom - 0.25)}
              >
                {text.zoomOut}
              </button>
              <span>{ratio.format(zoom)}</span>
              <button
                type="button"
                data-control="compression.zoom-in"
                disabled={zoom >= 1.75}
                onClick={() => setZoom(zoom + 0.25)}
              >
                {text.zoomIn}
              </button>
            </div>
            <CompressionPreview
              source={source}
              runtime={runtime}
              label={side === 'before' ? text.before : text.after}
              errorLabel={text.previewError}
              index={page}
              zoom={zoom}
            />
          </>
        )}
      </div>
      {leave && (
        <Modal label={text.leave} cancel={() => setLeave(undefined)}>
          <p>{text.leave}</p>
          <button
            type="button"
            data-control="compression.leave"
            onClick={() => {
              discardNavigation.current = true;
              cancelBatch();
              saveJob.cancel();
              leave();
              setLeave(undefined);
            }}
          >
            {text.discard}
          </button>
        </Modal>
      )}
    </section>
  );
}
