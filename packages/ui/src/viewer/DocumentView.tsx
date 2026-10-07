import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  currentVisiblePage,
  indexAtOffset,
  layoutPages,
  thumbnailRange,
  viewerPolicy,
  visibleRange,
  type ViewerController,
  type ViewerState,
} from '@pdf/viewer';
import type { Messages } from '@pdf/i18n';
import { CanvasPage } from './CanvasPage';
export function DocumentView({
  controller,
  state,
  text,
  thumbnails,
  onSize,
}: {
  controller: ViewerController;
  state: ViewerState;
  text: Messages['viewer'];
  thumbnails: boolean;
  onSize: (size: { width: number; height: number }) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const sidebar = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 800, height: 600 });
  const [top, setTop] = useState(0);
  const [thumbTop, setThumbTop] = useState(0);
  const layout = useMemo(
    () => layoutPages(state.pages, state.zoom, size.width, size.height),
    [state.pages, state.zoom, size],
  );
  const previous = useRef(layout);
  const scrollPosition = useRef(0);
  useLayoutEffect(() => {
    const target = viewport.current!;
    const observer = new ResizeObserver(() => {
      const measured = {
        width: target.clientWidth,
        height: target.clientHeight,
      };
      setSize(measured);
      onSize(measured);
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [onSize]);
  useLayoutEffect(() => {
    const old = previous.current;
    const target = viewport.current!;
    if (old !== layout && old.pages.length) {
      const index = indexAtOffset(old.pages, scrollPosition.current);
      const before = old.pages[index]!;
      const after = layout.pages[index]!;
      target.scrollTop =
        after.top +
        ((scrollPosition.current - before.top) / before.extent) * after.extent;
      scrollPosition.current = target.scrollTop;
      setTop(target.scrollTop);
    }
    previous.current = layout;
  }, [layout]);
  useEffect(() => {
    const target = viewport.current!;
    const page =
      previous.current.pages[controller.getSnapshot().currentPage - 1];
    if (page) {
      target.scrollTop = Math.max(0, page.top - viewerPolicy.viewportPadding);
      scrollPosition.current = target.scrollTop;
      setTop(target.scrollTop);
    }
  }, [state.navigation, controller]);
  useEffect(() => {
    const target = sidebar.current;
    if (!target) return;
    const offset = (state.currentPage - 1) * viewerPolicy.thumbnailHeight;
    if (
      offset < target.scrollTop ||
      offset + viewerPolicy.thumbnailHeight >
        target.scrollTop + target.clientHeight
    ) {
      target.scrollTop = offset;
      setThumbTop(offset);
    }
  }, [state.currentPage, thumbnails]);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  return (
    <div className="document-layout">
      {thumbnails && (
        <aside
          className="thumbnail-sidebar"
          aria-label={text.thumbnails}
          ref={sidebar}
          onScroll={(event) => setThumbTop(event.currentTarget.scrollTop)}
        >
          <div
            style={{
              height: state.pages.length * viewerPolicy.thumbnailHeight,
              position: 'relative',
            }}
          >
            {thumbnailRange(thumbTop, size.height, state.pages.length).map(
              (index) => {
                const metrics = state.pages[index]!;
                const scale = Math.min(
                  viewerPolicy.thumbnailWidth / metrics.width,
                  120 / metrics.height,
                );
                return (
                  <button
                    type="button"
                    className="thumbnail"
                    key={index}
                    aria-label={`${text.page} ${index + 1}`}
                    aria-current={
                      state.currentPage === index + 1 ? 'page' : undefined
                    }
                    style={{ top: index * viewerPolicy.thumbnailHeight }}
                    onClick={() => controller.navigate(index + 1)}
                  >
                    <CanvasPage
                      controller={controller}
                      index={index}
                      scale={scale}
                      width={metrics.width * scale}
                      height={metrics.height * scale}
                      kind="thumbnail"
                      priority={2}
                      text={text}
                    />
                    <span>{index + 1}</span>
                  </button>
                );
              },
            )}
          </div>
        </aside>
      )}
      <div
        ref={viewport}
        className="pdf-viewport"
        tabIndex={0}
        role="region"
        aria-label={text.workspace}
        onScroll={() => {
          cancelAnimationFrame(frame.current);
          frame.current = requestAnimationFrame(() => {
            const target = viewport.current;
            if (!target) return;
            scrollPosition.current = target.scrollTop;
            setTop(target.scrollTop);
            controller.observePage(
              currentVisiblePage(
                previous.current,
                target.scrollTop,
                target.clientHeight,
                controller.getSnapshot().currentPage,
              ),
            );
          });
        }}
      >
        <div
          className="page-spacer"
          style={{ height: layout.height, width: layout.width }}
        >
          {visibleRange(layout, top, size.height).map((page) => (
            <div
              className="pdf-page"
              data-page={page.index + 1}
              key={`${state.generation}:${page.index}:${page.scale}`}
              style={{
                top: page.top,
                width: page.width,
                height: page.height,
                left: Math.max(
                  viewerPolicy.viewportPadding,
                  (layout.width - page.width) / 2,
                ),
              }}
            >
              <CanvasPage
                controller={controller}
                index={page.index}
                scale={page.scale}
                width={page.width}
                height={page.height}
                kind="page"
                priority={
                  page.top + page.height >= top && page.top < top + size.height
                    ? 0
                    : 1
                }
                text={text}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
