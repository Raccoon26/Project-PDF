import type { ReactNode } from 'react';

export function ToolDisclosure({
  className,
  label,
  children,
}: {
  className: string;
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <details
      className={className}
      onKeyDown={(event) => {
        const disclosure = event.currentTarget;
        if (
          event.key !== 'Escape' ||
          event.nativeEvent.isComposing ||
          !disclosure.open
        )
          return;
        event.preventDefault();
        event.stopPropagation();
        disclosure.open = false;
        disclosure.querySelector('summary')?.focus();
      }}
    >
      <summary>{label}</summary>
      {children}
    </details>
  );
}
