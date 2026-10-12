import { useRef } from 'react';
import type { PageMargins } from '@pdf/pdf-core';
import type { Messages } from '@pdf/i18n';
type Text = Messages['viewer']['management']['geometry'];
const emptyMargins: PageMargins = { top: 0, bottom: 0, left: 0, right: 0 };
export function CropHandles({
  width,
  height,
  margins,
  change,
  text,
  step,
}: {
  width: number;
  height: number;
  margins: PageMargins;
  change: (m: PageMargins) => void;
  text: Text;
  step: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; margins: PageMargins } | null>(
    null,
  );
  const safe = Object.values(margins).every(Number.isFinite)
    ? margins
    : emptyMargins;
  function adjust(
    horizontal: 'left' | 'right',
    vertical: 'top' | 'bottom',
    base: PageMargins,
    dx: number,
    dy: number,
  ) {
    const next = { ...base };
    // Pointer/keyboard handles are constrained to a positive rectangle; numeric inputs are never clamped.
    next[horizontal] = Math.max(
      0,
      Math.min(
        width -
          base[horizontal === 'left' ? 'right' : 'left'] -
          Math.min(1, width / 100),
        base[horizontal] + (horizontal === 'left' ? dx : -dx),
      ),
    );
    next[vertical] = Math.max(
      0,
      Math.min(
        height -
          base[vertical === 'top' ? 'bottom' : 'top'] -
          Math.min(1, height / 100),
        base[vertical] + (vertical === 'top' ? dy : -dy),
      ),
    );
    change(next);
  }
  return (
    <div className="crop-overlay" ref={ref}>
      <div
        className="crop-selection"
        style={{
          left: `${(safe.left / width) * 100}%`,
          right: `${(safe.right / width) * 100}%`,
          top: `${(safe.top / height) * 100}%`,
          bottom: `${(safe.bottom / height) * 100}%`,
        }}
      >
        {(
          [
            ['top', 'left'],
            ['top', 'right'],
            ['bottom', 'left'],
            ['bottom', 'right'],
          ] as const
        ).map(([vertical, horizontal]) => (
          <button
            type="button"
            className={`crop-handle ${vertical} ${horizontal}`}
            key={vertical + horizontal}
            aria-label={`${text.crop}: ${text[vertical]} ${text[horizontal]}`}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = {
                x: event.clientX,
                y: event.clientY,
                margins: safe,
              };
            }}
            onPointerMove={(event) => {
              if (
                !drag.current ||
                !event.currentTarget.hasPointerCapture(event.pointerId)
              )
                return;
              const rect = ref.current!.getBoundingClientRect();
              adjust(
                horizontal,
                vertical,
                drag.current.margins,
                ((event.clientX - drag.current.x) * width) / rect.width,
                ((event.clientY - drag.current.y) * height) / rect.height,
              );
            }}
            onPointerUp={() => {
              drag.current = null;
            }}
            onPointerCancel={() => {
              drag.current = null;
            }}
            onKeyDown={(event) => {
              if (
                !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(
                  event.key,
                )
              )
                return;
              event.preventDefault();
              const delta = step * (event.shiftKey ? 10 : 1);
              adjust(
                horizontal,
                vertical,
                safe,
                event.key === 'ArrowRight'
                  ? delta
                  : event.key === 'ArrowLeft'
                    ? -delta
                    : 0,
                event.key === 'ArrowDown'
                  ? delta
                  : event.key === 'ArrowUp'
                    ? -delta
                    : 0,
              );
            }}
          />
        ))}
      </div>
    </div>
  );
}
