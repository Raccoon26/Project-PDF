import { useRef } from 'react';

export function DockDivider({
  edge,
  label,
  width,
  min,
  max,
  onWidth,
}: {
  edge: 'start' | 'end';
  label: string;
  width: number;
  min: number;
  max: number;
  onWidth: (width: number) => void;
}) {
  const drag = useRef<{ x: number; width: number; pointer: number } | null>(
    null,
  );
  const direction = edge === 'start' ? 1 : -1;
  const clamp = (width: number) => Math.min(max, Math.max(min, width));
  return (
    <div
      className="dock-divider"
      data-edge={edge}
      role="separator"
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={width}
      tabIndex={0}
      onKeyDown={(event) => {
        const key = event.key;
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return;
        event.preventDefault();
        event.stopPropagation();
        onWidth(
          key === 'Home'
            ? min
            : key === 'End'
              ? max
              : clamp(width + direction * (key === 'ArrowLeft' ? -12 : 12)),
        );
      }}
      onPointerDown={(event) => {
        if (event.button !== 0 || drag.current) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, width, pointer: event.pointerId };
      }}
      onPointerMove={(event) => {
        const active = drag.current;
        if (active?.pointer !== event.pointerId) return;
        const preview = clamp(
          active.width + direction * (event.clientX - active.x),
        );
        event.currentTarget.style.transform = `translateX(${direction * (preview - active.width)}px)`;
      }}
      onPointerUp={(event) => {
        const active = drag.current;
        if (active?.pointer !== event.pointerId) return;
        onWidth(clamp(active.width + direction * (event.clientX - active.x)));
      }}
      onLostPointerCapture={(event) => {
        drag.current = null;
        event.currentTarget.style.transform = '';
      }}
    />
  );
}
