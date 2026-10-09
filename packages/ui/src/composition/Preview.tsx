import { useEffect, useRef, useState } from 'react';
import {
  validateMetrics,
  viewerPolicy,
  type CompositionController,
} from '@pdf/viewer';
import type {
  CompositionPage,
  PdfLoadTask,
  PdfRenderTask,
  PdfViewerDocument,
} from '@pdf/pdf-core';
import type { ViewerRuntime } from '../viewer/Viewer';
import type { Messages } from '@pdf/i18n';
/** One source load and one canvas; changing source destroys the previous preview Worker. */
export function CompositionPreview({
  controller,
  page,
  runtime,
  text,
}: {
  controller: CompositionController;
  page: CompositionPage | undefined;
  runtime: ViewerRuntime;
  text: Messages;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [document, setDocument] = useState<{
    id: string;
    value: PdfViewerDocument;
  } | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const sourceId = page?.sourceId;
  useEffect(() => {
    const abort = new AbortController();
    let task: PdfLoadTask | undefined;
    const source = sourceId && controller.previewSource(sourceId);
    if (!source) return;
    void runtime
      .createEngine()
      .then(async (engine) => {
        if (abort.signal.aborted) return;
        task = engine.createLoad(
          source,
          {
            signal: abort.signal,
            budget: {
              maxMemoryBytes: 64 * 1024 * 1024,
              maxConcurrency: 1,
              maxQueuedJobs: 1,
            },
          },
          {},
        );
        const value = await task.promise;
        if (!abort.signal.aborted) setDocument({ id: sourceId, value });
      })
      .catch(() => {
        if (!abort.signal.aborted) setStatus('error');
      });
    return () => {
      abort.abort();
      void task?.destroy();
    };
  }, [controller, runtime, sourceId]);
  useEffect(() => {
    if (!page || !document || document.id !== page.sourceId || !canvas.current)
      return;
    const target = canvas.current,
      abort = new AbortController();
    let task: PdfRenderTask | undefined;
    const context = {
      signal: abort.signal,
      budget: {
        maxMemoryBytes: 64 * 1024 * 1024,
        maxConcurrency: 1,
        maxQueuedJobs: 1,
      },
    };
    void (async () => {
      setStatus('loading');
      const metrics = validateMetrics(
        await document.value.pageMetrics(page.sourceIndex, context),
      );
      if (abort.signal.aborted) return;
      const scale = Math.min(300 / metrics.width, 360 / metrics.height);
      task = document.value.renderPage(
        {
          pageIndex: page.sourceIndex,
          rotation: page.rotation,
          canvas: target,
          scale,
          pixelRatio: 1,
          maxPixels: viewerPolicy.maxPagePixels,
        },
        context,
      );
      await task.promise;
      if (!abort.signal.aborted) setStatus('ready');
    })().catch(() => {
      if (!abort.signal.aborted) setStatus('error');
    });
    return () => {
      abort.abort();
      task?.cancel();
      target.width = 0;
      target.height = 0;
    };
  }, [document, page]);
  return (
    <figure className="composition-preview">
      <figcaption>{text.composition.preview}</figcaption>
      <canvas
        ref={canvas}
        aria-label={text.composition.preview}
        data-render-state={status}
      />
      {status === 'error' && (
        <p role="alert">{text.viewer.errors['render-failed']}</p>
      )}
    </figure>
  );
}
