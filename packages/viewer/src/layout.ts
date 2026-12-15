import type { PdfPageMetrics } from '@pdf/pdf-core';
import { pageScale, viewerPolicy, type ZoomMode } from './policy';
export interface PageLayout {
  readonly index: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly extent: number;
  readonly scale: number;
}
export interface DocumentLayout {
  readonly pages: readonly PageLayout[];
  readonly height: number;
  readonly width: number;
}
export function layoutPages(
  metrics: readonly PdfPageMetrics[],
  zoom: ZoomMode,
  width: number,
  height: number,
): DocumentLayout {
  let top = viewerPolicy.viewportPadding;
  let maxWidth = width;
  const pages = metrics.map((page, index) => {
    const scale = pageScale(page, zoom, width, height);
    const pageHeight = page.height * scale;
    const item = {
      index,
      top,
      width: page.width * scale,
      height: pageHeight,
      extent: Math.max(48, pageHeight) + viewerPolicy.pageGap,
      scale,
    };
    top += item.extent;
    maxWidth = Math.max(
      maxWidth,
      item.width + 2 * viewerPolicy.viewportPadding,
    );
    return item;
  });
  return { pages, height: top, width: maxWidth };
}
export function indexAtOffset(
  pages: readonly PageLayout[],
  offset: number,
): number {
  let low = 0;
  let high = pages.length - 1;
  while (low < high) {
    const mid = Math.floor((low + high + 1) / 2);
    if (pages[mid]!.top <= offset) low = mid;
    else high = mid - 1;
  }
  return low;
}
export function pageWindow(
  layout: DocumentLayout,
  scrollTop: number,
  height: number,
  overscan: number = viewerPolicy.pageOverscan,
) {
  if (!layout.pages.length)
    return { start: 0, end: 0, visibleStart: 0, visibleEnd: 0 };
  const first = indexAtOffset(layout.pages, scrollTop);
  const bottom = scrollTop + height;
  const last = indexAtOffset(layout.pages, bottom);
  const start = Math.max(0, first - Math.max(0, Math.min(2, overscan)));
  const end = Math.min(
    layout.pages.length,
    last + Math.max(0, Math.min(2, overscan)) + 1,
  );
  // Prefer viewport pages if unusually tiny pages fill more than the bounded window.
  const boundedStart = end - start > viewerPolicy.maxPageViews ? first : start;
  const firstPage = layout.pages[first]!;
  return {
    start: boundedStart,
    end: Math.min(end, boundedStart + viewerPolicy.maxPageViews),
    visibleStart: first + Number(firstPage.top + firstPage.height < scrollTop),
    visibleEnd: last + Number(layout.pages[last]!.top < bottom),
  };
}

export function visibleRange(
  layout: DocumentLayout,
  scrollTop: number,
  height: number,
  overscan: number = viewerPolicy.pageOverscan,
): readonly PageLayout[] {
  const { start, end } = pageWindow(layout, scrollTop, height, overscan);
  return layout.pages.slice(start, end);
}
/** Largest visible page area, retaining current page on near-ties to avoid indicator jitter. */
export function currentVisiblePage(
  layout: DocumentLayout,
  top: number,
  height: number,
  current: number,
): number {
  if (!layout.pages.length) return 1;
  let best = Math.min(layout.pages.length, Math.max(1, current));
  let bestVisible = 0;
  const start = indexAtOffset(layout.pages, top);
  for (
    let i = start;
    i < layout.pages.length && layout.pages[i]!.top < top + height;
    i++
  ) {
    const page = layout.pages[i]!;
    const visible = Math.max(
      0,
      Math.min(page.top + Math.max(48, page.height), top + height) -
        Math.max(page.top, top),
    );
    if (
      visible > bestVisible + 2 ||
      (Math.abs(visible - bestVisible) <= 2 && i + 1 === current)
    ) {
      best = i + 1;
      bestVisible = visible;
    }
  }
  return best;
}
export function thumbnailRange(
  scrollTop: number,
  height: number,
  count: number,
): readonly number[] {
  const first = Math.max(
    0,
    Math.floor(scrollTop / viewerPolicy.thumbnailHeight) - 1,
  );
  const end = Math.min(
    count,
    first + viewerPolicy.maxThumbnailViews,
    Math.ceil((scrollTop + height) / viewerPolicy.thumbnailHeight) + 2,
  );
  return Array.from({ length: Math.max(0, end - first) }, (_, i) => first + i);
}
