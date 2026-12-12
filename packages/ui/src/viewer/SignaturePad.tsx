import { useRef, useState, type PointerEvent } from 'react';
import {
  fitSignatureInk,
  signatureInkPointLimit,
  type InkPoint,
  type SignatureInk,
} from '@pdf/pdf-core';
import { InkStrokes, inkStrokePath } from './InkStrokes';
import type { SignatureCopy } from './decoration-context';

const padWidth = 600;
const padHeight = 240;
export function SignaturePad({
  ink,
  text,
  change,
}: {
  ink?: SignatureInk | undefined;
  text: SignatureCopy;
  change(ink?: SignatureInk): void;
}) {
  const [penColor, setColor] = useState(ink?.color ?? '#18243a');
  const [penWidth, setWidth] = useState(ink?.penWidth ?? 4);
  const [strokes, setStrokes] = useState<SignatureInk['strokes']>(
    () => ink?.strokes ?? [],
  );
  const [undone, setUndone] = useState<SignatureInk['strokes']>([]);
  const active = useRef<{ id: number; points: InkPoint[] } | null>(null);
  const path = useRef<SVGPathElement>(null);
  const [invalid, setInvalid] = useState(false);
  const used = strokes.reduce((sum, stroke) => sum + stroke.length, 0);
  function publish(
    next: SignatureInk['strokes'],
    color = penColor,
    width = penWidth,
  ) {
    setStrokes(next);
    try {
      change(fitSignatureInk(next, color, width));
      setInvalid(false);
    } catch {
      change();
      setInvalid(next.length > 0);
    }
  }
  function sample(event: PointerEvent<SVGSVGElement>, last = false) {
    const current = active.current;
    if (!current || current.id !== event.pointerId) return;
    const area = event.currentTarget.getBoundingClientRect();
    if (!area.width || !area.height) return;
    const events = event.nativeEvent.getCoalescedEvents?.();
    for (const value of events?.length ? events : [event.nativeEvent]) {
      const x = Math.max(
        0,
        Math.min(
          padWidth,
          ((value.clientX - area.left) * padWidth) / area.width,
        ),
      );
      const y = Math.max(
        0,
        Math.min(
          padHeight,
          ((value.clientY - area.top) * padHeight) / area.height,
        ),
      );
      const previous = current.points.at(-1);
      if (
        previous &&
        !last &&
        Math.hypot(x - previous[0], y - previous[1]) < 1.2
      )
        continue;
      const point: InkPoint =
        value.pointerType === 'pen' && value.pressure > 0
          ? [x, y, value.pressure]
          : [x, y];
      if (used + current.points.length < signatureInkPointLimit)
        current.points.push(point);
      else if (current.points.length > 1)
        current.points[current.points.length - 1] = point;
    }
    path.current?.setAttribute('d', inkStrokePath(current.points));
  }
  function finish(event: PointerEvent<SVGSVGElement>, commit: boolean) {
    if (active.current?.id !== event.pointerId) return;
    if (commit) sample(event, true);
    const points = active.current.points;
    active.current = null;
    path.current?.removeAttribute('d');
    if (commit && points.length) {
      setUndone([]);
      publish([...strokes, points]);
    }
  }
  return (
    <div className="signature-pad">
      <svg
        role="img"
        aria-label={text.draw}
        width="100%"
        viewBox={`0 0 ${padWidth} ${padHeight}`}
        preserveAspectRatio="none"
        onPointerDown={(event) => {
          if (
            !event.isPrimary ||
            event.button !== 0 ||
            used >= signatureInkPointLimit ||
            strokes.length >= 64
          )
            return;
          event.currentTarget.setPointerCapture(event.pointerId);
          active.current = { id: event.pointerId, points: [] };
          sample(event);
        }}
        onPointerMove={(event) => sample(event)}
        onPointerUp={(event) => finish(event, true)}
        onPointerCancel={(event) => finish(event, false)}
        onLostPointerCapture={(event) => finish(event, false)}
      >
        <InkStrokes strokes={strokes} color={penColor} width={penWidth} />
        <path
          ref={path}
          fill="none"
          stroke={penColor}
          strokeWidth={penWidth}
          strokeLinecap="round"
        />
      </svg>
      <div className="navigation-coordinates">
        <label>
          {text.penColor}
          <input
            type="color"
            value={penColor}
            onChange={(event) => {
              const color = event.currentTarget.value;
              setColor(color);
              publish(strokes, color);
            }}
          />
        </label>
        <label>
          {text.penWidth}
          <input
            type="range"
            min={1}
            max={12}
            value={penWidth}
            onChange={(event) => {
              const width = event.currentTarget.valueAsNumber;
              setWidth(width);
              publish(strokes, penColor, width);
            }}
          />
        </label>
      </div>
      <div className="navigation-tabs">
        <button
          type="button"
          disabled={!strokes.length}
          onClick={() => {
            setUndone([strokes.at(-1)!, ...undone]);
            publish(strokes.slice(0, -1));
          }}
        >
          {text.undoStroke}
        </button>
        <button
          type="button"
          disabled={!undone.length}
          onClick={() => {
            publish([...strokes, undone[0]!]);
            setUndone(undone.slice(1));
          }}
        >
          {text.redoStroke}
        </button>
        <button
          type="button"
          disabled={!strokes.length}
          onClick={() => {
            publish([]);
            setUndone([]);
          }}
        >
          {text.clearInk}
        </button>
      </div>
      {invalid && <p role="status">{text.emptyInk}</p>}
    </div>
  );
}
