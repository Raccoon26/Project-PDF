import { useContext, useEffect, useRef, useState } from 'react';
import {
  invertMatrix,
  textVisibleMatrix,
  textClipPolygon,
  transformPoint,
  textEditorPolicy,
  isGraphic,
  orderedPageObjects,
  type LogicalPage,
  type PageGeometryEdit,
  type PageObject,
  type TextLayout,
  type TextBox,
} from '@pdf/pdf-core';
import { GraphicPreview } from './GraphicPreview';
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
  const objects: PageObject[] = [
    ...(page.addedText ?? []),
    ...(page.graphics ?? []),
  ];
  if (ctx.graphicDraft && selected) {
    const i = objects.findIndex((v) => v.id === selected);
    if (i >= 0) objects[i] = ctx.graphicDraft;
  }
  if (ctx.draft && selected) {
    const i = objects.findIndex((v) => v.id === selected);
    if (i >= 0) objects[i] = ctx.draft;
    else objects.push(ctx.draft);
  }
  const geometry = objects.length ? ctx.controller.editor.geometry(page) : null;
  const orderById = new Map(
    orderedPageObjects(page).map(({ id }, index) => [id, index]),
  );
  return (
    <div className="text-objects" data-active={ctx.mode && ctx.enabled}>
      {ctx.mode &&
        ctx.enabled &&
        !ctx.busy &&
        !ctx.draft &&
        ctx.tool !== null && (
          <div
            className="text-placement"
            style={{ zIndex: ctx.placing ? 300 : 0 }}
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
      {geometry &&
        objects.map((object) => (
          <TextObject
            key={object.id}
            ctx={ctx}
            object={object}
            layout={
              !isGraphic(object) && prepared.key === input
                ? (prepared.layouts.get(object.id) ?? null)
                : null
            }
            page={page}
            edit={geometry}
            scale={scale}
            order={orderById.get(object.id) ?? -1}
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
  page,
  edit,
  scale,
  selected,
  order,
}: {
  ctx: Editing;
  object: PageObject;
  layout: TextLayout | null;
  page: LogicalPage;
  edit: PageGeometryEdit;
  scale: number;
  selected: boolean;
  order: number;
}) {
  const [drag, setDrag] = useState<PageObject | null>(null);
  const dragRef = useRef<{
    object: PageObject;
    x: number;
    y: number;
    resize: boolean;
    endpoint?: 'start' | 'end';
    pointerId: number;
  } | null>(null);
  const previewFrame = useRef(0);
  const pointer = useRef<{
    clientX: number;
    clientY: number;
    shiftKey: boolean;
  } | null>(null);
  useEffect(() => () => cancelAnimationFrame(previewFrame.current), []);
  function stopPreview() {
    cancelAnimationFrame(previewFrame.current);
    previewFrame.current = 0;
    pointer.current = null;
    dragRef.current = null;
  }
  const pageId = page.id;
  const isDraft =
    ctx.draft?.id === object.id && ctx.selection?.pageId === pageId;
  const current = drag ?? object,
    matrix = textVisibleMatrix(current, edit),
    shape = isDraft
      ? (ctx.layout ??
        (!isGraphic(object) && page.addedText?.includes(object)
          ? layout
          : null))
      : layout;
  const interactive =
    ctx.mode && ctx.enabled && !ctx.busy && !ctx.draft && !ctx.graphicDraft;
  const commit = (pageId: string, value: PageObject): Promise<void> =>
    isGraphic(value)
      ? Promise.resolve(ctx.commitGraphic(pageId, value)).then(() => {})
      : ctx.commit(pageId, value);
  function projected({
    clientX,
    clientY,
    shiftKey,
  }: NonNullable<typeof pointer.current>): PageObject | null {
    const begin = dragRef.current;
    if (!begin) return null;
    const dx = (clientX - begin.x) / scale;
    const dy = (clientY - begin.y) / scale;
    if (dx === 0 && dy === 0) return null;
    const fixed = begin.endpoint || begin.resize;
    const inverse = invertMatrix(
      textVisibleMatrix(
        fixed ? begin.object : { ...begin.object, matrix: [1, 0, 0, 1, 0, 0] },
        edit,
      ),
    );
    const origin = transformPoint(inverse, [0, 0]);
    const point = transformPoint(inverse, [dx, dy]);
    const x = point[0] - origin[0];
    const y = point[1] - origin[1];
    if (
      begin.endpoint &&
      isGraphic(begin.object) &&
      begin.object.kind === 'shape'
    ) {
      const old = begin.object[begin.endpoint];
      return { ...begin.object, [begin.endpoint]: [old[0] + x, old[1] + y] };
    }
    if (begin.resize) {
      const width = Math.max(20, begin.object.width + x);
      const locked =
        shiftKey ||
        (isGraphic(begin.object) &&
          begin.object.kind === 'image' &&
          begin.object.aspectLocked);
      const height = locked
        ? (width * begin.object.height) / begin.object.width
        : Math.max(20, begin.object.height + y);
      const line =
        isGraphic(begin.object) &&
        begin.object.kind === 'shape' &&
        !['rectangle', 'ellipse'].includes(begin.object.shape)
          ? begin.object
          : null;
      return {
        ...begin.object,
        width,
        height,
        ...(line
          ? {
              start: [
                (line.start[0] * width) / line.width,
                (line.start[1] * height) / line.height,
              ] as const,
              end: [
                (line.end[0] * width) / line.width,
                (line.end[1] * height) / line.height,
              ] as const,
            }
          : {}),
      };
    }
    const [a, b, c, d, tx, ty] = begin.object.matrix;
    return { ...begin.object, matrix: [a, b, c, d, tx + x, ty + y] };
  }
  return (
    <div
      className="text-object"
      data-selected={selected && ctx.mode && ctx.enabled}
      data-editable={interactive}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={
        interactive
          ? isGraphic(object)
            ? object.kind === 'image'
              ? ctx.text.imageObject
              : ctx.text.shapeObject
            : `${ctx.text.object}: ${object.text.slice(0, 50)}`
          : undefined
      }
      data-kind={isGraphic(object) ? object.kind : 'text'}
      style={{
        zIndex: order + 1,
        width: Number.isFinite(current.width) ? current.width : 1,
        height: Math.max(
          Number.isFinite(current.height) ? current.height : 1,
          shape?.height ?? 0,
        ),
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
        if (interactive && !isGraphic(object)) ctx.begin(pageId, object);
      }}
      onPointerDown={(event) => {
        if (!interactive || event.button !== 0 || dragRef.current) return;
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
          ...(['start', 'end'].includes(
            (event.target as HTMLElement).dataset.endpoint ?? '',
          )
            ? {
                endpoint: (event.target as HTMLElement).dataset.endpoint as
                  'start' | 'end',
              }
            : {}),
        };
      }}
      onPointerMove={(event) => {
        if (dragRef.current?.pointerId !== event.pointerId) return;
        const { clientX, clientY, shiftKey } = event;
        pointer.current = { clientX, clientY, shiftKey };
        if (previewFrame.current) return;
        previewFrame.current = requestAnimationFrame(() => {
          previewFrame.current = 0;
          if (pointer.current) setDrag(projected(pointer.current));
        });
      }}
      onPointerUp={(event) => {
        if (dragRef.current?.pointerId !== event.pointerId) return;
        const next = projected(event);
        stopPreview();
        event.currentTarget.releasePointerCapture(event.pointerId);
        if (next) {
          setDrag(next);
          void commit(pageId, next).finally(() => setDrag(null));
        } else setDrag(null);
      }}
      onLostPointerCapture={(event) => {
        if (dragRef.current?.pointerId !== event.pointerId) return;
        stopPreview();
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
          stopPreview();
          setDrag(null);
          if (
            pointer !== undefined &&
            event.currentTarget.hasPointerCapture(pointer)
          )
            event.currentTarget.releasePointerCapture(pointer);
          ctx.select(null);
        } else if (event.key === 'Enter') {
          event.preventDefault();
          if (!isGraphic(object)) ctx.begin(pageId, object);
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
          void commit(pageId, {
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
      {isGraphic(current) ? (
        <GraphicPreview object={current} />
      ) : (
        <svg
          width={current.width}
          height={Math.max(current.height, shape?.height ?? 0)}
          aria-hidden="true"
          style={{ overflow: 'visible' }}
        >
          <path d={shape?.path ?? ''} fill={current.style.color} />
        </svg>
      )}
      {interactive &&
        selected &&
        isGraphic(current) &&
        current.kind === 'shape' &&
        !['rectangle', 'ellipse'].includes(current.shape) &&
        (['start', 'end'] as const).map((endpoint) => (
          <span
            key={endpoint}
            className="graphic-endpoint"
            data-endpoint={endpoint}
            style={{
              left: Number.isFinite(current[endpoint][0])
                ? current[endpoint][0]
                : 0,
              top: Number.isFinite(current[endpoint][1])
                ? current[endpoint][1]
                : 0,
            }}
            aria-hidden="true"
          />
        ))}
      {interactive && selected && (
        <span className="text-resize" data-resize="true" aria-hidden="true" />
      )}
    </div>
  );
}
