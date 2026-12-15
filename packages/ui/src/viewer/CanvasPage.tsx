import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  pdfErrorCode,
  type PageGeometryEdit,
  type PdfErrorCode,
} from '@pdf/pdf-core';
import type { ViewerController } from '@pdf/viewer';
import type { Messages } from '@pdf/i18n';
export const CanvasPage = memo(function CanvasPage({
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
  retainOnZoom = false,
  zoomRevision,
}: {
  controller: ViewerController;
  textRevision?: unknown;
  decorationPreview?: boolean;
  retainOnZoom?: boolean;
  zoomRevision?: object;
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
  const ticketRef = useRef<ReturnType<ViewerController['render']> | null>(null);
  const renderHints = useRef({ priority, retainOnZoom, zoomRevision });
  useEffect(() => {
    renderHints.current = { priority, retainOnZoom, zoomRevision };
    ticketRef.current?.reprioritize?.(priority);
  }, [priority, retainOnZoom, zoomRevision]);
  const displayed = useRef<{
    target: HTMLCanvasElement;
    scale: number;
    index: number;
    controller: ViewerController;
    textRevision: unknown;
    decorationPreview: boolean | undefined;
    zoomRevision: object | undefined;
  } | null>(null);
  useEffect(
    () => () => {
      if (displayed.current) {
        displayed.current.target.width = 0;
        displayed.current.target.height = 0;
        displayed.current = null;
      }
    },
    [],
  );
  const renderKey = useMemo(
    () => ({
      controller,
      index,
      scale,
      kind,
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
    const mount = canvas.current!;
    const before = displayed.current;
    const zoom = renderHints.current.zoomRevision;
    const retain =
      renderHints.current.retainOnZoom &&
      !preview &&
      before?.index === index &&
      before.controller === controller &&
      before.zoomRevision !== zoom &&
      before.scale !== scale &&
      before.textRevision === textRevision &&
      before.decorationPreview === decorationPreview;
    if (retain) {
      before.target.style.width = target.style.width;
      before.target.style.height = target.style.height;
    } else {
      if (before) {
        before.target.width = 0;
        before.target.height = 0;
      }
      displayed.current = null;
      mount.replaceChildren(target);
    }
    let active = true;
    const ticket = controller.render(
      index,
      target,
      scale,
      window.devicePixelRatio || 1,
      kind,
      renderHints.current.priority,
      preview,
      decorationPreview,
    );
    ticketRef.current = ticket;
    ticket.promise.then(
      () => {
        if (!active) return;
        if (retain) {
          mount.replaceChildren(target);
          before.target.width = 0;
          before.target.height = 0;
        }
        displayed.current = {
          target,
          controller,
          index,
          scale,
          textRevision,
          decorationPreview,
          zoomRevision: zoom,
        };
        setCompleted({ key: renderKey, result: 'ready' });
      },
      (error: unknown) => {
        const code = pdfErrorCode(error);
        if (active && code !== 'cancelled')
          setCompleted({ key: renderKey, result: code });
      },
    );
    return () => {
      active = false;
      if (ticketRef.current === ticket) ticketRef.current = null;
      ticket.cancel();
      void ticket.promise
        .catch(() => {})
        .finally(() => {
          if (displayed.current?.target === target) return;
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
    text.page,
    width,
    height,
    preview,
    textRevision,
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
});
