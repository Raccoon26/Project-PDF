import {
  useContext,
  useLayoutEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  annotationBounds,
  annotationPolicy,
  inkCurves,
  invertMatrix,
  markupEdge,
  multiplyMatrices,
  pdfToVisible,
  transformPoint,
  type InkPoint,
  type LogicalPage,
  type PagePoint,
  type PdfAnnotation,
} from '@pdf/pdf-core';
import type { ViewerController } from '@pdf/viewer';
import { AnnotationContext } from './annotation-context';

const xy = ([x, y]: InkPoint) => `${x} ${y}`;
function inkPath(stroke: readonly InkPoint[]) {
  if (!stroke.length) return '';
  const first = stroke[0]!;
  const curves = inkCurves(stroke);
  if (!curves.length)
    return `M ${xy(first)} L ${first[0] + 0.000001} ${first[1]}`;
  return `M ${xy(first)} ${curves.map((c) => `C ${xy(c.c1)} ${xy(c.c2)} ${xy(c.end)}`).join(' ')}`;
}

function Painting({ value }: { value: PdfAnnotation }) {
  if (value.kind === 'Text') {
    const [x, y, right, top] = value.box;
    return (
      <g opacity={value.opacity}>
        <rect
          x={x}
          y={y}
          width={right - x}
          height={top - y}
          fill={value.color}
        />
        {[0.32, 0.5, 0.68].map((at) => (
          <line
            key={at}
            x1={x + (right - x) * 0.22}
            x2={x + (right - x) * 0.78}
            y1={y + (top - y) * at}
            y2={y + (top - y) * at}
            stroke="#30291e"
            strokeWidth={Math.min(right - x, top - y) / 12}
            strokeLinecap="round"
          />
        ))}
      </g>
    );
  }
  return (
    <g opacity={value.opacity} strokeLinecap="round" strokeLinejoin="round">
      {value.kind === 'Ink'
        ? value.strokes.map((stroke, index) => {
            const withPressure = stroke.some((p) => p[2] !== undefined);
            const curves = withPressure ? inkCurves(stroke) : [];
            return curves.length ? (
              <g key={index}>
                {curves.map((c, i) => (
                  <path
                    key={i}
                    d={`M ${xy(c.start)} C ${xy(c.c1)} ${xy(c.c2)} ${xy(c.end)}`}
                    fill="none"
                    stroke={value.color}
                    strokeWidth={value.width * (0.25 + c.pressure * 0.75)}
                  />
                ))}
              </g>
            ) : (
              <path
                key={index}
                d={inkPath(stroke)}
                fill="none"
                stroke={value.color}
                strokeWidth={
                  withPressure
                    ? value.width * (0.25 + (stroke[0]?.[2] ?? 0.5) * 0.75)
                    : value.width
                }
              />
            );
          })
        : value.quads.map((q, index) => {
            if (value.kind === 'Highlight')
              return (
                <polygon
                  key={index}
                  points={[q[0], q[1], q[3], q[2]]
                    .map((p) => p.join(','))
                    .join(' ')}
                  fill={value.color}
                />
              );
            const [a, b] = markupEdge(q, value.kind);
            return (
              <path
                key={index}
                d={`M ${xy(a)} L ${xy(b)}`}
                stroke={value.color}
                strokeWidth={value.width}
              />
            );
          })}
    </g>
  );
}

type ActiveStroke = {
  pointer: number;
  points: InkPoint[];
  host: SVGSVGElement;
  pen: boolean;
};
export function AnnotationPage({
  controller,
  page,
  scale,
}: {
  controller: ViewerController;
  page: LogicalPage;
  scale: number;
}) {
  const editor = useContext(AnnotationContext);
  const values = controller.editor.annotations(page);
  const mode = editor?.mode;
  const surface = useRef<SVGSVGElement>(null);
  const draft = useRef<SVGPathElement>(null);
  const frame = useRef(0);
  const active = useRef<ActiveStroke>(null);
  useLayoutEffect(() => {
    const clear = () => {
      const stroke = active.current;
      active.current = null;
      if (stroke?.host.hasPointerCapture(stroke.pointer))
        stroke.host.releasePointerCapture(stroke.pointer);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      draft.current?.removeAttribute('d');
    };
    const viewport = surface.current?.closest('.pdf-viewport');
    if (mode === 'ink' || mode === 'note' || mode === 'move')
      viewport?.addEventListener('scroll', clear, { passive: true });
    return () => {
      viewport?.removeEventListener('scroll', clear);
      clear();
    };
  }, [mode, page.id, page.edit, page.rotation, scale, editor?.revision]);
  if (!editor || (!mode && !page.annotations?.length)) return null;
  let matrix;
  try {
    const geometry = controller.editor.geometry(page);
    matrix = multiplyMatrices(
      [scale, 0, 0, scale, 0, 0],
      multiplyMatrices(pdfToVisible(geometry.geometry), geometry.transform),
    );
  } catch {
    return null;
  }
  const inverse = invertMatrix(matrix);
  const unitsPerPixel = Math.hypot(inverse[0], inverse[1]);
  const physicalUnit = unitsPerPixel * scale;
  const draw = mode === 'ink' || mode === 'note' || mode === 'move';
  const changes = new Set(page.annotations?.map((a) => a.id));
  const point = (event: PointerEvent, host: SVGSVGElement): PagePoint => {
    const bounds = host.getBoundingClientRect();
    return transformPoint(inverse, [
      Math.max(0, Math.min(bounds.width, event.clientX - bounds.left)),
      Math.max(0, Math.min(bounds.height, event.clientY - bounds.top)),
    ]);
  };
  function sample(event: PointerEvent, stroke: ActiveStroke, last = false) {
    const p = point(event, stroke.host);
    const tail = stroke.points.at(-1);
    if (
      !last &&
      tail &&
      Math.hypot(p[0] - tail[0], p[1] - tail[1]) < unitsPerPixel * 0.55
    )
      return;
    const sample: InkPoint =
      stroke.pen && event.pressure > 0 ? [p[0], p[1], event.pressure] : p;
    if (stroke.points.length < annotationPolicy.maxInkPoints)
      stroke.points.push(sample);
    else if (last) stroke.points[stroke.points.length - 1] = sample;
  }
  function cancel() {
    active.current = null;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    draft.current?.removeAttribute('d');
  }
  function onDown(event: ReactPointerEvent<SVGSVGElement>) {
    if (
      !editor ||
      !draw ||
      event.button !== 0 ||
      !event.isPrimary ||
      active.current
    )
      return;
    event.preventDefault();
    const host = event.currentTarget;
    host.focus({ preventScroll: true });
    host.setPointerCapture(event.pointerId);
    const stroke = {
      pointer: event.pointerId,
      points: [],
      host,
      pen: event.pointerType === 'pen',
    };
    active.current = stroke;
    sample(event.nativeEvent, stroke);
  }
  function onMove(event: ReactPointerEvent<SVGSVGElement>) {
    const stroke = active.current;
    if (!stroke || stroke.pointer !== event.pointerId || mode !== 'ink') return;
    for (const sampleEvent of (
      event.nativeEvent.getCoalescedEvents?.() ?? []
    ).slice(-32))
      sample(sampleEvent, stroke);
    sample(event.nativeEvent, stroke);
    if (!frame.current)
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        draft.current?.setAttribute('d', inkPath(stroke.points));
      });
  }
  function onUp(event: ReactPointerEvent<SVGSVGElement>) {
    const stroke = active.current;
    if (!editor || !stroke || stroke.pointer !== event.pointerId) return;
    cancel();
    if (mode === 'ink') {
      if (stroke.points.length > 1) sample(event.nativeEvent, stroke, true);
      const id = crypto.randomUUID();
      editor.add(page.id, {
        id,
        kind: 'Ink',
        strokes: [stroke.points],
        color: editor.color,
        width: editor.width * physicalUnit,
        opacity: editor.opacity,
      });
    } else if (mode === 'note' || mode === 'move') {
      const [x, y] = point(event.nativeEvent, stroke.host);
      if (mode === 'move') editor.move(page.id, x, y);
      else {
        const bounds = stroke.host.getBoundingClientRect();
        const size = Math.min(
          18 * physicalUnit,
          bounds.width * unitsPerPixel,
          bounds.height * unitsPerPixel,
        );
        const d = size / 2;
        const id = crypto.randomUUID();
        if (
          editor.add(page.id, {
            id,
            kind: 'Text',
            contents: '',
            box: [x - d, y - d, x + d, y + d],
            color: editor.color,
            width: physicalUnit,
            opacity: editor.opacity,
          })
        )
          editor.selectMode('select');
      }
    }
  }
  return (
    <svg
      ref={surface}
      className="annotation-surface"
      data-annotation-mode={mode ?? 'view'}
      role={draw ? 'group' : undefined}
      aria-label={draw ? editor.text[mode] : undefined}
      tabIndex={draw ? 0 : undefined}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          cancel();
          editor.clear();
          editor.selectMode('select');
        }
        if (event.key === 'Delete' && mode === 'select') {
          event.stopPropagation();
          editor.remove();
        }
      }}
    >
      <g transform={`matrix(${matrix.join(' ')})`}>
        {values.map((a) => {
          const [x, y, right, top] = annotationBounds(a);
          const selected =
            editor.selection?.pageId === page.id &&
            editor.selection.id === a.id;
          const hit = mode === 'select';
          return (
            <g
              key={a.id}
              data-annotation={a.id}
              className="annotation-mark"
              role={hit ? 'button' : undefined}
              aria-label={hit ? editor.text[a.kind] : undefined}
              aria-pressed={hit ? selected : undefined}
              tabIndex={hit ? 0 : undefined}
              onClick={hit ? () => editor.pick(page.id, a.id) : undefined}
              onKeyDown={
                hit
                  ? (event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        editor.pick(page.id, a.id);
                      }
                    }
                  : undefined
              }
            >
              {(!a.source || changes.has(a.id)) && <Painting value={a} />}
              {hit && a.kind === 'Ink'
                ? a.strokes.map((s, i) => (
                    <path
                      key={i}
                      d={inkPath(s)}
                      className="annotation-hit"
                      fill="none"
                      stroke="transparent"
                      strokeWidth={Math.max(8 * unitsPerPixel, a.width)}
                      strokeLinecap="round"
                    />
                  ))
                : hit && a.kind !== 'Text' && a.kind !== 'Ink'
                  ? a.quads.map((q, i) => (
                      <polygon
                        key={i}
                        className="annotation-hit"
                        points={[q[0], q[1], q[3], q[2]]
                          .map((p) => p.join(','))
                          .join(' ')}
                        fill="transparent"
                      />
                    ))
                  : hit && (
                      <rect
                        className="annotation-hit"
                        x={x}
                        y={y}
                        width={right - x}
                        height={top - y}
                        fill="transparent"
                      />
                    )}
              {selected && (
                <rect
                  className="annotation-selection"
                  x={x}
                  y={y}
                  width={right - x}
                  height={top - y}
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </g>
          );
        })}
        {mode === 'ink' && (
          <path
            ref={draft}
            fill="none"
            stroke={editor.color}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={editor.width * physicalUnit}
            opacity={editor.opacity}
          />
        )}
      </g>
    </svg>
  );
}
