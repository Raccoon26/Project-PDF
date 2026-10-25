import { useContext, useEffect, useRef, useState } from 'react';
import {
  invertMatrix,
  textVisibleMatrix,
  textClipPolygon,
  transformPoint,
  textEditorPolicy,
  type AddedText,
  type TextLayout,
  type TextBox,
} from '@pdf/pdf-core';
import { EditingContext, type Editing } from './text-editing-context';
export function TextObjects({
  index,
  scale,
}: {
  index: number;
  scale: number;
}) {
  const ctx = useContext(EditingContext);
  if (!ctx) return null;
  return <PageTextObjects ctx={ctx} index={index} scale={scale} />;
}
function PageTextObjects({
  ctx,
  index,
  scale,
}: {
  ctx: Editing;
  index: number;
  scale: number;
}) {
  const page = ctx.edit.pages[index];
  const input = JSON.stringify(
    (page?.addedText ?? []).map(({ id, text, style, width, height }) => ({
      id,
      text,
      style,
      width,
      height,
    })),
  );
  const [prepared, setPrepared] = useState<{
    key: string;
    layouts: Map<string, TextLayout>;
    error: boolean;
  }>({ key: input, layouts: new Map(), error: false });
  useEffect(() => {
    const job = new AbortController();
    const values = JSON.parse(input) as (TextBox & { id: string })[];
    const layouts = new Map<string, TextLayout>();
    let bytes = 0;
    void (async () => {
      for (const value of values) {
        const layout = await ctx.controller.layoutText(value, job.signal);
        if (job.signal.aborted) return;
        bytes += JSON.stringify(layout).length * 2;
        if (bytes > textEditorPolicy.maxPreviewBytes)
          throw new Error('preview budget');
        layouts.set(value.id, layout);
        if (layouts.size === 1 || layouts.size % 8 === 0)
          setPrepared({ key: input, layouts: new Map(layouts), error: false });
      }
      if (!job.signal.aborted)
        setPrepared({ key: input, layouts, error: false });
    })().catch(() => {
      if (!job.signal.aborted)
        setPrepared({ key: input, layouts, error: true });
    });
    return () => job.abort();
  }, [ctx.controller, input]);
  if (!page) return null;
  const selected =
    ctx.selection?.pageId === page.id ? ctx.selection.objectId : null;
  const objects = [...(page.addedText ?? [])];
  if (ctx.draft && selected) {
    const i = objects.findIndex((v) => v.id === selected);
    if (i >= 0) objects[i] = ctx.draft;
    else objects.push(ctx.draft);
  }
  return (
    <div className="text-objects" data-active={ctx.mode && ctx.enabled}>
      {ctx.mode && ctx.enabled && !ctx.draft && (
        <div
          className="text-placement"
          role="button"
          tabIndex={0}
          aria-label={ctx.text.place}
          onClick={(event) => {
            if (event.target !== event.currentTarget) return;
            const rect = event.currentTarget.getBoundingClientRect();
            ctx.place(
              index,
              (event.clientX - rect.left) / scale,
              (event.clientY - rect.top) / scale,
            );
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              event.stopPropagation();
              ctx.place(index, 30, 30);
            }
          }}
        />
      )}
      {prepared.key === input && prepared.error && (
        <span role="alert">{ctx.text.invalid}</span>
      )}
      {objects.map((object) => (
        <TextObject
          key={object.id}
          ctx={ctx}
          object={object}
          layout={
            prepared.key === input
              ? (prepared.layouts.get(object.id) ?? null)
              : null
          }
          pageId={page.id}
          scale={scale}
          selected={selected === object.id}
        />
      ))}
    </div>
  );
}
function TextObject({
  ctx,
  object,
  layout,
  pageId,
  scale,
  selected,
}: {
  ctx: Editing;
  object: AddedText;
  layout: TextLayout | null;
  pageId: string;
  scale: number;
  selected: boolean;
}) {
  const [drag, setDrag] = useState<AddedText | null>(null);
  const dragRef = useRef<{
    object: AddedText;
    x: number;
    y: number;
    resize: boolean;
    pointerId: number;
  } | null>(null);
  const isDraft =
    ctx.draft?.id === object.id && ctx.selection?.pageId === pageId;
  const page = ctx.edit.pages.find((p) => p.id === pageId)!;
  const edit = ctx.controller.editor.geometry(page);
  const current = drag ?? object,
    matrix = textVisibleMatrix(current, edit),
    shape = isDraft
      ? (ctx.layout ?? (page.addedText?.includes(object) ? layout : null))
      : layout;
  const interactive = ctx.mode && ctx.enabled && !ctx.draft;
  return (
    <div
      className="text-object"
      data-selected={selected && ctx.mode && ctx.enabled}
      data-editable={interactive}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={
        interactive
          ? `${ctx.text.object}: ${object.text.slice(0, 50)}`
          : undefined
      }
      style={{
        width: current.width,
        height: Math.max(current.height, shape?.height ?? 0),
        transform: `matrix(${matrix.map((n) => n * scale).join(',')})`,
        ...(textClipPolygon(current)
          ? {
              clipPath: `polygon(${textClipPolygon(current)!
                .map((p) => `${p[0]}px ${p[1]}px`)
                .join(',')})`,
            }
          : {}),
      }}
      onClick={(event) => {
        event.stopPropagation();
        if (interactive) ctx.select({ pageId, objectId: object.id });
      }}
      onFocus={() => {
        if (interactive) ctx.select({ pageId, objectId: object.id });
      }}
      onDoubleClick={() => {
        if (interactive) ctx.begin(pageId, object);
      }}
      onPointerDown={(event) => {
        if (!interactive || event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        ctx.select({ pageId, objectId: object.id });
        event.currentTarget.focus();
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = {
          object,
          pointerId: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          resize: (event.target as HTMLElement).dataset.resize === 'true',
        };
      }}
      onPointerMove={(event) => {
        const begin = dragRef.current;
        if (!begin) return;
        const dx = (event.clientX - begin.x) / scale,
          dy = (event.clientY - begin.y) / scale;
        if (begin.resize) {
          const inverse = invertMatrix(textVisibleMatrix(begin.object, edit));
          const origin = transformPoint(inverse, [0, 0]),
            point = transformPoint(inverse, [dx, dy]);
          setDrag({
            ...begin.object,
            width: Math.max(20, begin.object.width + point[0] - origin[0]),
            height: Math.max(20, begin.object.height + point[1] - origin[1]),
          });
        } else {
          const inverse = invertMatrix(
            textVisibleMatrix(
              { ...begin.object, matrix: [1, 0, 0, 1, 0, 0] },
              edit,
            ),
          );
          const origin = transformPoint(inverse, [0, 0]),
            point = transformPoint(inverse, [dx, dy]);
          const m = begin.object.matrix;
          setDrag({
            ...begin.object,
            matrix: [
              m[0],
              m[1],
              m[2],
              m[3],
              m[4] + point[0] - origin[0],
              m[5] + point[1] - origin[1],
            ],
          });
        }
      }}
      onPointerUp={(event) => {
        if (!dragRef.current) return;
        dragRef.current = null;
        event.currentTarget.releasePointerCapture(event.pointerId);
        if (drag) void ctx.commit(pageId, drag).finally(() => setDrag(null));
      }}
      onPointerCancel={() => {
        dragRef.current = null;
        setDrag(null);
      }}
      onKeyDown={(event) => {
        if (!interactive || event.nativeEvent.isComposing) return;
        if (
          [
            'Delete',
            'Backspace',
            'Escape',
            'Enter',
            'ArrowLeft',
            'ArrowRight',
            'ArrowUp',
            'ArrowDown',
          ].includes(event.key)
        )
          event.stopPropagation();
        if (event.key === 'Delete' || event.key === 'Backspace') {
          event.preventDefault();
          ctx.remove();
        } else if (event.key === 'Escape') {
          event.preventDefault();
          const pointer = dragRef.current?.pointerId;
          dragRef.current = null;
          setDrag(null);
          if (
            pointer !== undefined &&
            event.currentTarget.hasPointerCapture(pointer)
          )
            event.currentTarget.releasePointerCapture(pointer);
          ctx.select(null);
        } else if (event.key === 'Enter') {
          event.preventDefault();
          ctx.begin(pageId, object);
        } else if (
          ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(
            event.key,
          )
        ) {
          event.preventDefault();
          const step = event.shiftKey ? 10 : 1;
          const inverse = invertMatrix(
              textVisibleMatrix(
                { ...object, matrix: [1, 0, 0, 1, 0, 0] },
                edit,
              ),
            ),
            origin = transformPoint(inverse, [0, 0]),
            point = transformPoint(inverse, [
              event.key === 'ArrowLeft'
                ? -step
                : event.key === 'ArrowRight'
                  ? step
                  : 0,
              event.key === 'ArrowUp'
                ? -step
                : event.key === 'ArrowDown'
                  ? step
                  : 0,
            ]);
          const m = object.matrix;
          void ctx.commit(pageId, {
            ...object,
            matrix: [
              m[0],
              m[1],
              m[2],
              m[3],
              m[4] + point[0] - origin[0],
              m[5] + point[1] - origin[1],
            ],
          });
        }
      }}
    >
      <svg
        width={current.width}
        height={Math.max(current.height, shape?.height ?? 0)}
        aria-hidden="true"
        style={{ overflow: 'visible' }}
      >
        <path d={shape?.path ?? ''} fill={object.style.color} />
      </svg>
      {interactive && selected && (
        <span className="text-resize" data-resize="true" aria-hidden="true" />
      )}
    </div>
  );
}
