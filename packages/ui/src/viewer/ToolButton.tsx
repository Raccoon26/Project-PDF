import type { ComponentPropsWithRef } from 'react';

const paths = {
  open: 'M3 17V6a1 1 0 0 1 1-1h5l2 2h5a1 1 0 0 1 1 1v2M3 17l2.3-6h13.4l-2.4 6H3',
  close: 'm6 6 8 8m0-8-8 8',
  sidebar: 'M3 4h14v12H3zM7 4v12',
  first: 'M6 5v10m8-9-4 4 4 4',
  previous: 'm12 6-4 4 4 4',
  next: 'm8 6 4 4-4 4',
  last: 'M14 5v10M6 6l4 4-4 4',
  minus: 'M5 10h10',
  plus: 'M5 10h10m-5-5v10',
  search: 'M13.5 13.5 17 17m-2.8-7.6a4.8 4.8 0 1 1-9.6 0 4.8 4.8 0 0 1 9.6 0Z',
  ocr: 'M3 7V3h4m6 0h4v4m0 6v4h-4m-6 0H3v-4m4-6h6m-6 3h6m-6 3h4',
  save: 'M4 3h10l3 3v11H3V3zm2 0v5h7V3M6 17v-5h8v5',
  undo: 'm7 5-4 4 4 4m-4-4h9a4 4 0 0 1 4 4v2',
  redo: 'm13 5 4 4-4 4m4-4H8a4 4 0 0 0-4 4v2',
} as const;

export function ToolButton({
  icon,
  label,
  iconOnly = false,
  className,
  ...props
}: ComponentPropsWithRef<'button'> & {
  icon: keyof typeof paths;
  label: string;
  iconOnly?: boolean;
}) {
  return (
    <button
      type="button"
      {...props}
      className={['tool-button', iconOnly ? 'icon-button' : '', className]
        .filter(Boolean)
        .join(' ')}
      {...(iconOnly ? { 'aria-label': label, title: label } : {})}
    >
      <svg
        className="tool-glyph"
        aria-hidden="true"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={paths[icon]} />
      </svg>
      {props['aria-busy'] === true && (
        <span className="tool-progress" aria-hidden="true" />
      )}
      <span className={iconOnly ? 'sr-only' : 'tool-label'}>{label}</span>
    </button>
  );
}
