import { TextObjects, TextTools } from './TextEditing';
import { TextPage } from './TextPage';
import { AnnotationPage } from './AnnotationPage';
import { AnnotationInspector } from './annotation-context';
import { NavigationPanel, LinkPage, usePageLabels } from './NavigationTools';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  memo,
  startTransition,
  type CSSProperties,
} from 'react';
import {
  currentVisiblePage,
  clampZoom,
  indexAtOffset,
  layoutPages,
  pageWindow,
  thumbnailRange,
  viewerPolicy,
  type ViewerController,
  type ViewerState,
  type EditorState,
  type PageManagementController,
  type PageLayout,
} from '@pdf/viewer';
import type { Messages } from '@pdf/i18n';
import { CanvasPage } from './CanvasPage';
import { DockDivider } from './DockDivider';
import { DecorationPanel } from './DecorationPanel';
import { FormInspector } from './FormInspector';
import { FormLayer } from './FormLayer';
import { OcrOverlay } from './OcrOverlay';
import type { OcrPageResult } from './ocr-raster';
import {
  DecorationPreview,
  SignaturePlacement,
  useDecorationCanvas,
} from './DecorationPreview';

const thumbnailMin = 144;
const thumbnailMax = 248;
const inspectorMin = 260;
const inspectorMax = 370;
const pageLeft = (spread: number, width: number) =>
  Math.max(viewerPolicy.viewportPadding, (spread - width) / 2);
const isAtBottom = (top: number, maximum: number) =>
  top > 0 && Math.abs(top - maximum) <= 2;

export const DocumentView = memo(function DocumentView({
  controller,
  state,
  text,
  thumbnails,
  thumbnailMount,
  onSize,
  edit,
  manager,
  editable,
  selectable,
  ocrOverlay,
}: {
  controller: ViewerController;
  edit: EditorState;
  manager: PageManagementController;
  editable: boolean;
  selectable: boolean;
  ocrOverlay: OcrPageResult | undefined;
  state: ViewerState;
  text: Messages['viewer'];
  thumbnails: boolean;
  thumbnailMount: boolean;
  onSize: (size: { width: number; height: number }) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const pageLabels = usePageLabels();
  const decorationCanvas = useDecorationCanvas();
  const sidebar = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [thumbnailWidth, setThumbnailWidth] = useState(thumbnailMin);
  const [inspectorWidth, setInspectorWidth] = useState(300);
  const [top, setTop] = useState(0);
  const renderedTop = useRef(0);
  const [thumbTop, setThumbTop] = useState(0);
  const fitHeight = state.zoom.kind === 'page' ? size.height : 0;
  const layout = useMemo(
    () =>
      layoutPages(
        size.width ? state.pages : [],
        state.zoom,
        size.width,
        fitHeight,
      ),
    [state.pages, state.zoom, size.width, fitHeight],
  );
  const previous = useRef(layout);
  const measuredSize = useRef(size);
  const previousSize = useRef(size);
  const previousZoom = useRef(state.zoom);
  const previousNavigation = useRef(state.navigation);
  const scrollPosition = useRef(0);
  const horizontalPosition = useRef(0);
  const zoomAt = useRef<{ x: number; y: number } | null>(null);
  const previousRail = useRef(thumbnails);
  const railChange = useRef(0);
  useLayoutEffect(() => {
    if (previousRail.current !== thumbnails) {
      previousRail.current = thumbnails;
      railChange.current++;
    }
  }, [thumbnails]);
  useLayoutEffect(() => {
    const target = viewport.current!;
    let settled = 0;
    let measuredRail = railChange.current;
    const measure = () => {
      const measured = {
        width: target.clientWidth,
        height: target.clientHeight,
      };
      window.clearTimeout(settled);
      const version = railChange.current;
      if (
        measured.width === measuredSize.current.width &&
        measured.height === measuredSize.current.height
      ) {
        measuredRail = version;
        return;
      }
      const deferred = measuredRail !== version;
      const apply = () => {
        measuredRail = version;
        measuredSize.current = measured;
        scrollPosition.current = target.scrollTop;
        horizontalPosition.current = target.scrollLeft;
        const update = () => {
          setSize(measured);
          onSize(measured);
        };
        if (deferred) startTransition(update);
        else update();
      };
      // Settle short rail bursts without delaying inspector geometry.
      if (deferred) settled = window.setTimeout(apply, 40);
      else apply();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(target);
    return () => {
      observer.disconnect();
      window.clearTimeout(settled);
    };
  }, [onSize]);
  useLayoutEffect(() => {
    const old = previous.current;
    const target = viewport.current!;
    if (old !== layout && old.pages.length && layout.pages.length) {
      const center = previousSize.current;
      const pointer = zoomAt.current;
      const resized =
        previousZoom.current === state.zoom &&
        (center.width !== size.width || center.height !== size.height);
      const keepEnd =
        resized &&
        previousNavigation.current === state.navigation &&
        (isAtBottom(scrollPosition.current, old.height - center.height) ||
          (target.scrollTop > scrollPosition.current &&
            isAtBottom(
              target.scrollTop,
              target.scrollHeight - target.clientHeight,
            )));
      const fromY =
        pointer?.y ?? (scrollPosition.current > 0 ? center.height / 2 : 0);
      const fromX = pointer?.x ?? center.width / 2;
      const offset = scrollPosition.current + fromY;
      const index = indexAtOffset(old.pages, offset);
      const before = old.pages[index]!;
      const after = layout.pages[Math.min(index, layout.pages.length - 1)]!;
      if (
        pointer ||
        before.top !== after.top ||
        before.extent !== after.extent ||
        old.width !== layout.width
      ) {
        const towardY = pointer?.y ?? Math.min(fromY, size.height / 2);
        const towardX = pointer?.x ?? size.width / 2;
        target.scrollTop = keepEnd
          ? target.scrollHeight - target.clientHeight
          : after.top +
            ((offset - before.top) / before.scale) * after.scale -
            towardY;
        const x =
          (horizontalPosition.current +
            fromX -
            pageLeft(old.width, before.width)) /
          before.scale;
        target.scrollLeft =
          pageLeft(layout.width, after.width) + x * after.scale - towardX;
      }
      zoomAt.current = null;
      scrollPosition.current = target.scrollTop;
      horizontalPosition.current = target.scrollLeft;
      renderedTop.current = target.scrollTop;
      setTop(target.scrollTop);
      if (keepEnd) {
        controller.observePage(
          currentVisiblePage(
            layout,
            target.scrollTop,
            target.clientHeight,
            controller.getSnapshot().currentPage,
          ),
        );
      }
    }
    previous.current = layout;
    previousSize.current = size;
    previousZoom.current = state.zoom;
    previousNavigation.current = state.navigation;
  }, [controller, layout, size, state.navigation, state.zoom]);
  useEffect(() => {
    const target = viewport.current!;
    let frame = 0;
    let delta = 0;
    let point = { x: 0, y: 0 };
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey || !event.cancelable) return;
      event.preventDefault();
      const bounds = target.getBoundingClientRect();
      point = {
        x: event.clientX - bounds.left - target.clientLeft,
        y: event.clientY - bounds.top - target.clientTop,
      };
      delta +=
        event.deltaY *
        (event.deltaMode === 1
          ? 16
          : event.deltaMode === 2
            ? target.clientHeight
            : 1);
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const laidOut = previous.current.pages;
        const index = indexAtOffset(laidOut, target.scrollTop + point.y);
        const page = laidOut[index];
        const amount = delta;
        delta = 0;
        if (!page) return;
        const scale = clampZoom(page.scale * Math.exp(-amount / 450));
        if (scale === page.scale) return;
        zoomAt.current = point;
        controller.setZoom({ kind: 'manual', scale });
      });
    };
    target.addEventListener('wheel', wheel, { passive: false });
    return () => {
      cancelAnimationFrame(frame);
      target.removeEventListener('wheel', wheel);
    };
  }, [controller]);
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
      horizontalPosition.current = target.scrollLeft;
      renderedTop.current = target.scrollTop;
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
    ...(size.height
      ? thumbnailRange(thumbTop, size.height, state.pages.length)
      : []),
  ];
  // Keep the native drag source mounted during virtual scrolling, within the same DOM cap.
  if (dragIndex !== null && !thumbIndices.includes(dragIndex)) {
    if (thumbIndices.length >= viewerPolicy.maxThumbnailViews)
      thumbIndices.pop();
    thumbIndices.push(dragIndex);
  }
  const pages = pageWindow(
    layout,
    top,
    size.height,
    controller.resources.prefetch,
  );
  return (
    <div
      className="document-layout"
      style={
        {
          '--thumbnail-width': `${thumbnailWidth}px`,
          '--inspector-width': `${inspectorWidth}px`,
        } as CSSProperties
      }
    >
      {thumbnailMount && (
        <aside
          className="thumbnail-sidebar"
          hidden={!thumbnails}
          aria-label={text.thumbnails}
          ref={sidebar}
          onScroll={(event) => {
            if (thumbnails) setThumbTop(event.currentTarget.scrollTop);
          }}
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
                    if (selectable)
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
                      if (selectable)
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
      {thumbnails && (
        <DockDivider
          edge="start"
          label={text.controls.thumbnailSize}
          width={thumbnailWidth}
          min={thumbnailMin}
          max={thumbnailMax}
          onWidth={setThumbnailWidth}
        />
      )}
      <DockDivider
        edge="end"
        label={text.controls.inspectorSize}
        width={inspectorWidth}
        min={inspectorMin}
        max={inspectorMax}
        onWidth={setInspectorWidth}
      />
      <div
        ref={viewport}
        className="pdf-viewport"
        tabIndex={0}
        role="region"
        aria-label={text.workspace}
        onScroll={(event) => {
          scrollPosition.current = event.currentTarget.scrollTop;
          horizontalPosition.current = event.currentTarget.scrollLeft;
          if (frame.current) return;
          frame.current = requestAnimationFrame(() => {
            frame.current = 0;
            const target = viewport.current;
            if (!target) return;
            scrollPosition.current = target.scrollTop;
            horizontalPosition.current = target.scrollLeft;
            const height = previousSize.current.height;
            const prefetch = controller.resources.prefetch;
            const before = pageWindow(
              previous.current,
              renderedTop.current,
              height,
              prefetch,
            );
            const after = pageWindow(
              previous.current,
              target.scrollTop,
              height,
              prefetch,
            );
            if (
              before.start !== after.start ||
              before.end !== after.end ||
              before.visibleStart !== after.visibleStart ||
              before.visibleEnd !== after.visibleEnd
            ) {
              renderedTop.current = target.scrollTop;
              setTop(target.scrollTop);
            }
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
          {layout.pages.slice(pages.start, pages.end).map((page) => {
            const logical = edit.pages[page.index];
            return (
              <PageSurface
                key={`${state.generation}:${logical?.id}:${page.index}:${logical?.rotation}:${JSON.stringify(logical?.edit)}`}
                controller={controller}
                page={page}
                logical={logical}
                ocrOverlay={
                  logical && logical === ocrOverlay?.page
                    ? ocrOverlay
                    : undefined
                }
                left={pageLeft(layout.width, page.width)}
                current={page.index + 1 === state.currentPage}
                zoom={state.zoom}
                decorationCanvas={decorationCanvas}
                formRevision={
                  logical
                    ? controller.editor
                        .suppressedAnnotationIds(logical)
                        .join(',')
                    : ''
                }
                visible={
                  page.index >= pages.visibleStart &&
                  page.index < pages.visibleEnd
                }
                text={text}
              />
            );
          })}
        </div>
      </div>
      <TextTools />
      <AnnotationInspector />
      <NavigationPanel />
      <DecorationPanel />
      <FormInspector />
    </div>
  );
});

const PageSurface = memo(function PageSurface({
  controller,
  page,
  logical,
  ocrOverlay,
  left,
  current,
  zoom,
  decorationCanvas,
  formRevision,
  visible,
  text,
}: {
  controller: ViewerController;
  page: PageLayout;
  logical: EditorState['pages'][number] | undefined;
  ocrOverlay: OcrPageResult | undefined;
  left: number;
  current: boolean;
  zoom: ViewerState['zoom'];
  decorationCanvas: boolean;
  formRevision: string;
  visible: boolean;
  text: Messages['viewer'];
}) {
  return (
    <div
      className="pdf-page"
      data-page={page.index + 1}
      data-page-scale={page.scale}
      style={{ top: page.top, width: page.width, height: page.height, left }}
    >
      {logical && (
        <DecorationPreview
          page={logical}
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
        retainOnZoom={current}
        zoomRevision={zoom}
        decorationPreview={decorationCanvas}
        textRevision={formRevision}
        priority={visible ? 0 : 1}
        text={text}
      />
      {logical && (
        <>
          <DecorationPreview
            page={logical}
            scale={page.scale}
            layer="foreground"
          />
          <SignaturePlacement page={logical} />
        </>
      )}
      <TextObjects index={page.index} scale={page.scale} />
      {ocrOverlay && <OcrOverlay result={ocrOverlay} />}
      <TextPage
        key={JSON.stringify(logical?.addedText)}
        controller={controller}
        index={page.index}
        scale={page.scale}
        text={text}
      />
      {logical && (
        <>
          <AnnotationPage
            page={logical}
            controller={controller}
            scale={page.scale}
          />
          <LinkPage page={logical} scale={page.scale} />
          <FormLayer
            page={logical}
            controller={controller}
            index={page.index}
            scale={page.scale}
          />
        </>
      )}
    </div>
  );
});
