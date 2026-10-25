import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { pdfErrorCode, type PdfTextSurface } from '@pdf/pdf-core';
import type { ViewerController } from '@pdf/viewer';
import type { Messages } from '@pdf/i18n';
import { textSearchSnapshot } from './text-search-snapshot';

export function TextPage({
  controller,
  index,
  scale,
  text,
}: {
  controller: ViewerController;
  index: number;
  scale: number;
  text: Messages['viewer'];
}) {
  const root = useRef<HTMLDivElement>(null);
  const surface = useRef<PdfTextSurface | null>(null);
  const currentScale = useRef(scale);
  const [status, setStatus] = useState('loading');
  const pageSearch = useMemo(
    () => textSearchSnapshot(controller.search.getSnapshot, index),
    [controller, index],
  );
  const search = useSyncExternalStore(
    controller.search.subscribe,
    pageSearch,
    pageSearch,
  );
  const { results, active, revision } = search;
  const highlights = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    currentScale.current = scale;
    surface.current?.update(scale);
  }, [scale]);
  useEffect(() => {
    const abort = new AbortController();
    let mounted: PdfTextSurface | undefined;
    void controller
      .readText(index, abort.signal)
      .then(async (page) => {
        if (abort.signal.aborted) return;
        mounted = page.mount(root.current!, currentScale.current, {
          signal: abort.signal,
          budget: {
            maxMemoryBytes: 4 * 1024 * 1024,
            maxConcurrency: 1,
            maxQueuedJobs: 1,
          },
        });
        surface.current = mounted;
        await mounted.promise;
        if (!abort.signal.aborted)
          setStatus(
            page.items.some((item) => item.text.trim()) ? 'ready' : 'empty',
          );
      })
      .catch((error: unknown) => {
        if (!abort.signal.aborted) setStatus(pdfErrorCode(error));
      });
    return () => {
      abort.abort();
      mounted?.dispose();
      surface.current = null;
    };
  }, [controller, index]);
  useLayoutEffect(() => {
    const host = highlights.current!;
    host.replaceChildren();
    if (status !== 'ready' || !surface.current) return;
    const bounds = host.getBoundingClientRect();
    const spans = surface.current.spans;
    let selected: HTMLElement | undefined;
    results.forEach((match) => {
      const start = spans[match.start.item]?.firstChild,
        end = spans[match.end.item]?.firstChild;
      if (!start || !end) return;
      const range = document.createRange();
      range.setStart(
        start,
        Math.min(match.start.offset, start.textContent?.length ?? 0),
      );
      range.setEnd(
        end,
        Math.min(match.end.offset, end.textContent?.length ?? 0),
      );
      for (const rect of range.getClientRects()) {
        const left = Math.max(0, rect.left - bounds.left),
          top = Math.max(0, rect.top - bounds.top);
        const width = Math.min(bounds.width, rect.right - bounds.left) - left;
        const height = Math.min(bounds.height, rect.bottom - bounds.top) - top;
        if (width <= 0 || height <= 0) continue;
        const mark = document.createElement('span');
        mark.className = match === active ? 'text-match active' : 'text-match';
        Object.assign(mark.style, {
          left: `${left}px`,
          top: `${top}px`,
          width: `${width}px`,
          height: `${height}px`,
        });
        host.append(mark);
        if (match === active) selected ??= mark;
      }
    });
    // Run after page navigation has positioned its virtualized surface. Nested scrolling
    // must also expose the result when the outer window is shorter than the workspace.
    const frame = requestAnimationFrame(() =>
      selected?.scrollIntoView({ block: 'nearest', inline: 'nearest' }),
    );
    return () => cancelAnimationFrame(frame);
  }, [results, active, revision, index, scale, status]);
  return (
    <>
      <div className="text-clip" data-text-state={status}>
        <div className="textLayer" ref={root} />
      </div>
      <div ref={highlights} className="text-highlights" aria-hidden="true" />
      {status === 'empty' && (
        <span className="text-notice">{text.reading.noText}</span>
      )}
      {status !== 'loading' && status !== 'ready' && status !== 'empty' && (
        <span className="text-notice" role="status">
          {text.reading.textError}
        </span>
      )}
    </>
  );
}
