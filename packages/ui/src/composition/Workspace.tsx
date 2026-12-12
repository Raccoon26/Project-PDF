import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  CompositionController,
  compositionFilename,
  everyNPages,
  parseSplitRanges,
  splitOutputs,
} from '@pdf/viewer';
import {
  compositionPolicy,
  type OutputPlan,
  type PdfCompositionEngine,
  type PdfDocumentSource,
} from '@pdf/pdf-core';
import type { Messages } from '@pdf/i18n';
import type { ViewerRuntime } from '../viewer/Viewer';
import { Modal } from '../viewer/PageTools';
import { ToolButton } from '../viewer/ToolButton';
import type { RegisterGuard } from './runtime';
import { PagePlan } from './PagePlan';
import { CompositionPreview } from './Preview';
export function CompositionWorkspace({
  runtime,
  mode,
  platform,
  text,
  registerGuard,
}: {
  runtime: ViewerRuntime;
  mode: 'merge' | 'split';
  platform: 'web' | 'desktop';
  text: Messages;
  registerGuard: RegisterGuard;
}) {
  const adapter = runtime.composition!;
  const [controller] = useState(() => {
    let engine: Promise<PdfCompositionEngine> | undefined;
    const get = () => (engine ??= adapter.createCompositionEngine());
    return new CompositionController(
      {
        inspect: async (...args) => (await get()).inspect(...args),
        compose: async (...args) => (await get()).compose(...args),
      },
      adapter.batchSaveTarget,
    );
  });
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [previewId, setPreviewId] = useState('');
  const [method, setMethod] = useState('ranges'),
    [ranges, setRanges] = useState(''),
    [count, setCount] = useState('10');
  const [name, setName] = useState(''),
    [outputPage, setOutputPage] = useState(0),
    [inputError, setInputError] = useState<string | null>(null);
  const [pending, setPending] = useState<{
    action: () => void;
    cancel: () => void;
  } | null>(null);
  const pendingRef = useRef(pending),
    input = useRef<HTMLInputElement>(null),
    lifecycle = useRef(0),
    choosing = useRef(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const busy = state.phase === 'reading' || state.phase === 'exporting';
  const t = text.composition,
    mt = text.viewer.management;
  const output = useMemo((): {
    plans: readonly OutputPlan[];
    error: boolean;
  } => {
    const pages = state.plan.pages;
    if (!pages.length) return { plans: [], error: false };
    try {
      const original = state.plan.sources[0]!.name;
      if (mode === 'merge')
        return {
          plans: [
            {
              name: name
                ? compositionFilename(name, 'output').replace(
                    /-output\.pdf$/,
                    '.pdf',
                  )
                : compositionFilename(original, 'merged'),
              pages,
            },
          ],
          error: false,
        };
      const groups =
        method === 'ranges'
          ? parseSplitRanges(ranges || `1-${pages.length}`, pages.length)
          : method === 'selected'
            ? [
                pages.flatMap((page, index) =>
                  selected.has(page.id) ? [index] : [],
                ),
              ]
            : everyNPages(pages.length, method === 'page' ? 1 : Number(count));
      return {
        plans: splitOutputs(name || original, pages, groups),
        error: false,
      };
    } catch {
      return { plans: [], error: true };
    }
  }, [state.plan, mode, name, method, ranges, selected, count]);
  const save = async () =>
    controller.export(
      output.plans,
      output.plans.length > 1 ? t.saveFolder : text.viewer.management.saveTitle,
      compositionFilename(
        name || state.plan.sources[0]?.name || '',
        'split',
      ).replace(/\.pdf$/, '.zip'),
    );
  const guard = useCallback(
    (action: () => void, cancel: () => void = () => {}) => {
      const current = controller.getSnapshot();
      if (
        pendingRef.current ||
        current.phase === 'reading' ||
        current.phase === 'exporting'
      ) {
        cancel();
        return;
      }
      if (current.dirty) {
        const next = { action, cancel };
        pendingRef.current = next;
        setPending(next);
      } else action();
    },
    [controller],
  );
  useEffect(
    () => registerGuard((action) => guard(action)),
    [registerGuard, guard],
  );
  function resolve(proceed: boolean) {
    const current = pendingRef.current;
    pendingRef.current = null;
    setPending(null);
    if (proceed) current?.action();
    else current?.cancel();
  }
  const intake = useCallback(
    (sources: readonly PdfDocumentSource[]) => {
      const release = () => {
        void Promise.allSettled(sources.map((source) => source.close()));
      };
      if (mode === 'split' && sources.length > 1) {
        setInputError(t.oneOnly);
        release();
        return;
      }
      const add = () => {
        if (mode === 'split') {
          setRanges('');
          setName('');
          setSelected(new Set());
        }
        setInputError(null);
        void controller.add(sources);
      };
      if (mode === 'split' && controller.getSnapshot().plan.sources.length)
        guard(() => {
          void controller.clear().then(add);
        }, release);
      else add();
    },
    [controller, mode, guard, t.oneOnly],
  );
  useEffect(() => {
    const lifetime = lifecycle;
    const generation = ++lifetime.current;
    const unload = (event: BeforeUnloadEvent) => {
      if (controller.getSnapshot().dirty) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', unload);
    return () => {
      window.removeEventListener('beforeunload', unload);
      queueMicrotask(() => {
        if (lifetime.current === generation) {
          pendingRef.current?.cancel();
          void controller.dispose();
        }
      });
    };
  }, [controller]);
  useEffect(() => {
    let active = true;
    const stops: (() => void)[] = [];
    const keep = (stop: () => void) => {
      if (active) stops.push(stop);
      else stop();
    };
    void adapter
      .listenManyDrops?.(
        (sources) => {
          if (active) intake(sources);
          else void Promise.allSettled(sources.map((source) => source.close()));
        },
        () => setInputError(text.viewer.errors['file-read']),
      )
      .then(keep);
    void runtime.listenClose?.((action) => guard(action)).then(keep);
    return () => {
      active = false;
      stops.forEach((stop) => stop());
    };
  }, [adapter, runtime, intake, guard, text.viewer.errors]);
  async function choose() {
    if (choosing.current || busy) return;
    if (runtime.fromFile) {
      input.current?.click();
      return;
    }
    choosing.current = true;
    setPickerOpen(true);
    try {
      const sources = await adapter.chooseMany?.(
        mode === 'merge' ? t.openMany : t.openOne,
      );
      if (sources?.length) intake(sources);
    } catch {
      setInputError(text.viewer.errors['file-read']);
    } finally {
      choosing.current = false;
      setPickerOpen(false);
    }
  }
  const preview =
    state.plan.pages.find((page) => page.id === previewId) ??
    state.plan.pages[0];
  const previewOffset = Math.min(
    outputPage * 20,
    Math.max(0, Math.ceil(output.plans.length / 20) - 1) * 20,
  );
  return (
    <section
      className="composition-workspace"
      aria-label={t[mode]}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes('Files')) event.preventDefault();
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.files.length || !runtime.fromFile) return;
        event.preventDefault();
        intake(Array.from(event.dataTransfer.files, runtime.fromFile));
      }}
    >
      <h2>{t[mode]}</h2>
      <p>{mode === 'merge' ? t.mergeIntro : t.splitIntro}</p>
      <div
        className={
          state.plan.sources.length ? 'page-actions' : 'composition-drop-zone'
        }
      >
        {!state.plan.sources.length && <p>{t.drop}</p>}
        <ToolButton
          className={state.plan.sources.length ? undefined : 'primary-action'}
          icon="open"
          data-control={mode === 'merge' ? 'merge.open' : 'split.open'}
          disabled={busy || pickerOpen}
          aria-busy={pickerOpen}
          onClick={() => void choose()}
          label={
            state.plan.sources.length && mode === 'merge'
              ? t.add
              : mode === 'merge'
                ? t.openMany
                : t.openOne
          }
        />
        {!!state.plan.sources.length && (
          <button
            disabled={busy}
            onClick={() =>
              guard(() => {
                setSelected(new Set());
                setPreviewId('');
                setOutputPage(0);
                void controller.clear();
              })
            }
          >
            {t.clear}
          </button>
        )}
        {!state.plan.sources.length && <p>{text.privacy}</p>}
      </div>
      {runtime.fromFile && (
        <input
          ref={input}
          type="file"
          accept="application/pdf,.pdf"
          multiple={mode === 'merge'}
          hidden
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = '';
            intake(files.map(runtime.fromFile!));
          }}
        />
      )}
      {inputError && <p role="alert">{inputError}</p>}
      {state.issues.map((issue, index) => (
        <p role="alert" key={index}>
          {issue.name}:{' '}
          {issue.reason ? mt.capabilities[issue.reason] : mt.errors[issue.code]}
        </p>
      ))}
      {state.error && (
        <p role="alert">
          {state.reason
            ? mt.capabilities[state.reason]
            : mt.errors[state.error]}
        </p>
      )}
      {state.phase === 'reading' && <p role="status">{t.progress}</p>}
      {!!state.plan.sources.length && (
        <>
          <p>
            {t.summary
              .replace('{files}', String(state.plan.sources.length))
              .replace('{pages}', String(state.plan.pages.length))}{' '}
            {state.dirty ? `· ${t.unsaved}` : ''}
          </p>
          <div className="composition-panels">
            <ol className="composition-sources" aria-label={t.sources}>
              {state.plan.sources.map((source, index) => (
                <li
                  key={source.id}
                  draggable={!busy && mode === 'merge'}
                  onDragStart={(event) => {
                    event.dataTransfer.setData(
                      'application/pdfneko-source',
                      source.id,
                    );
                    event.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(event) => {
                    if (
                      !busy &&
                      event.dataTransfer.types.includes(
                        'application/pdfneko-source',
                      )
                    ) {
                      event.preventDefault();
                      event.currentTarget.dataset.drop = 'before';
                    }
                  }}
                  onDragLeave={(event) => {
                    delete event.currentTarget.dataset.drop;
                  }}
                  onDrop={(event) => {
                    if (
                      busy ||
                      !event.dataTransfer.types.includes(
                        'application/pdfneko-source',
                      )
                    )
                      return;
                    event.preventDefault();
                    event.stopPropagation();
                    delete event.currentTarget.dataset.drop;
                    controller.reorderSource(
                      event.dataTransfer.getData('application/pdfneko-source'),
                      index,
                    );
                  }}
                >
                  <span>
                    {source.name} · {source.pageCount} {t.pages}
                  </span>
                  {mode === 'merge' && (
                    <>
                      <button
                        disabled={busy || index === 0}
                        onClick={() =>
                          controller.reorderSource(source.id, index - 1)
                        }
                      >
                        {t.moveUp}
                      </button>
                      <button
                        disabled={
                          busy || index === state.plan.sources.length - 1
                        }
                        onClick={() =>
                          controller.reorderSource(source.id, index + 2)
                        }
                      >
                        {t.moveDown}
                      </button>
                    </>
                  )}
                  <button
                    disabled={busy}
                    onClick={() => {
                      const remaining = new Set(
                        state.plan.pages
                          .filter((page) => page.sourceId !== source.id)
                          .map((page) => page.id),
                      );
                      setSelected(
                        (previous) =>
                          new Set(
                            [...previous].filter((id) => remaining.has(id)),
                          ),
                      );
                      void controller.removeSource(source.id);
                    }}
                  >
                    {t.removeSource}
                  </button>
                </li>
              ))}
            </ol>
            <div className="composition-content">
              <div>
                {mode === 'split' && (
                  <fieldset disabled={busy}>
                    <legend>{t.method}</legend>
                    <select
                      aria-label={t.method}
                      value={method}
                      onChange={(event) => {
                        controller.markChanged();
                        setMethod(event.target.value);
                      }}
                    >
                      <option value="ranges">{t.ranges}</option>
                      <option value="page">{t.perPage}</option>
                      <option value="every">{t.everyN}</option>
                      <option value="selected">{t.selectedPages}</option>
                    </select>
                    {method === 'ranges' && (
                      <label>
                        {t.ranges}
                        <input
                          aria-label={t.ranges}
                          aria-describedby="composition-range-help"
                          value={ranges}
                          placeholder={`1-${state.plan.pages.length}`}
                          onChange={(event) => {
                            controller.markChanged();
                            setRanges(event.target.value);
                          }}
                        />
                        <small id="composition-range-help">{t.rangeHelp}</small>
                      </label>
                    )}
                    {method === 'every' && (
                      <label>
                        {t.count}
                        <input
                          type="number"
                          min={1}
                          value={count}
                          onChange={(event) => {
                            controller.markChanged();
                            setCount(event.target.value);
                          }}
                        />
                      </label>
                    )}
                    <p>{t.splitHelp}</p>
                  </fieldset>
                )}
                <details open={mode === 'split' && method === 'selected'}>
                  <summary>{t.advanced}</summary>
                  <PagePlan
                    plan={state.plan}
                    controller={controller}
                    selected={selected}
                    setSelected={(next) => {
                      if (method === 'selected') controller.markChanged();
                      setSelected(next);
                    }}
                    preview={setPreviewId}
                    text={t}
                    disabled={busy}
                  />
                </details>
              </div>
              <CompositionPreview
                controller={controller}
                page={preview}
                runtime={runtime}
                text={text}
              />
            </div>
            <section className="composition-output" aria-label={t.outputs}>
              <label>
                {t.outputName}{' '}
                <input
                  value={name}
                  disabled={busy}
                  placeholder={state.plan.sources[0]?.name}
                  onChange={(event) => {
                    controller.markChanged();
                    setName(event.target.value);
                  }}
                  maxLength={200}
                />
              </label>
              <h3>
                {t.outputs} ({output.plans.length})
              </h3>
              {output.error && (
                <p role="alert">
                  {method === 'selected' ? t.noSelection : t.rangesInvalid}
                </p>
              )}
              <ol className="composition-outputs" start={previewOffset + 1}>
                {output.plans
                  .slice(previewOffset, previewOffset + 20)
                  .map((plan) => (
                    <li key={plan.name}>
                      <button
                        disabled={busy}
                        onClick={() => setPreviewId(plan.pages[0]!.id)}
                      >
                        {plan.name} · {plan.pages.length} {t.pages}
                      </button>
                      <small>
                        {plan.pages
                          .slice(0, 12)
                          .map((page) => state.plan.pages.indexOf(page) + 1)
                          .join(', ')}
                        {plan.pages.length > 12 ? '…' : ''}
                      </small>
                    </li>
                  ))}
              </ol>
              {output.plans.length > 20 && (
                <div className="page-actions">
                  <button
                    disabled={previewOffset === 0}
                    onClick={() =>
                      setOutputPage(Math.max(0, previewOffset / 20 - 1))
                    }
                  >
                    {t.previous}
                  </button>
                  <button
                    disabled={previewOffset + 20 >= output.plans.length}
                    onClick={() => setOutputPage(previewOffset / 20 + 1)}
                  >
                    {t.next}
                  </button>
                </div>
              )}
              {output.plans.length >= compositionPolicy.warnOutputs && (
                <p role="status">
                  {t.manyOutputs.replace(
                    '{count}',
                    String(output.plans.length),
                  )}
                </p>
              )}
              <p>{platform === 'web' ? t.webSave : t.desktopSave}</p>
              <button
                className="primary-action"
                disabled={busy || !output.plans.length}
                onClick={() => void save()}
              >
                {mode === 'merge' ? t.saveMerge : t.saveSplit}
              </button>
            </section>
          </div>
        </>
      )}
      {busy && (
        <div role="status">
          <label>
            {t.progress}{' '}
            <progress
              max={state.progress?.totalOutputs ?? 1}
              value={state.progress?.completedOutputs ?? 0}
            />
          </label>
          <button onClick={() => controller.cancel()}>{t.cancel}</button>
        </div>
      )}
      {state.saved && (
        <p role="status">{platform === 'web' ? t.savedWeb : t.saved}</p>
      )}
      {state.warnings.map((warning) => (
        <p role="status" key={warning}>
          {mt.warnings[warning]}
        </p>
      ))}
      {pending && (
        <Modal label={t.dirty} cancel={() => resolve(false)}>
          <p>{t.dirty}</p>
          <div className="dialog-actions">
            <button autoFocus onClick={() => resolve(false)}>
              {t.cancel}
            </button>
            <button onClick={() => resolve(true)}>{t.discard}</button>
            <button
              disabled={!output.plans.length || busy}
              onClick={() => {
                void save().then((saved) => {
                  if (saved) resolve(true);
                });
              }}
            >
              {t.save}
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
