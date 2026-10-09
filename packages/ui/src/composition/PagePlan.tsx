import { useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { CompositionController, CompositionSnapshot } from '@pdf/viewer';
import type { Messages } from '@pdf/i18n';
export function PagePlan({
  plan,
  controller,
  selected,
  setSelected,
  preview,
  text,
  disabled,
}: {
  plan: CompositionSnapshot;
  controller: CompositionController;
  selected: ReadonlySet<string>;
  setSelected: Dispatch<SetStateAction<ReadonlySet<string>>>;
  preview: (id: string) => void;
  text: Messages['composition'];
  disabled: boolean;
}) {
  const [top, setTop] = useState(0),
    [position, setPosition] = useState('1'),
    [dragId, setDragId] = useState<string | null>(null);
  const viewport = useRef<HTMLDivElement>(null),
    anchor = useRef<number | null>(null);
  const first = Math.min(
      Math.max(0, plan.pages.length - 1),
      Math.max(0, Math.floor(top / 48) - 2),
    ),
    last = Math.min(plan.pages.length, first + 12);
  const visible = Array.from({ length: last - first }, (_, i) => first + i);
  const dragIndex = plan.pages.findIndex((page) => page.id === dragId);
  // Keep the native drag source mounted while the virtual window auto-scrolls.
  if (dragIndex >= 0 && !visible.includes(dragIndex)) visible.push(dragIndex);
  const liveSelected = plan.pages
    .filter((page) => selected.has(page.id))
    .map((page) => page.id);
  const [deleting, setDeleting] = useState(false);
  function select(index: number, shift: boolean) {
    const id = plan.pages[index]!.id;
    const previousAnchor = anchor.current;
    setSelected((previous) => {
      const next = new Set(previous);
      if (shift && previousAnchor !== null) {
        for (
          let i = Math.min(index, previousAnchor);
          i <= Math.max(index, previousAnchor);
          i++
        ) {
          const page = plan.pages[i];
          if (page) next.add(page.id);
        }
      } else if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    anchor.current = index;
    preview(id);
  }
  return (
    <section aria-label={text.pages} className="composition-pages">
      <p role="status">
        {text.selected.replace('{count}', String(liveSelected.length))}
      </p>
      <div className="page-actions">
        <button
          disabled={disabled}
          onClick={() =>
            setSelected(new Set(plan.pages.map((page) => page.id)))
          }
        >
          {text.selectAll}
        </button>
        <button
          disabled={!liveSelected.length || disabled}
          onClick={() => setSelected(new Set())}
        >
          {text.clearSelection}
        </button>
      </div>
      <p>{text.moveHint}</p>
      <div
        className="composition-page-list"
        ref={viewport}
        onScroll={(event) => setTop(event.currentTarget.scrollTop)}
      >
        <div style={{ height: plan.pages.length * 48, position: 'relative' }}>
          {visible.map((index) => {
            const page = plan.pages[index]!,
              source = plan.sources.find(
                (source) => source.id === page.sourceId,
              )!;
            return (
              <div
                className="composition-page-row"
                key={page.id}
                style={{
                  position: 'absolute',
                  top: index * 48,
                  height: 48,
                  width: '100%',
                }}
                draggable={!disabled}
                onDragStart={(event) => {
                  setDragId(page.id);
                  event.dataTransfer.setData(
                    'application/pdfneko-pages',
                    JSON.stringify(
                      selected.has(page.id) ? liveSelected : [page.id],
                    ),
                  );
                  event.dataTransfer.effectAllowed = 'move';
                }}
                onDragEnd={() => setDragId(null)}
                onDragOver={(event) => {
                  if (
                    !event.dataTransfer.types.includes(
                      'application/pdfneko-pages',
                    ) ||
                    disabled
                  )
                    return;
                  event.preventDefault();
                  event.currentTarget.dataset.drop = 'before';
                  const view = viewport.current!,
                    rect = view.getBoundingClientRect();
                  if (event.clientY < rect.top + 50) view.scrollTop -= 48;
                  else if (event.clientY > rect.bottom - 50)
                    view.scrollTop += 48;
                }}
                onDragLeave={(event) => {
                  delete event.currentTarget.dataset.drop;
                }}
                onDrop={(event) => {
                  if (
                    disabled ||
                    !event.dataTransfer.types.includes(
                      'application/pdfneko-pages',
                    )
                  )
                    return;
                  event.preventDefault();
                  event.stopPropagation();
                  setDragId(null);
                  delete event.currentTarget.dataset.drop;
                  try {
                    const ids: unknown = JSON.parse(
                      event.dataTransfer.getData('application/pdfneko-pages'),
                    );
                    if (
                      Array.isArray(ids) &&
                      ids.every((id) => typeof id === 'string')
                    )
                      controller.reorderPages(ids, index);
                  } catch {
                    /* Invalid foreign drops never mutate the plan. */
                  }
                }}
              >
                <input
                  type="checkbox"
                  checked={selected.has(page.id)}
                  disabled={disabled}
                  aria-label={`${text.pages} ${index + 1}`}
                  onChange={() => {}}
                  onClick={(event) => select(index, event.shiftKey)}
                />
                <button disabled={disabled} onClick={() => preview(page.id)}>
                  <strong>{index + 1}</strong> {source.name} ·{' '}
                  {text.sourcePage.replace(
                    '{page}',
                    String(page.sourceIndex + 1),
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
      <form
        className="page-actions"
        onSubmit={(event) => {
          event.preventDefault();
          controller.reorderPages(liveSelected, Number(position) - 1);
        }}
      >
        <label>
          {text.moveBefore}{' '}
          <input
            type="number"
            min={1}
            max={plan.pages.length + 1}
            value={position}
            onChange={(event) => setPosition(event.target.value)}
            required
          />
        </label>
        <button disabled={!liveSelected.length || disabled}>{text.move}</button>
        <button
          type="button"
          disabled={!liveSelected.length || disabled}
          onClick={() => setDeleting(true)}
        >
          {text.removePages}
        </button>
      </form>
      {deleting && (
        <div role="group" aria-label={text.removeConfirm}>
          <p>{text.removeConfirm}</p>
          <button onClick={() => setDeleting(false)}>{text.cancel}</button>
          <button
            onClick={() => {
              controller.removePages(liveSelected);
              setSelected(new Set());
              anchor.current = null;
              setDeleting(false);
            }}
          >
            {text.removePages}
          </button>
        </div>
      )}
    </section>
  );
}
