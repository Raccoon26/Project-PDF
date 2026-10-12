import { useEffect, useRef, useState } from 'react';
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
}: {
  controller: ViewerController;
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
  const [result, setResult] = useState<'loading' | 'ready' | PdfErrorCode>(
    'loading',
  );
  useEffect(() => {
    const target = document.createElement('canvas');
    target.setAttribute('role', 'img');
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
    );
    ticket.promise.then(
      () => {
        if (active) setResult('ready');
      },
      (error: unknown) => {
        const code = pdfErrorCode(error);
        if (active && code !== 'cancelled') setResult(code);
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
    controller,
    index,
    scale,
    kind,
    priority,
    text.page,
    width,
    height,
    preview,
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
