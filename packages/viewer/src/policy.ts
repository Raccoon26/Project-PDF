import { PdfError, type PdfPageMetrics } from '@pdf/pdf-core';
export const viewerPolicy = Object.freeze({
  minZoom: 0.25,
  maxZoom: 5,
  zoomStep: 1.25,
  renderConcurrency: 2,
  maxQueuedRenders: 32,
  pageOverscan: 2,
  maxPageViews: 10,
  maxThumbnailViews: 14,
  thumbnailHeight: 156,
  thumbnailWidth: 100,
  maxPagePixels: 1_200_000,
  maxThumbnailPixels: 24_000,
  maxPixelRatio: 2,
  maxImagePixels: 32_000_000,
  maxPageDimension: 14_400,
  maxPages: 20_000,
  maxFileBytes: 512 * 1024 * 1024,
  maxReadBytes: 512 * 1024,
  warnFileBytes: 64 * 1024 * 1024,
  warnPages: 500,
  loadTimeoutMs: 60_000,
  renderTimeoutMs: 20_000,
  pageGap: 24,
  viewportPadding: 20,
});
export type ZoomMode =
  | { readonly kind: 'manual'; readonly scale: number }
  | { readonly kind: 'print'; readonly pixelsPerMm: number }
  | { readonly kind: 'width' | 'page' };
export function clampZoom(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.min(viewerPolicy.maxZoom, Math.max(viewerPolicy.minZoom, scale));
}
export function validateMetrics(metrics: PdfPageMetrics): PdfPageMetrics {
  if (
    ![metrics.width, metrics.height].every(
      (n) => Number.isFinite(n) && n > 0 && n <= viewerPolicy.maxPageDimension,
    ) ||
    !Number.isFinite(metrics.rotation)
  )
    throw new PdfError('resource-limit');
  return metrics;
}
export function pageScale(
  page: PdfPageMetrics,
  zoom: ZoomMode,
  width: number,
  height: number,
): number {
  if (zoom.kind === 'manual') return clampZoom(zoom.scale);
  if (zoom.kind === 'print')
    return (
      ((Number.isFinite(zoom.pixelsPerMm) &&
      zoom.pixelsPerMm >= 0.5 &&
      zoom.pixelsPerMm <= 20
        ? zoom.pixelsPerMm
        : 96 / 25.4) *
        25.4) /
      72
    );
  const fitWidth =
    Math.max(1, width - 2 * viewerPolicy.viewportPadding) / page.width;
  // Fit modes may go below manual 25% to keep valid huge pages usable on narrow screens.
  return Math.min(
    viewerPolicy.maxZoom,
    Math.max(
      0.01,
      zoom.kind === 'width'
        ? fitWidth
        : Math.min(fitWidth, Math.max(1, height - 48) / page.height),
    ),
  );
}
export function parsePageInput(
  value: string,
  pageCount: number,
): number | null {
  if (!/^[0-9]+$/.test(value.trim())) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 1 && n <= pageCount ? n : null;
}
export interface DeviceContext {
  readonly platform: 'web' | 'desktop';
  readonly cores?: number;
  readonly memoryGiB?: number;
  readonly renderingPressure?: boolean;
}
export function isLargeDocument(
  bytes: number,
  pages: number,
  device: DeviceContext,
): boolean {
  const threshold =
    device.memoryGiB !== undefined && device.memoryGiB <= 4
      ? viewerPolicy.warnFileBytes / 2
      : viewerPolicy.warnFileBytes;
  return (
    bytes >= threshold ||
    pages >= viewerPolicy.warnPages ||
    device.renderingPressure === true
  );
}
