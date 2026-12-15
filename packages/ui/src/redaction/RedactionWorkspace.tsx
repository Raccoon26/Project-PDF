import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { JobContext } from '@pdf/core';
import type { Messages } from '@pdf/i18n';
import {
  RedactionError,
  mutationErrorCode,
  redactionPolicy,
  visibleBox,
  visibleSize,
  type PdfDocumentSource,
  type RedactionEngine,
  type RedactionInspection,
  type RedactionMark,
  type RedactionOutput,
  type SanitizationOption,
} from '@pdf/pdf-core';
import type { RegisterGuard } from '../composition/runtime';
import { devicePolicy } from '../conversion/job';
import { Modal } from '../viewer/Modal';
import type { ViewerRuntime } from '../viewer/Viewer';
import { RedactionPreview } from './RedactionPreview';
import { RedactionSearchPanel, type DraftMark } from './RedactionSearchPanel';
import { RedactionMarkList } from './RedactionMarkList';
import { PrivacyOptions } from './PrivacyOptions';

type Text = Messages['redaction'];
type History = {
  before: readonly DraftMark[][];
  current: DraftMark[];
  after: readonly DraftMark[][];
};
const emptyHistory: History = { before: [], current: [], after: [] };

function memorySource(
  bytes: Uint8Array<ArrayBuffer>,
  name: string,
): PdfDocumentSource {
  return {
    name,
    sizeBytes: bytes.length,
    async readRange(offset, length, { signal }) {
      if (
        signal.aborted ||
        offset < 0 ||
        length < 0 ||
        offset + length > bytes.length
      )
        throw new RedactionError('residue');
      return bytes.slice(offset, offset + length);
    },
    async close() {},
  };
}

async function reopen(
  runtime: ViewerRuntime,
  candidate: PdfDocumentSource,
  inspection: RedactionInspection,
  marks: readonly RedactionMark[],
  terms: readonly string[],
  context: JobContext,
) {
  const engine = await runtime.createEngine();
  const task = engine.createLoad(candidate, context, {});
  try {
    const pdf = await task.promise;
    if (pdf.pageCount !== inspection.pages.length)
      throw new RedactionError('residue');
    const normalized = (value: string) =>
      value
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[\s\u00ad\u200b-\u200d\ufeff]+/gu, '');
    const needles = terms.map(normalized).filter(Boolean);
    const pages = needles.length
      ? inspection.pages.keys()
      : new Set([0, ...marks.map(({ page }) => page)]);
    let searched = 0;
    for (const page of pages) {
      if (context.signal.aborted) throw new RedactionError('cancelled');
      const { width, height } = await pdf.pageMetrics(page, context);
      const [expectedWidth, expectedHeight] = visibleSize(
        inspection.pages[page]!,
      );
      if (
        Math.abs(width - expectedWidth) > 0.1 ||
        Math.abs(height - expectedHeight) > 0.1
      )
        throw new RedactionError('residue');
      if (!needles.length) continue;
      const extracted = await pdf.textPage?.(
        { pageIndex: page, rotation: 0 },
        context,
      );
      if (!extracted) throw new RedactionError('residue');
      const value = normalized(
        extracted.items.map(({ text }) => text).join(''),
      );
      searched += value.length;
      if (searched > redactionPolicy.maxSearchCharacters)
        throw new RedactionError('resource-limit');
      if (needles.some((needle) => value.includes(needle)))
        throw new RedactionError('residue');
    }
  } finally {
    await task.destroy();
  }
}

export function RedactionWorkspace({
  runtime,
  text,
  interactive,
  registerGuard,
}: {
  runtime: ViewerRuntime;
  text: Text;
  interactive: boolean;
  registerGuard: RegisterGuard;
}) {
  const [source, setSource] = useState<PdfDocumentSource>();
  const [sourceVersion, setSourceVersion] = useState(0);
  const [inspection, setInspection] = useState<RedactionInspection>();
  const [history, setHistory] = useState(emptyHistory);
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [mode, setMode] = useState<'area' | 'text'>('area');
  const [color, setColor] = useState('#000000');
  const [selected, setSelected] = useState<SanitizationOption[]>([]);
  const [annotations, setAnnotations] = useState(false);
  const [verify, setVerify] = useState(false);
  const [output, setOutput] = useState<RedactionOutput>();
  const [saved, setSaved] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    kind: 'apply' | 'leave' | 'replace';
    action: () => void;
  }>();
  const [busy, setBusy] = useState(false);
  const progress = useRef<HTMLProgressElement>(null);
  const [error, setError] = useState<keyof Text['errors']>();
  const owned = useRef<PdfDocumentSource | undefined>(undefined);
  const resultBytes = useRef<Uint8Array<ArrayBuffer> | undefined>(undefined);
  const engine = useRef<Promise<RedactionEngine> | undefined>(undefined);
  const currentJob = useRef<AbortController | undefined>(undefined);
  const alive = useRef(false);
  const nativePicker = useRef(false);
  const leaving = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const marks = history.current;
  const dirty = (marks.length > 0 || selected.length > 0) && !saved;
  const geometry = inspection?.pages[page];
  const disabled = busy || !!output || !!inspection?.protection;
  const pageMarks = useMemo(
    () => marks.filter((mark) => mark.page === page),
    [marks, page],
  );
  const result = useMemo(
    () => output && source && memorySource(output.bytes, source.name),
    [output, source],
  );
  const terms = useMemo(
    () =>
      verify
        ? [...new Set(marks.flatMap(({ term }) => (term ? [term] : [])))]
        : [],
    [marks, verify],
  );

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      currentJob.current?.abort();
      void owned.current?.close().catch(() => {});
      resultBytes.current?.fill(0);
    };
  }, []);

  const guard = useCallback(
    (action: () => void) => {
      if (dirty || currentJob.current)
        setConfirmation({ kind: 'leave', action });
      else action();
    },
    [dirty],
  );
  useEffect(() => registerGuard(guard), [guard, registerGuard]);
  useEffect(() => {
    if (!runtime.listenClose) {
      const prevent = (event: BeforeUnloadEvent) => {
        if (!leaving.current && (dirty || currentJob.current))
          event.preventDefault();
      };
      window.addEventListener('beforeunload', prevent);
      return () => window.removeEventListener('beforeunload', prevent);
    }
    let active = true;
    let stop: (() => void) | undefined;
    void runtime
      .listenClose(guard)
      .then((unlisten) => {
        if (active) stop = unlisten;
        else unlisten();
      })
      .catch(() => {});
    return () => {
      active = false;
      stop?.();
    };
  }, [dirty, guard, runtime]);

  async function run<T>(
    inputSource: PdfDocumentSource,
    operation: (
      getEngine: () => Promise<RedactionEngine>,
      context: JobContext,
    ) => Promise<T>,
    fallback: keyof Text['errors'] = 'invalid-pdf',
  ) {
    if (currentJob.current) return;
    const controller = new AbortController();
    currentJob.current = controller;
    setBusy(true);
    setError(undefined);
    try {
      const value = await operation(
        () =>
          (engine.current ??= runtime.createRedactionEngine!().catch(() => {
            engine.current = undefined;
            throw new RedactionError('engine-unavailable');
          })),
        {
          signal: controller.signal,
          budget: devicePolicy(inputSource.sizeBytes),
          onProgress: ({ completed, total }) => {
            if (
              alive.current &&
              !controller.signal.aborted &&
              total &&
              total > 0
            )
              if (progress.current) progress.current.value = completed / total;
          },
        },
      );
      return alive.current && !controller.signal.aborted ? value : undefined;
    } catch (failure) {
      if (alive.current)
        setError(
          controller.signal.aborted ||
            mutationErrorCode(failure) === 'cancelled'
            ? 'cancelled'
            : failure instanceof RedactionError
              ? failure.code
              : fallback,
        );
    } finally {
      currentJob.current = undefined;
      if (alive.current) setBusy(false);
    }
  }

  function clearOutput() {
    resultBytes.current?.fill(0);
    resultBytes.current = undefined;
    setOutput(undefined);
    setSaved(false);
  }
  async function open(next: PdfDocumentSource) {
    if (!alive.current || currentJob.current) {
      await next.close().catch(() => {});
      return;
    }
    void owned.current?.close().catch(() => {});
    owned.current = next;
    setSource(next);
    setSourceVersion((version) => version + 1);
    setInspection(undefined);
    setHistory(emptyHistory);
    setPage(0);
    setSelected([]);
    setAnnotations(false);
    setVerify(false);
    clearOutput();
    await run(next, async (getEngine, context) => {
      const inspected = await (await getEngine()).inspect(next, context);
      if (alive.current && !context.signal.aborted) setInspection(inspected);
    });
  }
  function choose() {
    const action = () => {
      if (!runtime.choose) {
        input.current?.click();
        return;
      }
      if (nativePicker.current) return;
      nativePicker.current = true;
      void runtime
        .choose(text.open)
        .then((next) => {
          if (next) return open(next);
        })
        .catch(() => {
          if (alive.current) setError('invalid-pdf');
        })
        .finally(() => {
          nativePicker.current = false;
        });
    };
    if (dirty) setConfirmation({ kind: 'replace', action });
    else action();
  }
  function update(next: DraftMark[]) {
    if (next.length > redactionPolicy.maxMarks) {
      setError('resource-limit');
      return;
    }
    setError(undefined);
    setHistory({
      before: [...history.before.slice(-39), marks],
      current: next,
      after: [],
    });
  }
  function undo() {
    const previous = history.before.at(-1);
    if (previous)
      setHistory({
        before: history.before.slice(0, -1),
        current: previous,
        after: [marks, ...history.after],
      });
  }
  function redo() {
    const next = history.after[0];
    if (next)
      setHistory({
        before: [...history.before, marks],
        current: next,
        after: history.after.slice(1),
      });
  }
  function apply() {
    if (!source || !inspection) return;
    void run(
      source,
      async (getEngine, context) => {
        const candidate = await (
          await getEngine()
        ).apply(
          source,
          {
            marks,
            sanitize: selected,
            color,
            verify: terms,
            allowIntersectingAnnotations: annotations,
          },
          context,
        );
        let accepted = false;
        try {
          await reopen(
            runtime,
            memorySource(candidate.bytes, source.name),
            inspection,
            marks,
            terms,
            context,
          );
          if (!context.signal.aborted && alive.current) {
            clearOutput();
            resultBytes.current = candidate.bytes;
            setOutput(candidate);
            accepted = true;
          }
        } finally {
          if (!accepted) candidate.bytes.fill(0);
        }
      },
      'residue',
    );
  }
  function save() {
    if (!result || !output || !source) return;
    const name = source.name.replace(/\.pdf$/iu, '').replace(
      // eslint-disable-next-line no-control-regex -- Windows excludes ASCII control characters in filenames.
      /[<>:"/\\|?*\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/gu,
      '-',
    );
    void run(
      result,
      async (_, context) => {
        await runtime.saveTarget.save(
          output.bytes,
          `${name}-redacted.pdf`,
          text.save,
          context,
        );
        if (alive.current && !context.signal.aborted) setSaved(true);
      },
      'save',
    );
  }

  return (
    <section aria-label={text.title} className="redaction-workspace">
      <div className="redaction-toolbar">
        <button
          type="button"
          data-control="redaction.open"
          disabled={!interactive || busy}
          onClick={choose}
        >
          {text.open}
        </button>
        <input
          type="file"
          data-control="redaction.file"
          accept=".pdf,application/pdf"
          ref={input}
          hidden
          onChange={(event) => {
            const chosen = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (chosen && runtime.fromFile) void open(runtime.fromFile(chosen));
          }}
        />
        {source && <span className="redaction-name">{source.name}</span>}
        {output ? (
          <button
            type="button"
            className="primary-action"
            data-control="redaction.save"
            disabled={busy}
            onClick={save}
          >
            {text.save}
          </button>
        ) : (
          inspection && (
            <button
              type="button"
              className="primary-action"
              data-control="redaction.apply"
              disabled={disabled || (!marks.length && !selected.length)}
              onClick={() => setConfirmation({ kind: 'apply', action: apply })}
            >
              {text.apply}
            </button>
          )
        )}
        {busy && (
          <>
            <span role="status">{text.stage}</span>
            <progress ref={progress} aria-label={text.stage} max={1} />
            <button
              type="button"
              data-control="redaction.cancel-job"
              onClick={() => currentJob.current?.abort()}
            >
              {text.cancel}
            </button>
          </>
        )}
      </div>
      {error && <p role="alert">{text.errors[error]}</p>}
      {inspection?.protection && (
        <p role="alert">{text.errors[inspection.protection]}</p>
      )}
      {geometry && inspection && source && (
        <div className="redaction-layout">
          <div className="redaction-document">
            <div className="redaction-toolbar">
              <button
                type="button"
                data-control="redaction.previous"
                disabled={busy || page === 0}
                onClick={() => setPage(page - 1)}
              >
                {text.previous}
              </button>
              <label>
                {text.page}{' '}
                <select
                  data-control="redaction.page"
                  value={page}
                  disabled={busy}
                  onChange={(event) =>
                    setPage(Number(event.currentTarget.value))
                  }
                >
                  {inspection.pages.map((_, index) => (
                    <option key={index} value={index}>
                      {index + 1}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                data-control="redaction.next"
                disabled={busy || page + 1 === inspection.pages.length}
                onClick={() => setPage(page + 1)}
              >
                {text.next}
              </button>
              <label>
                {text.zoom}{' '}
                <select
                  data-control="redaction.zoom"
                  value={zoom}
                  onChange={(event) =>
                    setZoom(Number(event.currentTarget.value))
                  }
                >
                  {[0.75, 1, 1.25, 1.5, 2].map((value) => (
                    <option key={value} value={value}>
                      {value * 100}%
                    </option>
                  ))}
                </select>
              </label>
              {!output &&
                (['area', 'text'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    data-control={`redaction.mode-${value}`}
                    disabled={disabled}
                    aria-pressed={mode === value}
                    onClick={() => setMode(value)}
                  >
                    {text[value]}
                  </button>
                ))}
              {!output && mode === 'area' && (
                <button
                  type="button"
                  data-control="redaction.mark-create"
                  disabled={disabled}
                  onClick={() => {
                    const [left, bottom, right, top] = visibleBox(geometry);
                    const dw = (right - left) / 4;
                    const dh = (top - bottom) / 4;
                    update([
                      ...marks,
                      {
                        page,
                        box: [left + dw, bottom + dh, right - dw, top - dh],
                      },
                    ]);
                  }}
                >
                  {text.createArea}
                </button>
              )}
            </div>
            {output ? (
              <p role="status">{saved ? text.saved : text.resultDetail}</p>
            ) : (
              <p>{text.pending}</p>
            )}
            <RedactionPreview
              key={`${sourceVersion}-${result ? 'output' : 'input'}`}
              source={result ?? source}
              runtime={runtime}
              geometry={geometry}
              page={page}
              marks={pageMarks}
              mode={output ? 'result' : mode}
              color={color}
              zoom={zoom}
              onMarks={(next) => update([...marks, ...next])}
              text={text}
              disabled={disabled}
            />
          </div>
          <aside className="redaction-sidebar">
            {output ? (
              <div className="security-panel">
                <h2>{text.result}</h2>
                <dl className="security-properties">
                  <div>
                    <dt>{text.pageCount}</dt>
                    <dd>{inspection.pages.length}</dd>
                  </div>
                  <div>
                    <dt>{text.markedPages}</dt>
                    <dd>{output.report.markedPages}</dd>
                  </div>
                  <div>
                    <dt>{text.checkedImages}</dt>
                    <dd>{output.report.checkedImages}</dd>
                  </div>
                  <div>
                    <dt>{text.checkedTerms}</dt>
                    <dd>{output.report.checkedTerms}</dd>
                  </div>
                  {output.report.sanitized.length > 0 && (
                    <div>
                      <dt>{text.inspect}</dt>
                      <dd>
                        {output.report.sanitized
                          .map((option) => text.options[option])
                          .join(' · ')}
                      </dd>
                    </div>
                  )}
                </dl>
                <p>{text.scope}</p>
                <div className="redaction-toolbar">
                  <button
                    type="button"
                    data-control="redaction.review"
                    disabled={busy || !marks.length}
                    onClick={() =>
                      setPage(
                        marks.find((mark) => mark.page > page)?.page ??
                          marks[0]!.page,
                      )
                    }
                  >
                    {text.nextReview}
                  </button>
                  <button
                    type="button"
                    data-control="redaction.original"
                    disabled={busy}
                    onClick={clearOutput}
                  >
                    {text.original}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <RedactionSearchPanel
                  key={sourceVersion}
                  text={text}
                  pageCount={inspection.pages.length}
                  disabled={disabled}
                  search={(query) =>
                    run(source, async (getEngine, context) =>
                      (await getEngine()).search(source, query, context),
                    )
                  }
                  add={(next) => {
                    update([...marks, ...next]);
                    if (next[0]) setPage(next[0].page);
                  }}
                />
                <RedactionMarkList
                  text={text}
                  inspection={inspection}
                  marks={marks}
                  disabled={disabled}
                  canUndo={history.before.length > 0}
                  canRedo={history.after.length > 0}
                  undo={undo}
                  redo={redo}
                  update={update}
                  moveToPage={setPage}
                />
                <PrivacyOptions
                  text={text}
                  inspection={inspection}
                  selected={selected}
                  change={setSelected}
                  disabled={disabled}
                />
                <div className="security-panel">
                  <label className="security-option">
                    {text.color}{' '}
                    <input
                      type="color"
                      data-control="redaction.color"
                      disabled={disabled}
                      value={color}
                      onChange={(event) => setColor(event.currentTarget.value)}
                    />
                  </label>
                  <label className="security-option">
                    <input
                      type="checkbox"
                      data-control="redaction.annotations"
                      disabled={disabled}
                      checked={annotations}
                      onChange={(event) =>
                        setAnnotations(event.currentTarget.checked)
                      }
                    />
                    {text.annotations}
                  </label>
                  <label className="security-option">
                    <input
                      type="checkbox"
                      data-control="redaction.verify-terms"
                      disabled={disabled}
                      checked={verify}
                      onChange={(event) =>
                        setVerify(event.currentTarget.checked)
                      }
                    />
                    {text.verify}
                  </label>
                </div>
              </>
            )}
          </aside>
        </div>
      )}
      {confirmation && (
        <Modal
          label={confirmation.kind === 'apply' ? text.confirm : text.leave}
          cancel={() => setConfirmation(undefined)}
        >
          <h2>{confirmation.kind === 'apply' ? text.confirm : text.leave}</h2>
          {confirmation.kind === 'apply' && (
            <>
              <p>{text.confirmDescription}</p>
              <p>{text.securityHint}</p>
            </>
          )}
          <div className="redaction-toolbar">
            <button
              type="button"
              data-control="redaction.cancel-confirm"
              autoFocus
              onClick={() => setConfirmation(undefined)}
            >
              {text.cancel}
            </button>
            <button
              type="button"
              data-control="redaction.confirm"
              onClick={() => {
                setConfirmation(undefined);
                if (confirmation.kind === 'leave') {
                  currentJob.current?.abort();
                  leaving.current = true;
                }
                confirmation.action();
              }}
            >
              {text.continue}
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
