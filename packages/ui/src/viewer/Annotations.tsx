import {
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  annotationBounds,
  annotationKinds,
  annotationPolicy,
  markupKinds,
  invertMatrix,
  multiplyMatrices,
  pdfToVisible,
  transformBox,
  visibleBox,
  type AnnotationKind,
  type MarkupKind,
  type PageBox,
  type PdfAnnotation,
} from '@pdf/pdf-core';
import type { EditorState, ViewerController } from '@pdf/viewer';
import { EditingContext } from './text-editing-context';
import {
  AnnotationContext,
  type AnnotationCopy,
  type AnnotationMode,
  type SelectedAnnotation,
} from './annotation-context';
import { selectedTextQuads } from './annotation-selection';

const presets = ['#ffdb38', '#f06595', '#40c057', '#339af0', '#212529'];
const listPageSize = 64;
export function AnnotationProvider({
  children,
  controller,
  edit,
  enabled,
  text,
  onDraft,
}: {
  children: ReactNode;
  controller: ViewerController;
  edit: EditorState;
  enabled: boolean;
  text: AnnotationCopy;
  onDraft(value: boolean): void;
}) {
  const objects = useContext(EditingContext);
  const [panel, setPanel] = useState(false);
  const [tool, setTool] = useState<AnnotationMode>('select');
  const [selection, setSelection] = useState<SelectedAnnotation | null>(null);
  const [error, setError] = useState('');
  const [color, setColor] = useState(presets[0]!);
  const [opacity, setOpacity] = useState(0.65);
  const [width, setWidth] = useState(3);
  const [draft, setDraft] = useState<PdfAnnotation | null>(null);
  const [pageFilter, setPageFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState<AnnotationKind | ''>('');
  const [listPage, setListPage] = useState(0);
  const host = useRef<HTMLDivElement>(null);
  const selectedPage =
    selection && edit.pages.find((page) => page.id === selection.pageId);
  const selected =
    selectedPage &&
    controller.editor
      .annotations(selectedPage)
      .find((a) => a.id === selection.id);
  const mode =
    enabled && panel && !objects?.mode && !objects?.busy ? tool : null;
  const list = useMemo(() => {
    if (!panel) return [];
    return edit.pages.flatMap((page, index) =>
      pageFilter && Number(pageFilter) !== index + 1
        ? []
        : controller.editor
            .annotations(page)
            .flatMap((a) =>
              typeFilter && a.kind !== typeFilter
                ? []
                : [{ a, pageId: page.id, index }],
            ),
    );
  }, [panel, typeFilter, pageFilter, edit.pages, controller]);
  const commit = useCallback(
    (pageId: string, id: string, value: PdfAnnotation | null) => {
      try {
        controller.editor.changeAnnotation(pageId, id, value);
        setError('');
        return true;
      } catch {
        setError(text.limit);
        return false;
      }
    },
    [controller, text.limit],
  );
  function protectDraft() {
    if (!draft) return true;
    setError(text.applyOrCancel);
    return false;
  }
  function pick(pageId: string, id: string) {
    if (!protectDraft()) return;
    setSelection({ pageId, id });
    setError('');
  }
  function remove() {
    if (
      selection &&
      selected &&
      !selected.source?.locked &&
      protectDraft() &&
      commit(selection.pageId, selection.id, null)
    )
      setSelection(null);
  }
  function selectMode(value: AnnotationMode) {
    if (!protectDraft()) return;
    setPanel(true);
    objects?.setMode(false);
    setTool(value);
    setError('');
  }
  function add(pageId: string, value: PdfAnnotation) {
    if (!protectDraft() || !commit(pageId, value.id, value)) return false;
    setSelection({ pageId, id: value.id });
    return true;
  }
  function applyMarkup(kind: MarkupKind) {
    if (!protectDraft() || !host.current) return;
    const workspace = host.current.closest<HTMLElement>('.viewer')!;
    const selection = window.getSelection();
    try {
      const result = selectedTextQuads(selection, workspace, (index) => {
        const page = edit.pages[index]!;
        const geometry = controller.editor.geometry(page);
        const element = workspace.querySelector<HTMLElement>(
          `.pdf-page[data-page="${index + 1}"]`,
        )!;
        const scale = Number(element.dataset.pageScale);
        return invertMatrix(
          multiplyMatrices(
            [scale, 0, 0, scale, 0, 0],
            multiplyMatrices(
              pdfToVisible(geometry.geometry),
              geometry.transform,
            ),
          ),
        );
      });
      if (typeof result === 'string') {
        setError(text[result]);
        return;
      }
      const id = crypto.randomUUID();
      if (
        add(edit.pages[result.page]!.id, {
          id,
          kind,
          quads: result.quads,
          color,
          opacity,
          width: Math.min(1.25, width),
        })
      ) {
        selection?.removeAllRanges();
        setTool('select');
      }
    } catch {
      setError(text.invalid);
    }
  }
  function move(pageId: string, x: number, y: number) {
    if (
      !selection ||
      selection.pageId !== pageId ||
      !selected ||
      selected.source?.locked ||
      (selected.kind !== 'Text' && selected.kind !== 'Ink')
    )
      return;
    const [left, bottom, right, top] = annotationBounds(selected);
    if (!selectedPage) return;
    const { geometry, transform } = controller.editor.geometry(selectedPage);
    const [x0, y0, x1, y1] = transformBox(
      invertMatrix(transform),
      visibleBox(geometry),
    );
    const clamp = (n: number, low: number, high: number) =>
      low <= high ? Math.min(high, Math.max(low, n)) : (low + high) / 2;
    const dx = clamp(x - (left + right) / 2, x0 - left, x1 - right);
    const dy = clamp(y - (bottom + top) / 2, y0 - bottom, y1 - top);
    const a: PdfAnnotation =
      selected.kind === 'Text'
        ? {
            ...selected,
            box: [left + dx, bottom + dy, right + dx, top + dy] as PageBox,
          }
        : {
            ...selected,
            strokes: selected.strokes.map((stroke) =>
              stroke.map(([x, y, pressure]) =>
                pressure === undefined
                  ? [x + dx, y + dy]
                  : [x + dx, y + dy, pressure],
              ),
            ),
          };
    if (commit(pageId, selected.id, a)) setTool('select');
  }
  function updateDraft(value: PdfAnnotation) {
    setDraft(value);
    onDraft(true);
  }
  function clearDraft() {
    setDraft(null);
    onDraft(false);
  }
  function close() {
    if (!panel || !protectDraft()) return;
    setPanel(false);
    setSelection(null);
    setError('');
  }
  const boundedPage = Math.min(
    listPage,
    Math.max(0, Math.ceil(list.length / listPageSize) - 1),
  );
  const view = selected && (draft ?? selected);
  const toggle = (
    <button
      type="button"
      aria-pressed={panel}
      disabled={!enabled && !panel}
      onClick={() => {
        if (panel) close();
        else selectMode('select');
      }}
    >
      {text.open}
    </button>
  );
  const inspector = panel && (!objects?.mode || !!draft) && (
    <section
      ref={host}
      className="annotation-panel text-tools"
      aria-label={text.open}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
          event.stopPropagation();
          if (draft) clearDraft();
          else if (selection) setSelection(null);
          else setPanel(false);
        }
      }}
    >
      <div className="text-tool-actions" role="group" aria-label={text.open}>
        {markupKinds.map((kind) => (
          <button
            type="button"
            key={kind}
            disabled={!mode}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => applyMarkup(kind)}
          >
            {text[kind]}
          </button>
        ))}
        {(['select', 'markup', 'ink', 'note'] as const).map((kind) => (
          <button
            type="button"
            key={kind}
            disabled={!enabled}
            aria-pressed={mode === kind}
            onClick={() => selectMode(kind)}
          >
            {text[kind]}
          </button>
        ))}
      </div>
      <div className="text-inspector" role="group" aria-label={text.defaults}>
        <label>
          {text.color}
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
        </label>
        <div
          role="group"
          aria-label={text.presets}
          className="annotation-presets"
        >
          {presets.map((value, i) => (
            <button
              type="button"
              key={value}
              aria-label={text.presetNames[i]}
              aria-pressed={color === value}
              style={{ backgroundColor: value }}
              onClick={() => setColor(value)}
            />
          ))}
          {selection && (
            <button
              type="button"
              disabled={!!draft}
              onClick={() => setSelection(null)}
            >
              {text.clear}
            </button>
          )}
        </div>
        {tool === 'ink' && (
          <label>
            {text.width}
            <input
              type="number"
              min={0.5}
              max={32}
              step={0.5}
              value={width}
              onChange={(e) => {
                if (e.target.validity.valid && e.target.value)
                  setWidth(Number(e.target.value));
              }}
            />
          </label>
        )}
        <label>
          {text.opacity}
          <input
            type="range"
            min={0}
            max={100}
            value={opacity * 100}
            onChange={(e) => setOpacity(Number(e.target.value) / 100)}
          />
        </label>
      </div>
      {view && selection && (
        <form
          className="text-inspector"
          aria-label={text.properties}
          onSubmit={(event) => {
            event.preventDefault();
            if (draft && commit(selection.pageId, selection.id, draft))
              clearDraft();
          }}
        >
          <strong>{text[view.kind]}</strong>
          {view.kind === 'Text' && (
            <label className="text-content-label">
              {text.contents}
              <textarea
                aria-label={text.contents}
                value={view.contents}
                maxLength={annotationPolicy.maxNote}
                readOnly={view.source?.locked || !enabled}
                onChange={(e) =>
                  updateDraft({ ...view, contents: e.target.value })
                }
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) e.stopPropagation();
                }}
              />
            </label>
          )}
          {view.source?.locked ? (
            <span>{text.readOnly}</span>
          ) : (
            <>
              <label>
                {text.color}
                <input
                  type="color"
                  value={view.color}
                  disabled={!enabled}
                  onChange={(e) =>
                    updateDraft({ ...view, color: e.target.value })
                  }
                />
              </label>
              <label>
                {text.opacity}
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={view.opacity * 100}
                  disabled={!enabled}
                  onChange={(e) =>
                    updateDraft({
                      ...view,
                      opacity: Number(e.target.value) / 100,
                    })
                  }
                />
              </label>
              {view.kind !== 'Highlight' && view.kind !== 'Text' && (
                <label>
                  {text.width}
                  <input
                    type="number"
                    min={0.01}
                    max={14400}
                    step="any"
                    value={view.width}
                    disabled={!enabled}
                    onChange={(e) => {
                      if (e.target.validity.valid && e.target.value)
                        updateDraft({
                          ...view,
                          width: Number(e.target.value),
                        });
                    }}
                  />
                </label>
              )}
              {(view.kind === 'Text' || view.kind === 'Ink') && (
                <button
                  type="button"
                  disabled={!enabled || !!draft}
                  aria-pressed={mode === 'move'}
                  onClick={() => selectMode('move')}
                >
                  {text.move}
                </button>
              )}
              <button
                type="button"
                disabled={!enabled || !!draft}
                onClick={remove}
              >
                {text.remove}
              </button>
              <button type="submit" disabled={!enabled || !draft}>
                {text.apply}
              </button>
              {draft && (
                <button type="button" onClick={clearDraft}>
                  {text.cancel}
                </button>
              )}
            </>
          )}
        </form>
      )}
      {mode === 'move' && <p role="status">{text.moveHint}</p>}
      {error && <p role="alert">{error}</p>}
      <div className="text-inspector" role="group" aria-label={text.list}>
        <label>
          {text.page}
          <input
            type="number"
            min={1}
            max={edit.pages.length}
            value={pageFilter}
            onChange={(e) => {
              setPageFilter(e.target.value);
              setListPage(0);
            }}
          />
        </label>
        <label>
          {text.type}
          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as AnnotationKind | '');
              setListPage(0);
            }}
          >
            <option value="">{text.all}</option>
            {annotationKinds.map((kind) => (
              <option key={kind} value={kind}>
                {text[kind]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {list.length ? (
        <ul className="annotation-list" aria-label={text.list}>
          {list
            .slice(boundedPage * listPageSize, (boundedPage + 1) * listPageSize)
            .map(({ a, index, pageId }) => (
              <li key={`${pageId}-${a.id}`}>
                <button
                  type="button"
                  aria-pressed={
                    selection?.id === a.id && selection.pageId === pageId
                  }
                  onClick={() => {
                    if (!protectDraft()) return;
                    selectMode('select');
                    pick(pageId, a.id);
                    controller.navigate(index + 1);
                    requestAnimationFrame(() => {
                      const target = workspaceAnnotation(
                        host.current?.closest('.viewer'),
                        index,
                        a.id,
                      );
                      target?.scrollIntoView({
                        block: 'nearest',
                        inline: 'nearest',
                      });
                    });
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="annotation-color"
                    style={{ backgroundColor: a.color }}
                  />
                  {text.page} {index + 1} · {text[a.kind]}
                  {a.kind === 'Text' && a.contents && (
                    <span className="annotation-excerpt">
                      {a.contents.slice(0, 90)}
                    </span>
                  )}
                </button>
              </li>
            ))}
        </ul>
      ) : (
        <p>{text.empty}</p>
      )}
      {list.length > listPageSize && (
        <div className="text-tool-actions">
          <button
            type="button"
            disabled={boundedPage === 0}
            onClick={() => setListPage(boundedPage - 1)}
          >
            {text.previous}
          </button>
          <button
            type="button"
            disabled={(boundedPage + 1) * listPageSize >= list.length}
            onClick={() => setListPage(boundedPage + 1)}
          >
            {text.next}
          </button>
        </div>
      )}
    </section>
  );
  return (
    <AnnotationContext.Provider
      value={{
        text,
        mode,
        selection,
        color,
        opacity,
        width,
        toggle,
        inspector,
        revision: controller.getSnapshot().currentPage,
        pick,
        remove,
        add,
        move,
        selectMode,
        close,
        clear: () => {
          if (protectDraft()) setSelection(null);
        },
        error: (key) => setError(text[key]),
      }}
    >
      {children}
    </AnnotationContext.Provider>
  );
}

function workspaceAnnotation(
  workspace: HTMLElement | null | undefined,
  index: number,
  id: string,
) {
  return workspace?.querySelector(
    `.pdf-page[data-page="${index + 1}"] [data-annotation="${CSS.escape(id)}"]`,
  );
}
