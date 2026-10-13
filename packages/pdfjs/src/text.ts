import { TextLayer, type PDFDocumentProxy } from 'pdfjs-dist';
import type { TextContent, TextItem } from 'pdfjs-dist/types/src/display/api';
import {
  PdfError,
  textPolicy,
  throwIfCancelled,
  multiplyMatrices,
  invertMatrix,
  pdfToVisible,
  visibleSize,
  transformPoint,
  transformBox,
  type PdfTextRequest,
  type PdfTextPage,
  type PageMatrix,
} from '@pdf/pdf-core';
import type { JobContext } from '@pdf/core';

/** Official streamed extraction, capped before accumulating a complete hostile page. */
export async function extractText(
  proxy: PDFDocumentProxy,
  request: PdfTextRequest,
  context: JobContext,
): Promise<PdfTextPage> {
  throwIfCancelled(context.signal);
  const page = await proxy.getPage(request.pageIndex + 1);
  throwIfCancelled(context.signal);
  const reader = page
    .streamTextContent({ disableNormalization: true })
    .getReader();
  const abort = () => {
    void reader.cancel().catch(() => {});
  };
  context.signal.addEventListener('abort', abort, { once: true });
  const content: TextContent = { items: [], styles: {}, lang: null };
  let characters = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      throwIfCancelled(context.signal);
      if (done) break;
      Object.assign(content.styles, value.styles);
      content.lang = value.lang;
      for (const item of value.items) {
        if (!('str' in item)) continue;
        if (
          item.transform.length !== 6 ||
          !item.transform.every(Number.isFinite) ||
          !Number.isFinite(item.width) ||
          !Number.isFinite(item.height)
        )
          throw new PdfError('corrupted-pdf');
        characters += item.str.length;
        if (
          characters > textPolicy.maxCharacters ||
          content.items.length >= textPolicy.maxItems
        )
          throw new PdfError('resource-limit');
        content.items.push(item);
      }
    }
  } finally {
    context.signal.removeEventListener('abort', abort);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  // TextLayer internally uses raw unrotated PDF units. Transform its official layout with
  // the SAME PDF→visible affine map as canvas, including UserUnit, edit matrix and rotation.
  const base = page.getViewport({ scale: 1 / page.userUnit, rotation: 0 });
  const target = page.getViewport({
    scale: 1,
    rotation: (page.rotate + request.rotation) % 360,
  });
  const matrix: PageMatrix = request.edit
    ? multiplyMatrices(
        pdfToVisible(request.edit.geometry),
        request.edit.transform,
      )
    : (target.transform as unknown as PageMatrix);
  const dimensions = request.edit
    ? visibleSize(request.edit.geometry)
    : [target.width, target.height];
  const transform = multiplyMatrices(
    matrix,
    invertMatrix(base.transform as unknown as PageMatrix),
  );
  // Fully invisible runs must neither be selectable nor produce invisible search targets.
  // Partly clipped glyph runs retain original strings; Crop remains explicitly NOT redaction.
  const clip = request.edit?.clip
    ? transformBox(matrix, request.edit.clip)
    : [0, 0, dimensions[0]!, dimensions[1]!];
  content.items = (content.items as TextItem[]).filter((item) => {
    if (!item.str) return true;
    const m = item.transform as unknown as PageMatrix;
    const h = Math.hypot(m[2], m[3]);
    const angle = Math.atan2(m[1], m[0]);
    const w = item.width;
    const points = [
      [0, -h * 0.25],
      [w, -h * 0.25],
      [0, h],
      [w, h],
    ].map(([x, y]) =>
      transformPoint(matrix, [
        m[4] + x! * Math.cos(angle) - y! * Math.sin(angle),
        m[5] + x! * Math.sin(angle) + y! * Math.cos(angle),
      ]),
    );
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1]);
    return (
      Math.max(...xs) > Math.max(0, clip[0]!) &&
      Math.min(...xs) < Math.min(dimensions[0]!, clip[2]!) &&
      Math.max(...ys) > Math.max(0, clip[1]!) &&
      Math.min(...ys) < Math.min(dimensions[1]!, clip[3]!)
    );
  });
  return {
    bytes: characters * 2 + content.items.length * 256,
    items: (content.items as TextItem[]).map((item) => ({
      text: item.str,
      eol: item.hasEOL,
    })),
    mount(container, scale, job) {
      throwIfCancelled(job.signal);
      const layer = new TextLayer({
        textContentSource: content,
        container,
        viewport: base,
      });
      container.style.setProperty('--total-scale-factor', '1');
      container.style.setProperty('--scale-round-x', '1px');
      container.style.setProperty('--scale-round-y', '1px');
      container.style.width = `${base.width}px`;
      container.style.height = `${base.height}px`;
      if (request.edit?.clip) {
        const [x0, y0, x1, y1] = transformBox(
          base.transform as unknown as PageMatrix,
          request.edit.clip,
        );
        container.style.clipPath = `polygon(${x0}px ${y0}px, ${x1}px ${y0}px, ${x1}px ${y1}px, ${x0}px ${y1}px)`;
      }
      const update = (value: number) => {
        container.style.transform = `matrix(${transform.map((n) => n * value).join(',')})`;
      };
      update(scale);
      const cancel = () => layer.cancel();
      job.signal.addEventListener('abort', cancel, { once: true });
      const promise = layer.render().then(() => {
        throwIfCancelled(job.signal);
      });
      return {
        promise,
        spans: layer.textDivs,
        update,
        dispose() {
          job.signal.removeEventListener('abort', cancel);
          layer.cancel();
          container.replaceChildren();
          void promise.catch(() => {}).finally(() => TextLayer.cleanup());
        },
      };
    },
  };
}
