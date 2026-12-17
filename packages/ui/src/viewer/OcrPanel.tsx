import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { JobContext } from '@pdf/core';
import type { Messages } from '@pdf/i18n';
import {
  OcrError,
  ocrHorizontalLanguages,
  ocrPolicy,
  type LogicalPage,
  type OcrRecognitionEngine,
  type OcrErrorCode,
  type OcrHorizontalLanguage,
} from '@pdf/pdf-core';
import type { ViewerController } from '@pdf/viewer';
import { OcrOverlay } from './OcrOverlay';
import {
  parseOcrRange,
  placeOcrResult,
  rasterizeOcrImage,
  rasterizeOcrPage,
  type OcrPageResult,
} from './ocr-raster';

type Input = { page: LogicalPage } | { image: File };
type Outcome =
  | { input: Input; result: OcrPageResult }
  | { input: Input; error: OcrErrorCode };
const inputId = (input: Input) => ('page' in input ? input.page.id : 'image');
const regionCount = (result: OcrPageResult) =>
  result.words.length +
  result.lines.length +
  result.sentences.reduce((sum, sentence) => sum + sentence.boxes.length, 0);
const characterCount = ({ rawText, text }: OcrPageResult) =>
  Math.max(rawText.length, text.length);
const budget = {
  maxConcurrency: 1,
  maxQueuedJobs: 1,
  maxMemoryBytes: 128 * 1024 * 1024,
};

function OcrImagePreview({
  pixels,
  result,
  showRegions,
  label,
}: {
  pixels: Blob;
  result: OcrPageResult;
  showRegions: boolean;
  label: string;
}) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const element = image.current!;
    const url = URL.createObjectURL(pixels);
    element.src = url;
    return () => {
      element.removeAttribute('src');
      URL.revokeObjectURL(url);
    };
  }, [pixels]);
  return (
    <div className="ocr-image-preview">
      <img
        ref={image}
        alt={label}
        width={result.width}
        height={result.height}
      />
      {showRegions && <OcrOverlay result={result} image />}
    </div>
  );
}

export function OcrPanel({
  text,
  controller,
  pages,
  currentPage,
  createEngine,
  chooseImage,
  onOverlay,
  onClose,
}: {
  text: Messages['viewer']['ocr'];
  controller: ViewerController;
  pages: readonly LogicalPage[];
  currentPage: number;
  createEngine: () => OcrRecognitionEngine;
  chooseImage?: (
    title: string,
    context: JobContext,
  ) => Promise<readonly File[]>;
  onOverlay: (result: OcrPageResult | undefined) => void;
  onClose: () => void;
}) {
  const heading = useId();
  const firstControl = useRef<HTMLButtonElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const textPreview = useRef<HTMLTextAreaElement>(null);
  const owner = useRef<AbortController | null>(null);
  const activePages = useRef<ReadonlySet<LogicalPage> | undefined>(undefined);
  const alive = useRef(true);
  const [mode, setMode] = useState<'current' | 'range'>('current');
  const [horizontalLanguage, setHorizontalLanguage] =
    useState<OcrHorizontalLanguage>('eng');
  const [writing, setWriting] = useState<'horizontal' | 'vertical'>(
    'horizontal',
  );
  const language = writing === 'vertical' ? 'jpn_vert' : horizontalLanguage;
  const [first, setFirst] = useState(String(currentPage));
  const [last, setLast] = useState(String(currentPage));
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [selected, setSelected] = useState<string>();
  const [showRegions, setShowRegions] = useState(true);
  const [imagePreview, setImagePreview] = useState<Blob>();
  const [error, setError] = useState<OcrErrorCode | 'range'>();
  const [copy, setCopy] = useState<'copied' | 'copyManually'>();
  const [stage, setStage] = useState<
    'preparing' | 'initializing' | 'recognizing' | 'finished' | 'cancelled'
  >();
  const [progress, setProgress] = useState({ index: 0, total: 0, fraction: 0 });
  const [picking, setPicking] = useState(false);
  const busy =
    stage === 'preparing' ||
    stage === 'initializing' ||
    stage === 'recognizing';
  const numbers = useMemo(
    () => new Map(pages.map((page, index) => [page, index + 1])),
    [pages],
  );
  const exists = (input: Input) => 'image' in input || numbers.has(input.page);
  const valid = outcomes.filter((item) => exists(item.input));
  const selectedOutcome =
    valid.find((item) => inputId(item.input) === selected) ?? valid[0];
  const result =
    selectedOutcome && 'result' in selectedOutcome
      ? selectedOutcome.result
      : undefined;
  const overlay =
    showRegions && result?.page && numbers.has(result.page)
      ? result
      : undefined;
  const retryable = valid
    .filter((item) => 'error' in item)
    .map((item) => item.input);

  useEffect(() => {
    alive.current = true;
    firstControl.current?.focus();
    return () => {
      alive.current = false;
      owner.current?.abort();
    };
  }, []);
  useEffect(() => {
    onOverlay(overlay);
    return () => onOverlay(undefined);
  }, [onOverlay, overlay]);
  useEffect(() => {
    const editor = controller.editor;
    let previous = editor.getSnapshot();
    return editor.subscribe(() => {
      const current = editor.getSnapshot();
      const sharedContentChanged =
        current.forms !== previous.forms ||
        current.decorations !== previous.decorations;
      const pagesChanged = current.pages !== previous.pages;
      previous = current;
      if (!pagesChanged && !sharedContentChanged) return;
      const remaining = new Set(current.pages);
      const validPage = (page: LogicalPage) =>
        !sharedContentChanged && remaining.has(page);
      if (
        activePages.current &&
        [...activePages.current].some((page) => !validPage(page))
      )
        owner.current?.abort();
      setOutcomes((old) => {
        const next = old.filter(
          ({ input }) => 'image' in input || validPage(input.page),
        );
        return next.length === old.length ? old : next;
      });
    });
  }, [controller]);

  function clearResults() {
    setOutcomes([]);
    setSelected(undefined);
    setImagePreview(undefined);
    setError(undefined);
    setCopy(undefined);
    setStage(undefined);
  }

  async function run(inputs: readonly Input[], retry = false) {
    if (owner.current || !inputs.length) return;
    const abort = new AbortController();
    owner.current = abort;
    activePages.current = new Set(
      inputs.flatMap((input) => ('page' in input ? [input.page] : [])),
    );
    const signal = abort.signal;
    const context: JobContext = { signal, budget };
    setError(undefined);
    setCopy(undefined);
    setStage('preparing');
    if (!retry) {
      setOutcomes([]);
      setImagePreview(undefined);
      setSelected(undefined);
    }
    let engine: OcrRecognitionEngine | undefined;
    let index = 0;
    let retainedRegions = 0;
    let retainedCharacters = 0;
    if (retry) {
      for (const item of valid) {
        if (!('result' in item)) continue;
        retainedRegions += regionCount(item.result);
        retainedCharacters += characterCount(item.result);
      }
    }
    try {
      engine = createEngine();
      for (; index < inputs.length && !signal.aborted; index++) {
        const input = inputs[index]!;
        setStage('preparing');
        setProgress({ index, total: inputs.length, fraction: 0 });
        let outcome: Outcome;
        try {
          const raster =
            'page' in input
              ? await rasterizeOcrPage(controller, input.page, context)
              : await rasterizeOcrImage(input.image, signal);
          if (signal.aborted) break;
          let lastUpdate = 0;
          const recognition = await engine.recognize(
            raster.pixels,
            language,
            signal,
            (phase, fraction) => {
              const now = performance.now();
              if (
                signal.aborted ||
                (fraction !== 0 && fraction !== 1 && now - lastUpdate < 80)
              )
                return;
              lastUpdate = now;
              setStage(phase);
              setProgress({
                index,
                total: inputs.length,
                fraction: phase === 'initializing' ? 0 : fraction,
              });
            },
          );
          if (signal.aborted) break;
          const result = placeOcrResult(
            recognition,
            raster,
            'page' in input ? input.page : undefined,
            language,
          );
          const regions = regionCount(result);
          if (
            retainedRegions + regions > ocrPolicy.maxBatchRegions ||
            retainedCharacters + characterCount(result) >
              ocrPolicy.maxBatchCharacters
          )
            throw new OcrError('limit');
          retainedRegions += regions;
          retainedCharacters += characterCount(result);
          if ('image' in input) setImagePreview(raster.pixels);
          outcome = { input, result };
        } catch (reason) {
          if (signal.aborted) break;
          const fallback = 'image' in input ? 'image' : 'page';
          outcome = {
            input,
            error: reason instanceof OcrError ? reason.code : fallback,
          };
        }
        setOutcomes((previous) => {
          const id = inputId(input);
          const old = previous.findIndex((item) => inputId(item.input) === id);
          return old === -1
            ? [...previous, outcome]
            : previous.map((item, offset) => (offset === old ? outcome : item));
        });
      }
      if (alive.current) {
        if (signal.aborted) {
          setOutcomes((previous) => {
            const pages = new Set(controller.editor.getSnapshot().pages);
            const remaining = inputs
              .slice(index)
              .filter((input) => 'image' in input || pages.has(input.page));
            const ids = new Set(remaining.map(inputId));
            return [
              ...previous.filter((item) => !ids.has(inputId(item.input))),
              ...remaining.map((input) => ({
                input,
                error: 'cancelled' as const,
              })),
            ];
          });
        }
        setStage(signal.aborted ? 'cancelled' : 'finished');
      }
    } catch {
      if (alive.current) {
        setError('engine');
        setStage('finished');
      }
    } finally {
      engine?.dispose();
      activePages.current = undefined;
      if (owner.current === abort) owner.current = null;
    }
  }

  async function openImage() {
    if (owner.current) return;
    if (!chooseImage) {
      fileInput.current?.click();
      return;
    }
    const abort = new AbortController();
    owner.current = abort;
    setPicking(true);
    let image: File | undefined;
    try {
      [image] = await chooseImage(text.openImage, {
        budget,
        signal: abort.signal,
      });
    } catch {
      if (alive.current && !abort.signal.aborted) setError('image');
    } finally {
      owner.current = null;
      if (alive.current) setPicking(false);
    }
    if (alive.current && image && !abort.signal.aborted) void run([{ image }]);
  }

  function runPages() {
    const range =
      mode === 'current'
        ? { first: currentPage, last: currentPage }
        : parseOcrRange(first, last, pages.length);
    if (!range) {
      setError('range');
      return;
    }
    void run(
      pages.slice(range.first - 1, range.last).map((page) => ({ page })),
    );
  }

  async function copyText() {
    if (!result?.text) return;
    try {
      await navigator.clipboard.writeText(result.text);
      if (alive.current) setCopy('copied');
    } catch {
      if (alive.current) {
        textPreview.current?.focus();
        textPreview.current?.select();
        setCopy('copyManually');
      }
    }
  }

  return (
    <section
      className="ocr-panel"
      aria-labelledby={heading}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
          event.preventDefault();
          if (busy) owner.current?.abort();
          else onClose();
        }
      }}
    >
      <div className="ocr-controls">
        <h3 id={heading}>{text.title}</h3>
        <button
          type="button"
          ref={firstControl}
          data-control="ocr.close"
          onClick={onClose}
        >
          {text.close}
        </button>
      </div>
      <div className="ocr-controls">
        <label className="ocr-setting">
          {text.writingDirection}
          <select
            data-control="ocr.writing-direction"
            value={writing}
            disabled={busy || picking}
            onChange={(event) => {
              setWriting(
                event.currentTarget.value === 'vertical'
                  ? 'vertical'
                  : 'horizontal',
              );
              clearResults();
            }}
          >
            <option value="horizontal">{text.horizontal}</option>
            <option value="vertical">{text.verticalJapanese}</option>
          </select>
        </label>
        {writing === 'horizontal' && (
          <label className="ocr-setting">
            {text.language}
            <select
              data-control="ocr.language"
              value={horizontalLanguage}
              onChange={(event) => {
                const selectedLanguage = ocrHorizontalLanguages.find(
                  (model) => model === event.currentTarget.value,
                );
                if (
                  selectedLanguage &&
                  selectedLanguage !== horizontalLanguage
                ) {
                  setHorizontalLanguage(selectedLanguage);
                  clearResults();
                }
              }}
              disabled={busy || picking}
            >
              <option value="eng">{text.english}</option>
              <option value="jpn">{text.japanese}</option>
              <option value="kor">{text.korean}</option>
              <optgroup label={text.mixedLanguages}>
                <option value="jpn+eng">{text.japaneseEnglish}</option>
                <option value="kor+eng">{text.koreanEnglish}</option>
                <option value="jpn+kor+eng">
                  {text.japaneseKoreanEnglish}
                </option>
              </optgroup>
            </select>
          </label>
        )}
        {pages.length > 0 && (
          <>
            <label>
              {text.pages}
              <select
                data-control="ocr.scope"
                value={mode}
                disabled={busy || picking}
                onChange={(event) =>
                  setMode(
                    event.currentTarget.value === 'range' ? 'range' : 'current',
                  )
                }
              >
                <option value="current">{text.current}</option>
                <option value="range">{text.range}</option>
              </select>
            </label>
            {mode === 'range' && (
              <>
                <label>
                  {text.from}
                  <input
                    data-control="ocr.range-start"
                    inputMode="numeric"
                    value={first}
                    disabled={busy || picking}
                    onChange={(event) => {
                      setFirst(event.currentTarget.value);
                      setError(undefined);
                    }}
                  />
                </label>
                <label>
                  {text.to}
                  <input
                    data-control="ocr.range-end"
                    inputMode="numeric"
                    value={last}
                    disabled={busy || picking}
                    onChange={(event) => {
                      setLast(event.currentTarget.value);
                      setError(undefined);
                    }}
                  />
                </label>
              </>
            )}
            <button
              type="button"
              className="primary-action"
              data-control="ocr.start"
              disabled={busy || picking}
              onClick={runPages}
            >
              {text.start}
            </button>
          </>
        )}
        <button
          type="button"
          data-control="ocr.image"
          aria-busy={picking}
          disabled={busy || picking}
          onClick={() => void openImage()}
        >
          {text.openImage}
        </button>
        {!chooseImage && (
          <input
            ref={fileInput}
            type="file"
            hidden
            accept="image/png,image/jpeg,image/webp"
            onChange={(event) => {
              const image = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (image) void run([{ image }]);
            }}
          />
        )}
        {busy && (
          <button
            type="button"
            data-control="ocr.cancel"
            onClick={() => owner.current?.abort()}
          >
            {text.cancel}
          </button>
        )}
        {!busy && retryable.length > 0 && (
          <button
            type="button"
            data-control="ocr.retry"
            disabled={picking}
            onClick={() => void run(retryable, true)}
          >
            {text.retry}
          </button>
        )}
      </div>
      {stage && (
        <p role="status" data-ocr-stage={stage}>
          {text[stage]}{' '}
          {busy && `(${progress.index + 1}/${Math.max(1, progress.total)})`}
        </p>
      )}
      {busy && (
        <progress
          aria-label={text.progress}
          value={progress.index + progress.fraction}
          max={Math.max(1, progress.total)}
        />
      )}
      {error && <p role="alert">{text.errors[error]}</p>}
      {selectedOutcome && (
        <div className="ocr-results">
          <div className="ocr-controls">
            <label>
              {text.results}
              <select
                data-control="ocr.result"
                value={inputId(selectedOutcome.input)}
                onChange={(event) => {
                  setSelected(event.currentTarget.value);
                  setCopy(undefined);
                }}
              >
                {valid.map(({ input, ...entry }) => (
                  <option key={inputId(input)} value={inputId(input)}>
                    {'page' in input
                      ? text.page.replace(
                          '{page}',
                          String(numbers.get(input.page)),
                        )
                      : text.image}
                    {'error' in entry ? ` · ${text.errors[entry.error]}` : ''}
                  </option>
                ))}
              </select>
            </label>
            {result && (
              <>
                {result.page && (
                  <button
                    type="button"
                    data-control="ocr.go-to-page"
                    onClick={() => {
                      const number = result.page && numbers.get(result.page);
                      if (number) controller.navigate(number);
                    }}
                  >
                    {text.goToPage}
                  </button>
                )}
                <label>
                  <input
                    type="checkbox"
                    data-control="ocr.regions"
                    checked={showRegions}
                    onChange={(event) =>
                      setShowRegions(event.currentTarget.checked)
                    }
                  />
                  {text.regions}
                </label>
                <button
                  type="button"
                  data-control="ocr.copy"
                  disabled={!result.text}
                  onClick={() => void copyText()}
                >
                  {text.copy}
                </button>
              </>
            )}
          </div>
          {'error' in selectedOutcome && (
            <p role="alert">{text.errors[selectedOutcome.error]}</p>
          )}
          {result && (
            <>
              {copy && <p role="status">{text[copy]}</p>}
              {result.text ? (
                <>
                  <p>
                    {text.confidence.replace(
                      '{score}',
                      String(Math.round(result.confidence)),
                    )}
                    {result.confidence < ocrPolicy.lowConfidence &&
                      ` · ${text.lowConfidence}`}
                  </p>
                  <label>
                    {text.preview}
                    <textarea
                      ref={textPreview}
                      readOnly
                      rows={3}
                      dir="auto"
                      data-control="ocr.preview"
                      value={result.text}
                    />
                  </label>
                </>
              ) : (
                <p>{text.noText}</p>
              )}
              {!result.page && imagePreview && (
                <OcrImagePreview
                  pixels={imagePreview}
                  result={result}
                  showRegions={showRegions}
                  label={text.image}
                />
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
