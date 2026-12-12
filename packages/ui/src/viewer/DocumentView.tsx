import { TextObjects, TextTools } from './TextEditing';
import { TextPage } from './TextPage';
import { AnnotationPage } from './AnnotationPage';
import { AnnotationInspector } from './annotation-context';
import { NavigationPanel, LinkPage, usePageLabels } from './NavigationTools';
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
  type EditorState,
  type PageManagementController,
} from '@pdf/viewer';
import type { Messages } from '@pdf/i18n';
import { CanvasPage } from './CanvasPage';
import { DecorationPanel } from './DecorationPanel';
import {
  DecorationPreview,
  SignaturePlacement,
  useDecorationCanvas,
} from './DecorationPreview';
export function DocumentView({
  controller,
  state,
  text,
  thumbnails,
  onSize,
  edit,
  manager,
  editable,
}: {
  controller: ViewerController;
  edit: EditorState;
  manager: PageManagementController;
  editable: boolean;
  state: ViewerState;
  text: Messages['viewer'];
  thumbnails: boolean;
  onSize: (size: { width: number; height: number }) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const pageLabels = usePageLabels();
  const decorationCanvas = useDecorationCanvas();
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
      scrollPosition.current = target.scrollTop;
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
      const offset = scrollPosition.current;
      const index = indexAtOffset(old.pages, offset);
      const before = old.pages[index]!;
      const after = layout.pages[Math.min(index, layout.pages.length - 1)]!;
      if (before.top !== after.top || before.extent !== after.extent) {
        target.scrollTop =
          after.top + ((offset - before.top) / before.extent) * after.extent;
      }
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
      target.scrollTop = Math.max(
        0,
        page.top -
          viewerPolicy.viewportPadding +
          (state.navigationPoint?.[1] ?? 0) * page.scale,
      );
      if (state.navigationPoint) {
        const left = Math.max(
          viewerPolicy.viewportPadding,
          (previous.current.width - page.width) / 2,
        );
        target.scrollLeft = Math.max(
          0,
          left +
            state.navigationPoint[0] * page.scale -
            viewerPolicy.viewportPadding,
        );
      }
      scrollPosition.current = target.scrollTop;
      setTop(target.scrollTop);
    }
  }, [state.navigation, state.navigationPoint, controller]);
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
  const drag = useRef(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const dragY = useRef(0);
  const dragFrame = useRef(0);
  const [insertion, setInsertion] = useState<number | null>(null);
  function dropIndex(clientY: number): number {
    const target = sidebar.current!;
    return Math.max(
      0,
      Math.min(
        state.pages.length,
        Math.round(
          (clientY - target.getBoundingClientRect().top + target.scrollTop) /
            viewerPolicy.thumbnailHeight,
        ),
      ),
    );
  }
  function stopDrag() {
    drag.current = false;
    setDragIndex(null);
    cancelAnimationFrame(dragFrame.current);
    setInsertion(null);
  }
  function scrollDrag() {
    const target = sidebar.current;
    if (!drag.current || !target) return;
    const bounds = target.getBoundingClientRect();
    const delta =
      dragY.current < bounds.top + 40
        ? -12
        : dragY.current > bounds.bottom - 40
          ? 12
          : 0;
    if (delta) {
      target.scrollTop += delta;
      setThumbTop(target.scrollTop);
      setInsertion(dropIndex(dragY.current));
    }
    dragFrame.current = requestAnimationFrame(scrollDrag);
  }
  useEffect(() => () => cancelAnimationFrame(dragFrame.current), []);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const thumbIndices = [
    ...thumbnailRange(thumbTop, size.height, state.pages.length),
  ];
  // Keep the native drag source mounted during virtual scrolling, within the same DOM cap.
  if (dragIndex !== null && !thumbIndices.includes(dragIndex)) {
    if (thumbIndices.length >= viewerPolicy.maxThumbnailViews)
      thumbIndices.pop();
    thumbIndices.push(dragIndex);
  }
  return (
    <div className="document-layout">
      {thumbnails && (
        <aside
          className="thumbnail-sidebar"
          aria-label={text.thumbnails}
          ref={sidebar}
          onScroll={(event) => setThumbTop(event.currentTarget.scrollTop)}
          onDragOver={(event) => {
            if (!drag.current || !editable) return;
            event.preventDefault();
            event.stopPropagation();
            event.dataTransfer.dropEffect = 'move';
            dragY.current = event.clientY;
            setInsertion(dropIndex(event.clientY));
          }}
          onDrop={(event) => {
            if (!drag.current || !editable) return;
            event.preventDefault();
            event.stopPropagation();
            manager.apply({
              kind: 'reorder',
              before: dropIndex(event.clientY),
            });
            stopDrag();
          }}
        >
          <div
            style={{
              height: state.pages.length * viewerPolicy.thumbnailHeight,
              position: 'relative',
            }}
          >
            {insertion !== null && (
              <div
                className="insertion-marker"
                style={{ top: insertion * viewerPolicy.thumbnailHeight }}
              />
            )}
            {thumbIndices.map((index) => {
              const metrics = state.pages[index]!;
              const scale = Math.min(
                viewerPolicy.thumbnailWidth / metrics.width,
                120 / metrics.height,
              );
              return (
                <button
                  type="button"
                  className="thumbnail"
                  key={`${edit.pages[index]?.id}:${index}:${edit.pages[index]?.rotation}:${JSON.stringify(edit.pages[index]?.edit)}`}
                  aria-pressed={edit.selected.has(edit.pages[index]!.id)}
                  draggable={editable}
                  onDragStart={(event) => {
                    if (!editable) {
                      event.preventDefault();
                      return;
                    }
                    if (!edit.selected.has(edit.pages[index]!.id))
                      controller.editor.select(index);
                    drag.current = true;
                    setDragIndex(index);
                    dragY.current = event.clientY;
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData(
                      'application/x-pdfneko-page',
                      String(state.generation),
                    );
                    cancelAnimationFrame(dragFrame.current);
                    dragFrame.current = requestAnimationFrame(scrollDrag);
                  }}
                  onDragEnd={stopDrag}
                  aria-label={`${text.page} ${index + 1}`}
                  aria-current={
                    state.currentPage === index + 1 ? 'page' : undefined
                  }
                  style={{ top: index * viewerPolicy.thumbnailHeight }}
                  onClick={(event) => {
                    if (editable)
                      controller.editor.select(index, {
                        range: event.shiftKey,
                        toggle: event.ctrlKey || event.metaKey,
                      });
                    controller.navigate(index + 1);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                      event.preventDefault();
                      const next = Math.max(
                        0,
                        Math.min(
                          state.pages.length - 1,
                          index + (event.key === 'ArrowDown' ? 1 : -1),
                        ),
                      );
                      if (editable)
                        controller.editor.select(next, {
                          range: event.shiftKey,
                        });
                      controller.navigate(next + 1);
                      requestAnimationFrame(() =>
                        sidebar.current
                          ?.querySelector<HTMLButtonElement>(
                            `[aria-label="${text.page} ${next + 1}"]`,
                          )
                          ?.focus(),
                      );
                    }
                  }}
                >
                  <CanvasPage
                    controller={controller}
                    index={index}
                    scale={scale}
                    width={metrics.width * scale}
                    height={metrics.height * scale}
                    textRevision={edit.pages[index]}
                    kind="thumbnail"
                    priority={2}
                    text={text}
                  />
                  <span>{index + 1}</span>
                  {pageLabels[index] !== undefined &&
                    pageLabels[index] !== String(index + 1) && (
                      <span aria-label={text.navigation.label}>
                        <bdi>{pageLabels[index]}</bdi>
                      </span>
                    )}
                </button>
              );
            })}
          </div>
        </aside>
      )}
      <div
        ref={viewport}
        className="pdf-viewport"
        tabIndex={0}
        role="region"
        aria-label={text.workspace}
        onScroll={(event) => {
          scrollPosition.current = event.currentTarget.scrollTop;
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
          {visibleRange(
            layout,
            top,
            size.height,
            controller.resources.prefetch,
          ).map((page) => (
            <div
              className="pdf-page"
              data-page={page.index + 1}
              data-page-scale={page.scale}
              key={`${state.generation}:${edit.pages[page.index]?.id}:${page.index}:${edit.pages[page.index]?.rotation}:${JSON.stringify(edit.pages[page.index]?.edit)}`}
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
              {edit.pages[page.index] && (
                <DecorationPreview
                  page={edit.pages[page.index]!}
                  scale={page.scale}
                  layer="background"
                />
              )}
              <CanvasPage
                controller={controller}
                index={page.index}
                scale={page.scale}
                width={page.width}
                height={page.height}
                kind="page"
                decorationPreview={decorationCanvas}
                textRevision={
                  edit.pages[page.index] &&
                  controller.editor
                    .suppressedAnnotationIds(edit.pages[page.index]!)
                    .join(',')
                }
                priority={
                  page.top + page.height >= top && page.top < top + size.height
                    ? 0
                    : 1
                }
                text={text}
              />
              {edit.pages[page.index] && (
                <>
                  <DecorationPreview
                    page={edit.pages[page.index]!}
                    scale={page.scale}
                    layer="foreground"
                  />
                  <SignaturePlacement page={edit.pages[page.index]!} />
                </>
              )}
              <TextObjects index={page.index} scale={page.scale} />
              <TextPage
                key={JSON.stringify(edit.pages[page.index]?.addedText)}
                controller={controller}
                index={page.index}
                scale={page.scale}
                text={text}
              />
              {edit.pages[page.index] && (
                <AnnotationPage
                  page={edit.pages[page.index]!}
                  controller={controller}
                  scale={page.scale}
                />
              )}
              {edit.pages[page.index] && (
                <LinkPage page={edit.pages[page.index]!} scale={page.scale} />
              )}
            </div>
          ))}
        </div>
      </div>
      <TextTools />
      <AnnotationInspector />
      <NavigationPanel />
      <DecorationPanel />
    </div>
  );
}
