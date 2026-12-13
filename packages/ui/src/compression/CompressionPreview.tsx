import { useEffect, useRef, useState } from 'react';
import type { JobContext } from '@pdf/core';
import type {
  PdfDocumentSource,
  PdfLoadTask,
  PdfRenderTask,
  PdfViewerDocument,
} from '@pdf/pdf-core';
import { validateMetrics } from '@pdf/viewer';
import type { ViewerRuntime } from '../viewer/Viewer';
import { devicePolicy } from '../conversion/job';

export function CompressionPreview({
  source,
  runtime,
  index,
  zoom,
  label,
  errorLabel,
}: {
  source: PdfDocumentSource;
  runtime: ViewerRuntime;
  index: number;
  zoom: number;
  label: string;
  errorLabel: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [loaded, setLoaded] = useState<{
    source: PdfDocumentSource;
    document?: PdfViewerDocument;
  }>();
  const [rendered, setRendered] = useState<{
    document: PdfViewerDocument;
    index: number;
    zoom: number;
    status: 'ready' | 'error';
  }>();
  const document = loaded?.source === source ? loaded.document : undefined;
  const status =
    loaded?.source === source && !document
      ? 'error'
      : rendered?.document === document &&
          rendered?.index === index &&
          rendered.zoom === zoom
        ? rendered.status
        : 'loading';
  useEffect(() => {
    const abort = new AbortController();
    let task: PdfLoadTask | undefined;
    void runtime
      .createEngine()
      .then(async (engine) => {
        if (abort.signal.aborted) return;
        task = engine.createLoad(
          source,
          { signal: abort.signal, budget: devicePolicy(source.sizeBytes) },
          {},
        );
        const document = await task.promise;
        if (!abort.signal.aborted) setLoaded({ source, document });
      })
      .catch(() => {
        if (!abort.signal.aborted) setLoaded({ source });
      });
    return () => {
      abort.abort();
      void task?.destroy();
    };
  }, [source, runtime]);
  useEffect(() => {
    const target = canvas.current;
    if (!target || !document) return;
    const abort = new AbortController();
    const job: JobContext = {
      signal: abort.signal,
      budget: devicePolicy(source.sizeBytes),
    };
    let task: PdfRenderTask | undefined;
    void (async () => {
      const metrics = validateMetrics(await document.pageMetrics(index, job));
      if (abort.signal.aborted) return;
      const scale = Math.min(620 / metrics.width, 700 / metrics.height) * zoom;
      target.style.width = `${metrics.width * scale}px`;
      target.style.height = `${metrics.height * scale}px`;
      task = document.renderPage(
        {
          pageIndex: index,
          canvas: target,
          scale,
          pixelRatio: Math.min(devicePixelRatio, 2),
          maxPixels: 6_000_000,
        },
        job,
      );
      await task.promise;
      if (!abort.signal.aborted)
        setRendered({ document, index, zoom, status: 'ready' });
    })().catch(() => {
      if (!abort.signal.aborted)
        setRendered({ document, index, zoom, status: 'error' });
    });
    return () => {
      abort.abort();
      task?.cancel();
      target.width = target.height = 0;
    };
  }, [source, document, index, zoom]);
  return (
    <figure className="compression-preview" data-control="compression.preview">
      <canvas aria-label={label} ref={canvas} data-render-state={status} />
      {status === 'error' && <figcaption role="alert">{errorLabel}</figcaption>}
    </figure>
  );
}
