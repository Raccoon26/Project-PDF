import {
  annotationPolicy,
  transformPoint,
  type AnnotationQuad,
  type PageMatrix,
  type PagePoint,
} from '@pdf/pdf-core';

type MarkupSelection = { page: number; quads: readonly AnnotationQuad[] };
export function selectedTextQuads(
  selection: Selection | null,
  workspace: HTMLElement,
  geometry: (index: number) => PageMatrix,
): MarkupSelection | 'crossPage' | 'noSelection' | 'limit' {
  if (!selection || selection.rangeCount !== 1 || selection.isCollapsed)
    return 'noSelection';
  const range = selection.getRangeAt(0);
  const element = (node: Node) =>
    node instanceof Element ? node : node.parentElement;
  const start = element(range.startContainer)?.closest<HTMLElement>(
    '.pdf-page',
  );
  const end = element(range.endContainer)?.closest('.pdf-page');
  if (!start || !end || !workspace.contains(start)) return 'noSelection';
  if (start !== end) return 'crossPage';
  const page = Number(start.dataset.page) - 1;
  const host = start.getBoundingClientRect();
  const matrix = geometry(page);
  const quads: AnnotationQuad[] = [];
  const root = element(range.commonAncestorContainer);
  const layer = start.querySelector<HTMLElement>('.textLayer');
  if (!root || !layer) return 'noSelection';
  const transform = getComputedStyle(layer).transform;
  const toViewport =
    transform === 'none'
      ? new DOMMatrixReadOnly()
      : new DOMMatrixReadOnly(transform);
  const savedTransform = layer.style.transform;
  const tree = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const fragments: {
    range: Range;
    span: HTMLElement;
    angle: number;
    rotation: string;
  }[] = [];
  for (let node = tree.nextNode(); node; node = tree.nextNode()) {
    const span = node.parentElement;
    if (
      !span ||
      !span.matches('.textLayer span') ||
      !range.intersectsNode(node)
    )
      continue;
    const from = node === range.startContainer ? range.startOffset : 0;
    const to =
      node === range.endContainer
        ? range.endOffset
        : (node.textContent?.length ?? 0);
    if (!node.textContent?.slice(from, to).trim()) continue;
    if (fragments.length >= annotationPolicy.maxQuads) return 'limit';
    const fragment = document.createRange();
    fragment.setStart(node, from);
    fragment.setEnd(node, to);
    const transform = getComputedStyle(span).transform;
    const m = transform === 'none' ? null : new DOMMatrixReadOnly(transform);
    fragments.push({
      range: fragment,
      span,
      angle: m ? Math.atan2(m.b, m.a) : 0,
      rotation: span.style.getPropertyValue('--rotate'),
    });
  }
  // Range gives an axis-aligned rectangle. Measure in text-local axes, then compose the
  // span direction with the full page transform, including a rotated or resized text layer.
  try {
    layer.style.transform = 'none';
    for (const item of fragments)
      if (item.angle) item.span.style.setProperty('--rotate', '0deg');
    const origin = layer.getBoundingClientRect();
    for (const item of fragments) {
      const anchor = item.span.getBoundingClientRect();
      const cos = Math.cos(item.angle),
        sin = Math.sin(item.angle);
      const place = (x: number, y: number): PagePoint => {
        const dx = x - anchor.left,
          dy = y - anchor.top;
        const point = toViewport.transformPoint({
          x: anchor.left - origin.left + dx * cos - dy * sin,
          y: anchor.top - origin.top + dx * sin + dy * cos,
        });
        return transformPoint(matrix, [
          origin.left - host.left + point.x,
          origin.top - host.top + point.y,
        ]);
      };
      for (const rect of item.range.getClientRects()) {
        if (rect.width < 0.1 || rect.height < 0.1) continue;
        quads.push([
          place(rect.left, rect.top),
          place(rect.right, rect.top),
          place(rect.left, rect.bottom),
          place(rect.right, rect.bottom),
        ]);
        if (quads.length > annotationPolicy.maxQuads) return 'limit';
      }
    }
  } finally {
    layer.style.transform = savedTransform;
    for (const item of fragments) {
      if (item.rotation) item.span.style.setProperty('--rotate', item.rotation);
      else item.span.style.removeProperty('--rotate');
    }
  }
  return quads.length ? { page, quads } : 'noSelection';
}
