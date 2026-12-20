import type { JobContext } from '@pdf/core';
import {
  OcrError,
  ocrPolicy,
  type OcrAdjustments,
  type OcrLanguage,
  type OcrPreprocessMode,
  type OcrTextLayerPage,
  type OcrRecognitionEngine,
  type PdfDocumentSource,
} from '@pdf/pdf-core';
import { PageManagementController, ViewerController } from '@pdf/viewer';
import type { ViewerRuntime } from './Viewer';
import { parseOcrRange, placeOcrResult, rasterizeOcrPage } from './ocr-raster';

export type OcrBatchStatus =
  | 'queued'
  | 'running'
  | 'saved'
  | 'partial'
  | 'skipped'
  | 'failed'
  | 'cancelled';
export interface OcrBatchResult {
  readonly status: OcrBatchStatus;
  readonly recognized: number;
  readonly skipped: number;
  readonly failed: number;
}
export interface OcrBatchSettings {
  readonly language: OcrLanguage;
  readonly mode: OcrPreprocessMode;
  readonly adjustments: OcrAdjustments;
  readonly range?: { first: string; last: string };
  readonly skipText: boolean;
}
const budget = {
  maxConcurrency: 1,
  maxQueuedJobs: 1,
  maxMemoryBytes: 128 * 1024 * 1024,
};

/** The queue keeps read grants for retry. Each temporary viewer owns only a
 * borrowed range reader; the queue closes the underlying grants on clear. */
export async function processOcrBatchFile(
  runtime: ViewerRuntime,
  source: PdfDocumentSource,
  platform: 'web' | 'desktop',
  settings: OcrBatchSettings,
  title: string,
  signal: AbortSignal,
  progress: (fraction: number) => void,
): Promise<OcrBatchResult> {
  const viewer = new ViewerController(runtime.createEngine, { platform });
  const manager = new PageManagementController(
    viewer,
    runtime.createMutationEngine,
    runtime.saveTarget,
  );
  const stopManager = manager.start();
  const context: JobContext = { signal, budget };
  let recognized = 0,
    skipped = 0,
    failed = 0;
  const finish = (status: OcrBatchStatus): OcrBatchResult => ({
    status,
    recognized,
    skipped,
    failed,
  });
  const close = () => {
    void viewer.close();
  };
  signal.addEventListener('abort', close, { once: true });
  let engine: OcrRecognitionEngine | undefined;
  try {
    engine = runtime.createOcrEngine?.();
    if (!engine || signal.aborted) return finish('cancelled');
    await viewer.open({
      name: source.name,
      sizeBytes: source.sizeBytes,
      readRange: (...args) => source.readRange(...args),
      close: async () => {},
    });
    if (signal.aborted) return finish('cancelled');
    if (viewer.getSnapshot().phase !== 'ready') return finish('failed');
    if (manager.getSnapshot().phase === 'checking') {
      await new Promise<void>((resolve) => {
        const done = () => {
          signal.removeEventListener('abort', done);
          unsubscribe();
          resolve();
        };
        const unsubscribe = manager.subscribe(() => {
          if (manager.getSnapshot().phase !== 'checking') done();
        });
        signal.addEventListener('abort', done, { once: true });
        if (signal.aborted || manager.getSnapshot().phase !== 'checking')
          done();
      });
    }
    if (signal.aborted) return finish('cancelled');
    if (!manager.canExportOcr()) return finish('failed');
    const pages = viewer.editor.getSnapshot().pages;
    const range = settings.range
      ? parseOcrRange(settings.range.first, settings.range.last, pages.length)
      : parseOcrRange('1', String(pages.length), pages.length);
    if (!range) return finish('failed');
    const layers: OcrTextLayerPage[] = [];
    let regions = 0,
      characters = 0;
    const count = range.last - range.first + 1;
    for (let index = range.first - 1; index < range.last; index++) {
      if (signal.aborted) return finish('cancelled');
      const before = index - range.first + 1;
      progress((0.9 * before) / count);
      try {
        const existing = (await viewer.readText(index, signal)).items.some(
          (item) => item.text.trim(),
        );
        if (existing && settings.skipText) {
          skipped++;
          continue;
        }
        const page = pages[index]!;
        const raster = await rasterizeOcrPage(viewer, page, context, {
          sample: settings.mode === 'auto',
          fineDetail:
            settings.mode === 'custom' && settings.adjustments.upscale,
        });
        const prepared = await engine.preprocess(
          raster,
          {
            mode: settings.mode,
            adjustments: settings.adjustments,
            writing:
              settings.language === 'jpn_vert' ? 'vertical' : 'horizontal',
          },
          signal,
        );
        const raw = await engine.recognize(
          prepared.pixels,
          settings.language,
          signal,
          (stage, fraction) =>
            progress(
              (0.9 * (before + (stage === 'recognizing' ? fraction : 0))) /
                count,
            ),
        );
        const result = placeOcrResult(
          raw,
          raster,
          page,
          settings.language,
          prepared,
        );
        // The page guard applies even when a user chooses to recognize a page with existing text.
        if (existing || !result.lines.length) {
          skipped++;
          continue;
        }
        if (
          result.rawText.replace(/\s/gu, '') !==
          result.lines
            .map((line) => line.text)
            .join('')
            .replace(/\s/gu, '')
        )
          throw new OcrError('page');
        regions += result.lines.length + result.words.length;
        characters += result.rawText.length;
        if (
          regions > ocrPolicy.maxBatchRegions ||
          characters > ocrPolicy.maxBatchCharacters
        )
          throw new OcrError('limit');
        layers.push({
          index,
          language: settings.language,
          lines: result.lines,
          words: result.words,
        });
        recognized++;
      } catch (error) {
        if (signal.aborted) return finish('cancelled');
        failed++;
        if (error instanceof OcrError && error.code === 'limit') {
          failed += range.last - index - 1;
          break;
        }
      }
    }
    if (!layers.length) return finish(failed ? 'failed' : 'skipped');
    // One validated output is published at a time through the existing native
    // or browser Save As sink. No output bytes are retained by the queue.
    const unsubscribe = manager.subscribe(() =>
      progress(0.9 + 0.1 * manager.getSnapshot().progress),
    );
    try {
      if (!(await manager.exportOcr(layers, title, signal)))
        return finish(
          signal.aborted || manager.getSnapshot().error === 'cancelled'
            ? 'cancelled'
            : 'failed',
        );
    } finally {
      unsubscribe();
    }
    progress(1);
    return finish(skipped || failed ? 'partial' : 'saved');
  } catch {
    return finish(signal.aborted ? 'cancelled' : 'failed');
  } finally {
    engine?.dispose();
    stopManager();
    signal.removeEventListener('abort', close);
    await viewer.close();
  }
}
