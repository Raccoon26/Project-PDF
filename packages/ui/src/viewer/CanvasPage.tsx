import { useEffect, useMemo, useRef, useState } from 'react';
import {
  pdfErrorCode,
  type PageGeometryEdit,
  type PdfErrorCode,
} from '@pdf/pdf-core';
import type { ViewerController } from '@pdf/viewer';
import type { Messages } from '@pdf/i18n';
export function CanvasPage({
  controller,
  index,
  scale,
  width,
  height,
  kind,
  priority,
  text,
  preview,
  textRevision,
  decorationPreview,
}: {
  controller: ViewerController;
  textRevision?: unknown;
  decorationPreview?: boolean;
  preview?: PageGeometryEdit;
  index: number;
  scale: number;
  width: number;
  height: number;
  kind: 'page' | 'thumbnail';
  priority: number;
  text: Messages['viewer'];
}) {
  const canvas = useRef<HTMLDivElement>(null);
  const renderKey = useMemo(
    () => ({
      controller,
      index,
      scale,
      kind,
      priority,
      page: text.page,
      width,
      height,
      preview,
      textRevision,
      decorationPreview,
    }),
    [
      controller,
      index,
      scale,
      kind,
      priority,
      text.page,
      width,
      height,
      preview,
      textRevision,
      decorationPreview,
    ],
  );
  const [completed, setCompleted] = useState<{
    key: object;
    result: 'ready' | PdfErrorCode;
  } | null>(null);
  const result = completed?.key === renderKey ? completed.result : 'loading';
  useEffect(() => {
    const target = document.createElement('canvas');
    target.setAttribute('role', 'img');
    if (kind === 'page' && !preview) target.setAttribute('aria-hidden', 'true');
    target.setAttribute('aria-label', `${text.page} ${index + 1}`);
    target.style.width = `${width}px`;
    target.style.height = `${height}px`;
    canvas.current!.replaceChildren(target);
    let active = true;
    const ticket = controller.render(
      index,
      target,
      scale,
      window.devicePixelRatio || 1,
      kind,
      priority,
      preview,
      decorationPreview,
    );
    ticket.promise.then(
      () => {
        if (active) setCompleted({ key: renderKey, result: 'ready' });
      },
      (error: unknown) => {
        const code = pdfErrorCode(error);
        if (active && code !== 'cancelled')
          setCompleted({ key: renderKey, result: code });
      },
    );
    return () => {
      active = false;
      ticket.cancel();
      void ticket.promise
        .catch(() => {})
        .finally(() => {
          target.width = 0;
          target.height = 0;
        });
    };
  }, [
    renderKey,
    controller,
    index,
    scale,
    kind,
    priority,
    text.page,
    width,
    height,
    preview,
    decorationPreview,
  ]);
  return (
    <div
      className="canvas-surface"
      style={{ width, height }}
      data-render-state={result}
    >
      <div ref={canvas} />
      {result === 'loading' && (
        <span className="page-status">{text.rendering}</span>
      )}
      {result !== 'loading' && result !== 'ready' && (
        <span className="page-status" role="alert">
          {text.errors[result]}
        </span>
      )}
    </div>
  );
}
