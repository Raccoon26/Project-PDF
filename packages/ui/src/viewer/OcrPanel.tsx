import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { JobContext } from '@pdf/core';
import type { Messages } from '@pdf/i18n';
import {
  defaultOcrAdjustments,
  OcrError,
  ocrHorizontalLanguages,
  ocrNeedsNumberReview,
  ocrPolicy,
  type LogicalPage,
  type OcrRecognitionEngine,
  type OcrErrorCode,
  type OcrHorizontalLanguage,
  type OcrLanguage,
  type OcrAdjustments,
  type OcrPreparation,
  type OcrPreparedRaster,
  type OcrPreprocessMode,
  type PageBox,
} from '@pdf/pdf-core';
import type { PageManagementController, ViewerController } from '@pdf/viewer';
import { OcrOverlay } from './OcrOverlay';
import { OcrPreparationControls } from './OcrPreparation';
import { OcrLayoutReview } from './OcrLayoutReview';
import { OcrBatchPanel } from './OcrBatchPanel';
import type { ViewerRuntime } from './Viewer';
import {
  assembleLayout,
  completeLayout,
  classifyLayoutBlocks,
  inferBorderlessTable,
  layoutRecognitionSize,
  recognizeLayoutBlock,
  type LayoutBlock,
} from './ocr-layout';
import {
  parseOcrRange,
  placeOcrResult,
  rasterizeOcrImage,
  rasterizeOcrPage,
  type OcrPageResult,
  type OcrRaster,
} from './ocr-raster';

type Source = { page: LogicalPage } | { image: File };
type Input = Source & { region?: PageBox };
interface Inspection {
  readonly source: Source;
  readonly raster: OcrRaster;
  readonly region?: PageBox;
  readonly prepared?: OcrPreparedRaster;
}
type Outcome =
  | { input: Input; result: OcrPageResult; existingText?: boolean }
  | { input: Input; error: OcrErrorCode };
const inputId = (input: Input) => ('page' in input ? input.page.id : 'image');
const regionCount = (result: OcrPageResult) =>
  result.words.length +
  result.lines.length +
  result.sentences.reduce((sum, sentence) => sum + sentence.boxes.length, 0) +
  (result.layout ? layoutRecognitionSize(result.layout).regions : 0);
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
  manager,
  saveProgress,
  canSave,
  chooseImage,
  onOverlay,
  onClose,
  runtime,
  platform,
}: {
  text: Messages['viewer']['ocr'];
  controller: ViewerController;
  pages: readonly LogicalPage[];
  currentPage: number;
  createEngine: () => OcrRecognitionEngine;
  manager: PageManagementController;
  saveProgress: number;
  canSave: boolean;
  chooseImage?: (
    title: string,
    context: JobContext,
  ) => Promise<readonly File[]>;
  onOverlay: (result: OcrPageResult | undefined) => void;
  onClose: () => void;
  runtime: ViewerRuntime;
  platform: 'web' | 'desktop';
}) {
  const heading = useId();
  const firstControl = useRef<HTMLButtonElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const textPreview = useRef<HTMLTextAreaElement>(null);
  const documentPreview = useRef<HTMLTextAreaElement>(null);
  const owner = useRef<AbortController | null>(null);
  const activePages = useRef<ReadonlySet<LogicalPage> | undefined>(undefined);
  const alive = useRef(true);
  const [mode, setMode] = useState<'current' | 'range' | 'all'>('current');
  const [skipText, setSkipText] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [layoutDirty, setLayoutDirty] = useState(false);
  const [layoutVersion, setLayoutVersion] = useState(0);
  const [batchBusy, setBatchBusy] = useState(false);
  const [saveStatus, setSaveStatus] = useState<
    'saved' | 'saveFailed' | undefined
  >();
  const [saving, setSaving] = useState(false);
  const [horizontalLanguage, setHorizontalLanguage] =
    useState<OcrHorizontalLanguage>('eng');
  const [writing, setWriting] = useState<'horizontal' | 'vertical'>(
    'horizontal',
  );
  const language: OcrLanguage =
    writing === 'vertical' ? 'jpn_vert' : horizontalLanguage;
  const [first, setFirst] = useState(String(currentPage));
  const [last, setLast] = useState(String(currentPage));
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [selected, setSelected] = useState<string>();
  const [showRegions, setShowRegions] = useState(true);
  const [imagePreview, setImagePreview] = useState<Blob>();
  const [latestImage, setLatestImage] = useState<File>();
  const [inspection, setInspection] = useState<Inspection>();
  const [preprocessMode, setPreprocessMode] =
    useState<OcrPreprocessMode>('auto');
  const [adjustments, setAdjustments] = useState<OcrAdjustments>(
    defaultOcrAdjustments,
  );
  const [error, setError] = useState<OcrErrorCode | 'range'>();
  const [copy, setCopy] = useState<'copied' | 'copyManually'>();
  const [showDocumentText, setShowDocumentText] = useState(false);
  const [stage, setStage] = useState<
    | 'preparing'
    | 'optimizing'
    | 'initializing'
    | 'recognizing'
    | 'finished'
    | 'cancelled'
    | 'processingPreview'
  >();
  const [progress, setProgress] = useState({ index: 0, total: 0, fraction: 0 });
  const [picking, setPicking] = useState(false);
  const busy =
    batchBusy ||
    saving ||
    stage === 'preparing' ||
    stage === 'optimizing' ||
    stage === 'initializing' ||
    stage === 'recognizing' ||
    stage === 'processingPreview';
  const numbers = useMemo(
    () => new Map(pages.map((page, index) => [page, index + 1])),
    [pages],
  );
  const exists = (input: Input) => 'image' in input || numbers.has(input.page);
  const valid = outcomes.filter((item) => exists(item.input));
  const saveable = valid.flatMap((entry) => {
    if (
      !('result' in entry) ||
      !('page' in entry.input) ||
      entry.existingText === undefined ||
      (entry.result.layout && !completeLayout(entry.result.layout)) ||
      (entry.existingText && !entry.input.region) ||
      !entry.result.lines.length ||
      (!entry.result.layout &&
        entry.result.rawText.replace(/\s/gu, '') !==
          entry.result.lines
            .map((line) => line.text)
            .join('')
            .replace(/\s/gu, ''))
    )
      return [];
    return [
      {
        index: numbers.get(entry.input.page)! - 1,
        language: entry.result.language,
        lines: entry.result.lines,
        words: entry.result.words,
        ...(entry.input.region ? { region: true as const } : {}),
        ...(entry.result.layout ? { structured: true as const } : {}),
      },
    ];
  });
  const includedPages = new Set(saveable.map((layer) => layer.index + 1));
  const excludedPages = valid.flatMap((entry) => {
    if (!('page' in entry.input)) return [];
    const number = numbers.get(entry.input.page)!;
    return includedPages.has(number) ? [] : [number];
  });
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
  const preview =
    inspection &&
    ('image' in inspection.source || numbers.has(inspection.source.page))
      ? inspection
      : undefined;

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
      setLayoutDirty(false);
      setLayoutVersion((n) => n + 1);
      setInspection((old) =>
        old && 'page' in old.source && !validPage(old.source.page)
          ? undefined
          : old,
      );
    });
  }, [controller]);

  function clearResults() {
    setShowDocumentText(false);
    setLayoutDirty(false);
    setLayoutVersion((n) => n + 1);
    setSaveStatus(undefined);
    setOutcomes([]);
    setSelected(undefined);
    setImagePreview(undefined);
    setError(undefined);
    setCopy(undefined);
    setStage(undefined);
  }

  function invalidatePreview() {
    setInspection((old) =>
      old?.prepared
        ? {
            source: old.source,
            raster: old.raster,
            ...(old.region ? { region: old.region } : {}),
          }
        : old,
    );
  }

  function preparation(region?: PageBox): OcrPreparation {
    return {
      mode: preprocessMode,
      writing,
      adjustments,
      ...(region ? { region } : {}),
    };
  }

  function readSource(input: Input, context: JobContext, fineDetail = false) {
    return 'page' in input
      ? rasterizeOcrPage(controller, input.page, context, {
          fineDetail,
          sample: preprocessMode === 'auto' && !input.region,
        })
      : rasterizeOcrImage(input.image, context.signal);
  }

  async function inspect(kind: 'page' | 'image' | 'refresh') {
    if (owner.current) return;
    const page = pages[currentPage - 1];
    const previous = kind === 'refresh' ? preview : undefined;
    const source =
      previous?.source ??
      (kind === 'image' && latestImage
        ? { image: latestImage }
        : kind === 'page' && page
          ? { page }
          : undefined);
    if (!source) return;
    const abort = new AbortController();
    const { signal } = abort;
    owner.current = abort;
    activePages.current = new Set('page' in source ? [source.page] : []);
    setError(undefined);
    setStage('processingPreview');
    let engine: OcrRecognitionEngine | undefined;
    try {
      const raster =
        previous?.raster ??
        (await readSource(source, { signal, budget }, true));
      if (signal.aborted || !alive.current) return;
      const region = previous?.region;
      const next = { source, raster, ...(region ? { region } : {}) };
      setInspection(next);
      engine = createEngine();
      const prepared = await engine.preprocess(
        raster,
        preparation(region),
        signal,
      );
      if (!signal.aborted && alive.current)
        setInspection({ ...next, prepared });
    } catch (reason) {
      if (!signal.aborted && alive.current)
        setError(reason instanceof OcrError ? reason.code : 'preprocess');
    } finally {
      engine?.dispose();
      activePages.current = undefined;
      if (owner.current === abort) owner.current = null;
      if (alive.current) setStage(signal.aborted ? 'cancelled' : undefined);
    }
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
    setSaveStatus(undefined);
    setCopy(undefined);
    setStage('preparing');
    if (!retry) {
      setShowDocumentText(false);
      setLayoutDirty(false);
      setLayoutVersion((n) => n + 1);
      setOutcomes([]);
      setImagePreview(undefined);
      setSelected(undefined);
      if (inputs[0] && 'image' in inputs[0]) {
        const { image } = inputs[0];
        setLatestImage(image);
        setInspection((old) =>
          old && 'image' in old.source && old.source.image !== image
            ? undefined
            : old,
        );
      }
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
          let existingText: boolean | undefined;
          if ('page' in input) {
            const number = controller.editor
              .getSnapshot()
              .pages.indexOf(input.page);
            try {
              const extracted = await controller.readText(number, signal);
              existingText = extracted.items.some((item) => item.text.trim());
            } catch {
              /* Recognition remains useful even if the page cannot be checked for saving. */
            }
            if (signal.aborted) break;
            if (skipText && existingText && !input.region)
              throw new OcrError('existing-text');
          }
          const matching =
            input.region &&
            preview &&
            ('page' in input
              ? 'page' in preview.source && input.page === preview.source.page
              : 'image' in preview.source &&
                input.image === preview.source.image);
          const raster = matching
            ? preview.raster
            : await readSource(
                input,
                context,
                preprocessMode === 'custom' && adjustments.upscale,
              );
          if (signal.aborted) break;
          let lastUpdate = 0;
          const report: Parameters<OcrRecognitionEngine['recognize']>[3] = (
            phase,
            fraction,
          ) => {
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
              fraction: phase === 'initializing' && !advanced ? 0 : fraction,
            });
          };
          let result: OcrPageResult;
          const page = 'page' in input ? input.page : undefined;
          if (advanced) {
            if (!engine.analyzeLayout) throw new OcrError('engine');
            setStage('optimizing');
            const plan = input.region
              ? [
                  {
                    id: 'selection',
                    area: input.region,
                    kind: 'text' as const,
                    language,
                    review: true,
                  },
                ]
              : await engine.analyzeLayout(raster, language, signal);
            const blocks: LayoutBlock[] = [];
            for (const [blockIndex, block] of plan.entries()) {
              if (signal.aborted) break;
              blocks.push(
                await recognizeLayoutBlock(
                  engine,
                  raster,
                  page,
                  block,
                  preparation(),
                  signal,
                  (phase, fraction) =>
                    report(phase, (blockIndex + fraction) / plan.length),
                ),
              );
              const size = layoutRecognitionSize(blocks);
              if (
                size.regions > ocrPolicy.maxRegionsPerPage ||
                size.characters > ocrPolicy.maxTextPerPage
              )
                throw new OcrError('limit');
            }
            if (signal.aborted) break;
            result = assembleLayout(
              raster,
              page,
              language,
              classifyLayoutBlocks(
                inferBorderlessTable(blocks, raster),
                raster,
              ),
            );
          } else {
            if (preprocessMode !== 'original' || input.region)
              setStage('optimizing');
            const prepared =
              matching && preview.region === input.region && preview.prepared
                ? preview.prepared
                : await engine.preprocess(
                    raster,
                    preparation(input.region),
                    signal,
                  );
            const recognition = await engine.recognize(
              prepared.pixels,
              language,
              signal,
              report,
              input.region ? 'region' : undefined,
            );
            if (signal.aborted) break;
            result = placeOcrResult(
              recognition,
              raster,
              page,
              language,
              prepared,
            );
          }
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
          outcome = {
            input,
            result,
            ...(existingText === undefined ? {} : { existingText }),
          };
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
        : mode === 'all'
          ? parseOcrRange('1', String(pages.length), pages.length)
          : parseOcrRange(first, last, pages.length);
    if (!range) {
      setError('range');
      return;
    }
    void run(
      pages.slice(range.first - 1, range.last).map((page) => ({ page })),
    );
  }

  async function saveSearchable() {
    if (owner.current || layoutDirty || !canSave || !saveable.length) return;
    const abort = new AbortController();
    owner.current = abort;
    activePages.current = new Set(pages);
    setSaving(true);
    setSaveStatus(undefined);
    try {
      const saved = await manager.exportOcr(
        saveable,
        text.searchableSave,
        abort.signal,
      );
      if (alive.current) setSaveStatus(saved ? 'saved' : 'saveFailed');
    } finally {
      activePages.current = undefined;
      if (owner.current === abort) owner.current = null;
      if (alive.current) setSaving(false);
    }
  }

  async function recognizeReviewed(block: LayoutBlock) {
    if (owner.current || !selectedOutcome || !result) return;
    const input = selectedOutcome.input;
    if (!exists(input)) return;
    const abort = new AbortController();
    owner.current = abort;
    activePages.current = new Set('page' in input ? [input.page] : []);
    setStage('preparing');
    setError(undefined);
    setProgress({ index: 0, total: 1, fraction: 0 });
    let engine: OcrRecognitionEngine | undefined;
    try {
      const matching =
        preview &&
        ('page' in input
          ? 'page' in preview.source && preview.source.page === input.page
          : 'image' in preview.source && preview.source.image === input.image);
      const raster = matching
        ? preview.raster
        : await readSource(
            input,
            { budget, signal: abort.signal },
            preprocessMode === 'custom' && adjustments.upscale,
          );
      if (
        raster.width !== result.width ||
        raster.height !== result.height ||
        raster.rotation !== result.rotation
      )
        throw new OcrError('page');
      engine = createEngine();
      const reviewed = await recognizeLayoutBlock(
        engine,
        raster,
        'page' in input ? input.page : undefined,
        block,
        preparation(),
        abort.signal,
        (phase, fraction) => {
          if (!abort.signal.aborted) {
            setStage(phase);
            setProgress({ index: 0, total: 1, fraction });
          }
        },
      );
      return alive.current && !abort.signal.aborted ? reviewed : undefined;
    } catch (reason) {
      if (alive.current && !abort.signal.aborted)
        setError(reason instanceof OcrError ? reason.code : 'engine');
      return undefined;
    } finally {
      engine?.dispose();
      activePages.current = undefined;
      if (owner.current === abort) owner.current = null;
      if (alive.current)
        setStage(abort.signal.aborted ? 'cancelled' : 'finished');
    }
  }

  function applyLayout(blocks: readonly LayoutBlock[]) {
    if (
      !result ||
      !selectedOutcome ||
      !exists(selectedOutcome.input) ||
      !completeLayout(blocks)
    )
      return false;
    try {
      const reviewed = assembleLayout(
        result,
        result.page,
        result.language,
        blocks,
      );
      const others = valid.flatMap((entry) =>
        entry !== selectedOutcome && 'result' in entry ? [entry.result] : [],
      );
      if (
        others.reduce(
          (sum, item) => sum + regionCount(item),
          regionCount(reviewed),
        ) > ocrPolicy.maxBatchRegions ||
        others.reduce(
          (sum, item) => sum + characterCount(item),
          characterCount(reviewed),
        ) > ocrPolicy.maxBatchCharacters
      )
        throw new OcrError('limit');
      setOutcomes((previous) =>
        previous.map((item) =>
          item === selectedOutcome && 'result' in item
            ? { ...item, result: reviewed }
            : item,
        ),
      );
      setSaveStatus(undefined);
      setLayoutDirty(false);
      return true;
    } catch (reason) {
      setError(reason instanceof OcrError ? reason.code : 'limit');
      return false;
    }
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
  function allRecognizedText() {
    const ordered = valid
      .flatMap((item) => ('result' in item ? [item.result] : []))
      .sort(
        (a, b) =>
          (a.page ? (numbers.get(a.page) ?? 0) : 0) -
          (b.page ? (numbers.get(b.page) ?? 0) : 0),
      );
    return ordered
      .map((item) => item.text)
      .filter(Boolean)
      .join('\n\n');
  }
  async function copyAll() {
    setShowDocumentText(true);
    try {
      await navigator.clipboard.writeText(allRecognizedText());
      if (alive.current) setCopy('copied');
    } catch {
      if (alive.current) {
        setCopy('copyManually');
        requestAnimationFrame(() => {
          documentPreview.current?.focus();
          documentPreview.current?.select();
        });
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
          if (batchBusy) return;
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
              invalidatePreview();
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
                  invalidatePreview();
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
                    event.currentTarget.value === 'range'
                      ? 'range'
                      : event.currentTarget.value === 'all'
                        ? 'all'
                        : 'current',
                  )
                }
              >
                <option value="current">{text.current}</option>
                <option value="range">{text.range}</option>
                <option
                  value="all"
                  disabled={pages.length > ocrPolicy.maxPages}
                >
                  {text.all}
                </option>
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                data-control="ocr.skip-text"
                checked={skipText}
                disabled={busy || picking}
                onChange={(event) => setSkipText(event.currentTarget.checked)}
              />
              {text.skipText}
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
        {busy && !batchBusy && (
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
      <OcrPreparationControls
        text={text.preparation}
        disabled={busy || picking}
        mode={preprocessMode}
        settings={adjustments}
        source={preview?.raster}
        sourceLabel={
          preview &&
          ('page' in preview.source
            ? text.page.replace(
                '{page}',
                String(numbers.get(preview.source.page)),
              )
            : text.image)
        }
        processed={preview?.prepared}
        region={preview?.region}
        hasPage={pages.length > 0}
        hasImage={!!latestImage}
        onMode={(value) => {
          setPreprocessMode(value);
          invalidatePreview();
          clearResults();
        }}
        onSettings={(value) => {
          setAdjustments(value);
          invalidatePreview();
          clearResults();
        }}
        onPreview={(kind) => void inspect(kind)}
        onArea={(region) => {
          setInspection((old) =>
            old
              ? {
                  source: old.source,
                  raster: old.raster,
                  ...(region ? { region } : {}),
                }
              : undefined,
          );
          clearResults();
        }}
        onRunArea={() => {
          if (preview?.region)
            void run([{ ...preview.source, region: preview.region }]);
        }}
        onClosePreview={() => setInspection(undefined)}
      />
      <details className="ocr-advanced">
        <summary data-control="ocr.layout.advanced">
          {text.layout.advanced}
        </summary>
        <label className="ocr-controls">
          <input
            type="checkbox"
            data-control="ocr.layout.enable"
            checked={advanced}
            disabled={busy || picking}
            onChange={(event) => {
              setAdvanced(event.currentTarget.checked);
              clearResults();
            }}
          />
          {text.layout.analyze}
        </label>
        <p>{text.layout.notice}</p>
      </details>
      {(runtime.composition?.chooseMany || runtime.fromFile) && (
        <OcrBatchPanel
          runtime={runtime}
          platform={platform}
          settings={{ language, mode: preprocessMode, adjustments }}
          text={text}
          disabled={(busy && !batchBusy) || picking || layoutDirty}
          onBusy={setBatchBusy}
        />
      )}
      {stage && !saving && !batchBusy && (
        <p role="status" data-ocr-stage={stage}>
          {text[stage]}{' '}
          {busy &&
            stage !== 'processingPreview' &&
            `(${progress.index + 1}/${Math.max(1, progress.total)})`}
        </p>
      )}
      {busy && !batchBusy && !saving && stage !== 'processingPreview' && (
        <progress
          aria-label={text.progress}
          value={progress.index + progress.fraction}
          max={Math.max(1, progress.total)}
        />
      )}
      {error && <p role="alert">{text.errors[error]}</p>}
      {valid.some((entry) => 'page' in entry.input) && !saving && !busy && (
        <div className="ocr-controls">
          <p>
            {text.searchableSummary
              .replace('{complete}', String(saveable.length))
              .replace(
                '{skipped}',
                String(
                  valid.filter((entry) => 'page' in entry.input).length -
                    saveable.length,
                ),
              )}
          </p>
          {saveable.length > 0 && (
            <p>
              {text.searchablePages.replace(
                '{pages}',
                saveable.map((layer) => layer.index + 1).join(', '),
              )}
            </p>
          )}
          {excludedPages.length > 0 && (
            <p>
              {text.searchableExcluded.replace(
                '{pages}',
                excludedPages.join(', '),
              )}
            </p>
          )}
          <p>{text.searchableNotice}</p>
          {!canSave && <p>{text.searchableRestriction}</p>}
          <button
            type="button"
            className="primary-action"
            data-control="ocr.save-searchable"
            disabled={!canSave || !saveable.length || picking || layoutDirty}
            onClick={() => void saveSearchable()}
          >
            {text.searchableSave}
          </button>
          {saveStatus && <p role="status">{text[saveStatus]}</p>}
        </div>
      )}
      {saving && (
        <>
          <p role="status">{text.savingSearchable}</p>
          <progress
            data-control="ocr.save-progress"
            aria-label={text.savingSearchable}
            value={saveProgress}
            max={1}
          />
        </>
      )}
      {selectedOutcome && (
        <div className="ocr-results">
          <div className="ocr-controls">
            <label>
              {text.results}
              <select
                data-control="ocr.result"
                value={inputId(selectedOutcome.input)}
                disabled={layoutDirty || busy}
                onChange={(event) => {
                  setSelected(event.currentTarget.value);
                  setCopy(undefined);
                }}
              >
                {valid.map(({ input, ...entry }) => (
                  <option
                    key={inputId(input)}
                    value={inputId(input)}
                    data-ocr-adjusted={
                      'result' in entry &&
                      (input.region !== undefined ||
                        Object.values(
                          entry.result.preparation?.adjustments ?? {},
                        ).some(Boolean))
                        ? 'true'
                        : undefined
                    }
                  >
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
                {advanced && (
                  <button
                    type="button"
                    data-control="ocr.layout.copy-all"
                    disabled={
                      busy ||
                      layoutDirty ||
                      !valid.some(
                        (item) => 'result' in item && item.result.text,
                      )
                    }
                    onClick={() => void copyAll()}
                  >
                    {text.layout.batchCopyAll}
                  </button>
                )}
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
                  {result.words.some(ocrNeedsNumberReview) && (
                    <p>{text.reviewNumbers}</p>
                  )}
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
              {result.layout && (
                <OcrLayoutReview
                  key={`${result.pageId}:${layoutVersion}`}
                  text={text}
                  blocks={result.layout}
                  busy={busy || picking}
                  onApply={applyLayout}
                  onDirty={setLayoutDirty}
                  recognize={recognizeReviewed}
                />
              )}
              {advanced && showDocumentText && (
                <label>
                  {text.layout.documentText}
                  <textarea
                    ref={documentPreview}
                    data-control="ocr.layout.document-text"
                    readOnly
                    rows={5}
                    dir="auto"
                    value={allRecognizedText()}
                  />
                </label>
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
