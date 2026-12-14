import { useEffect, useMemo, useRef, useState } from 'react';
import {
  invertMatrix,
  pdfToVisible,
  transformBox,
  visibleSize,
  type PageBox,
  type PdfDocumentSource,
  type PdfLoadTask,
  type PdfPageGeometry,
  type PdfRenderTask,
  type PdfTextSurface,
  type PdfViewerDocument,
  type RedactionMark,
} from '@pdf/pdf-core';
import type { JobContext } from '@pdf/core';
import type { Messages } from '@pdf/i18n';
import type { ViewerRuntime } from '../viewer/Viewer';
import { devicePolicy } from '../conversion/job';

export function RedactionPreview({
  source,
  runtime,
  geometry,
  page,
  marks,
  mode,
  color,
  zoom,
  onMarks,
  text,
  disabled,
}: {
  source: PdfDocumentSource;
  runtime: ViewerRuntime;
  geometry: PdfPageGeometry;
  page: number;
  marks: readonly RedactionMark[];
  mode: 'area' | 'text' | 'result';
  color: string;
  zoom: number;
  onMarks(marks: readonly RedactionMark[]): void;
  text: Messages['redaction'];
  disabled: boolean;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const textLayer = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [document, setDocument] = useState<PdfViewerDocument>();
  const [rendered, setRendered] = useState<{
    page: number;
    scale: number;
    error: boolean;
  }>();
  const [unavailable, setUnavailable] = useState(false);
  const [draft, setDraft] = useState<PageBox>();
  const drag = useRef<{ pointer: number; x: number; y: number } | undefined>(
    undefined,
  );
  const [pageWidth, pageHeight] = visibleSize(geometry);
  const scale = Math.min(1.75, (Math.max(200, width) - 16) / pageWidth) * zoom;
  const forward = useMemo(() => pdfToVisible(geometry), [geometry]);
  const inverse = useMemo(() => invertMatrix(forward), [forward]);
  const pressed =
    rendered?.page === page && rendered.scale === scale && !rendered.error;

  useEffect(() => {
    if (!viewport.current) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width);
    });
    observer.observe(viewport.current);
    return () => observer.disconnect();
  }, []);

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
        const opened = await task.promise;
        if (!abort.signal.aborted) setDocument(opened);
      })
      .catch(() => {
        if (!abort.signal.aborted) setUnavailable(true);
      });
    return () => {
      abort.abort();
      void task?.destroy();
    };
  }, [runtime, source]);

  useEffect(() => {
    const target = canvas.current;
    if (!document || !target) return;
    const abort = new AbortController();
    const job: JobContext = {
      signal: abort.signal,
      budget: devicePolicy(source.sizeBytes),
    };
    let render: PdfRenderTask | undefined;
    void (async () => {
      const metrics = await document.pageMetrics(page, job);
      if (abort.signal.aborted) return;
      if (
        Math.abs(metrics.width - pageWidth) > 0.1 ||
        Math.abs(metrics.height - pageHeight) > 0.1
      )
        throw new Error();
      render = document.renderPage(
        {
          pageIndex: page,
          canvas: target,
          scale,
          pixelRatio: Math.min(2, devicePixelRatio),
          maxPixels: 6_000_000,
        },
        job,
      );
      await render.promise;
      if (!abort.signal.aborted) setRendered({ page, scale, error: false });
    })().catch(() => {
      if (!abort.signal.aborted) setRendered({ page, scale, error: true });
    });
    return () => {
      abort.abort();
      render?.cancel();
      target.width = target.height = 0;
    };
  }, [document, page, scale, pageWidth, pageHeight, source.sizeBytes]);

  useEffect(() => {
    if (mode !== 'text' || !document?.textPage || !textLayer.current) return;
    const container = textLayer.current;
    const abort = new AbortController();
    const job = {
      signal: abort.signal,
      budget: devicePolicy(source.sizeBytes),
    };
    let layer: PdfTextSurface | undefined;
    void document
      .textPage({ pageIndex: page, rotation: 0 }, job)
      .then(async (textPage) => {
        if (abort.signal.aborted) return;
        layer = textPage.mount(container, scale, job);
        await layer.promise;
      })
      .catch(() => {});
    return () => {
      abort.abort();
      layer?.dispose();
    };
  }, [mode, document, page, scale, source.sizeBytes]);

  function displayBox(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
  ): PageBox | undefined {
    const area = surface.current?.getBoundingClientRect();
    if (!area) return;
    const x = (value: number) =>
      Math.max(
        0,
        Math.min(pageWidth, ((value - area.left) / area.width) * pageWidth),
      );
    const y = (value: number) =>
      Math.max(
        0,
        Math.min(pageHeight, ((value - area.top) / area.height) * pageHeight),
      );
    if (Math.abs(x1 - x0) < 2 || Math.abs(y1 - y0) < 2) return;
    return [
      x(Math.min(x0, x1)),
      y(Math.min(y0, y1)),
      x(Math.max(x0, x1)),
      y(Math.max(y0, y1)),
    ];
  }
  function addSelection() {
    const selection = window.getSelection();
    if (selection?.isCollapsed || !selection?.rangeCount) return;
    const range = selection.getRangeAt(0);
    if (
      !textLayer.current?.contains(range.startContainer) ||
      !textLayer.current.contains(range.endContainer)
    )
      return;
    const selected = Array.from(range.getClientRects())
      .slice(0, 1000)
      .flatMap((rect) => {
        const box = displayBox(rect.left, rect.top, rect.right, rect.bottom);
        return box ? [{ page, box: transformBox(inverse, box) }] : [];
      });
    if (selected.length) {
      onMarks(selected);
      selection.removeAllRanges();
    }
  }
  const draw = mode === 'area' && pressed && !disabled;
  const overlay = (box: PageBox, index: number) => {
    const [x0, y0, x1, y1] = box;
    return (
      <span
        key={index}
        className="redaction-mark"
        style={{
          left: x0 * scale,
          top: y0 * scale,
          width: (x1 - x0) * scale,
          height: (y1 - y0) * scale,
          borderColor: color,
        }}
      />
    );
  };
  return (
    <>
      {mode === 'text' && (
        <button
          type="button"
          data-control="redaction.add-selection"
          disabled={!pressed || disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={addSelection}
        >
          {text.addSelection}
        </button>
      )}
      <div className="redaction-viewport" ref={viewport}>
        <div
          ref={surface}
          className="redaction-surface"
          data-control="redaction.surface"
          data-render-state={pressed ? 'ready' : 'loading'}
          role="region"
          aria-label={text.preview}
          style={{
            width: pageWidth * scale,
            height: pageHeight * scale,
            touchAction: draw ? 'none' : undefined,
          }}
          onPointerDown={(event) => {
            if (!draw || event.button !== 0) return;
            drag.current = {
              pointer: event.pointerId,
              x: event.clientX,
              y: event.clientY,
            };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const start = drag.current;
            if (start?.pointer === event.pointerId)
              setDraft(
                displayBox(start.x, start.y, event.clientX, event.clientY),
              );
          }}
          onPointerUp={(event) => {
            const start = drag.current;
            if (start?.pointer !== event.pointerId) return;
            drag.current = undefined;
            setDraft(undefined);
            const box = displayBox(
              start.x,
              start.y,
              event.clientX,
              event.clientY,
            );
            if (box) onMarks([{ page, box: transformBox(inverse, box) }]);
          }}
          onLostPointerCapture={() => {
            drag.current = undefined;
            setDraft(undefined);
          }}
        >
          <canvas ref={canvas} aria-hidden="true" />
          {mode === 'text' && <div className="textLayer" ref={textLayer} />}
          {mode !== 'result' &&
            marks.map((mark, index) =>
              overlay(transformBox(forward, mark.box), index),
            )}
          {draft && overlay(draft, -1)}
        </div>
        {(unavailable || (rendered?.page === page && rendered?.error)) && (
          <p role="alert">{text.previewError}</p>
        )}
      </div>
    </>
  );
}
