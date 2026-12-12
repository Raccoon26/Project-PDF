import {
  createContext,
  useContext,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import {
  httpLink,
  displayPageLabels,
  invertMatrix,
  multiplyMatrices,
  pdfToVisible,
  pageLabel,
  transformPoint,
  type LogicalPage,
  type PageBox,
  type PageLabelRule,
  type NavigationTarget,
  type PdfLink,
  type PdfBookmark,
  type NamedDestination,
  type PagePoint,
  type PageMatrix,
} from '@pdf/pdf-core';
import type { EditorState, ViewerController } from '@pdf/viewer';
import { EditingContext } from './text-editing-context';
import { AnnotationContext } from './annotation-context';
import { selectedTextQuads } from './annotation-selection';
import {
  LabelFields,
  TargetFields,
  pageTarget,
  type NavigationCopy,
} from './NavigationFields';

type Section = 'links' | 'bookmarks' | 'destinations' | 'labels';
type Draft =
  | { kind: 'link'; pageId: string; value: PdfLink }
  | { kind: 'bookmark'; value: PdfBookmark }
  | { kind: 'destination'; original: string | null; value: NamedDestination }
  | { kind: 'label'; original: string | null; value: PageLabelRule };
const listSize = 50;
const unitPoint = (matrix: PageMatrix, scale: number): PageMatrix =>
  multiplyMatrices([scale, 0, 0, scale, 0, 0], matrix);
const bounds = (a: PagePoint, b: PagePoint): PageBox => [
  Math.min(a[0], b[0]),
  Math.min(a[1], b[1]),
  Math.max(a[0], b[0]),
  Math.max(a[1], b[1]),
];
const initialLink = (rect: PageBox, quads?: readonly number[]): PdfLink => ({
  id: `new-${crypto.randomUUID()}`,
  rect,
  ...(quads ? { quads } : {}),
  target: { kind: 'url', url: '' },
  width: 0,
  color: [0, 0.3, 0.7],
  highlight: 'I',
});
function colorValue(color: readonly number[]): string {
  return (
    '#' +
    color
      .map((value) =>
        Math.round(value * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
function colorParts(value: string): readonly [number, number, number] {
  return [1, 3, 5].map(
    (start) => Number.parseInt(value.slice(start, start + 2), 16) / 255,
  ) as [number, number, number];
}
function geometry(controller: ViewerController, page: LogicalPage): PageMatrix {
  const current = controller.editor.geometry(page);
  return multiplyMatrices(pdfToVisible(current.geometry), current.transform);
}
function namedTarget(
  controller: ViewerController,
  link: PdfLink,
): NavigationTarget | undefined {
  const target = link.target;
  return target?.kind === 'named' && !link.modified
    ? { ...target, name: controller.editor.originalName(target.name) }
    : target;
}

interface NavigationView {
  readonly controller: ViewerController;
  readonly text: NavigationCopy;
  readonly edit: EditorState;
  readonly usable: boolean;
  readonly editing: boolean;
  readonly section: Section | null;
  readonly draft: Draft | null;
  readonly drawing: boolean;
  readonly error: string;
  readonly currentPage: number;
  readonly labels: readonly string[];
  open(section: Section | null): void;
  setDraft(draft: Draft | null): void;
  setDrawing(value: boolean): void;
  report(message: string): void;
  follow(target: NavigationTarget | undefined): void;
}
export const NavigationContext = createContext<NavigationView | null>(null);

export function NavigationProvider({
  controller,
  text,
  edit,
  usable,
  enabled,
  currentPage,
  openUrl,
  onDraft,
  children,
}: {
  controller: ViewerController;
  text: NavigationCopy;
  edit: EditorState;
  usable: boolean;
  enabled: boolean;
  currentPage: number;
  openUrl: (url: string) => void | Promise<void>;
  onDraft: (value: boolean) => void;
  children: ReactNode;
}) {
  const [section, setSection] = useState<Section | null>(null);
  const [draft, setDraftState] = useState<Draft | null>(null);
  const [drawing, setDrawState] = useState(false);
  const [error, report] = useState('');
  const objects = useContext(EditingContext);
  const annotations = useContext(AnnotationContext);
  const anotherToolActive = !!objects?.mode || !!annotations?.mode;
  const editing = enabled && !anotherToolActive;
  const rules = controller.editor.labelRules();
  const labels = useMemo(() => {
    try {
      return displayPageLabels(edit.pages, rules);
    } catch {
      return [];
    }
  }, [edit.pages, rules]);
  function setDraft(value: Draft | null) {
    setDraftState(value);
    setDrawState(false);
    report('');
    onDraft(!!value);
  }
  function setDrawing(value: boolean) {
    setDrawState(value);
    setDraftState(null);
    report('');
    onDraft(value);
  }
  function open(value: Section | null) {
    if (objects?.mode && enabled) objects.setMode(false);
    setSection(value);
    setDraft(null);
  }
  function follow(target: NavigationTarget | undefined) {
    report('');
    if (!target) {
      report(text.unsupported);
      return;
    }
    if (target.kind === 'url') {
      const url = httpLink(target.url);
      if (!url) {
        report(text.blocked);
        return;
      }
      try {
        void Promise.resolve(openUrl(url)).catch(() => report(text.blocked));
      } catch {
        report(text.blocked);
      }
      return;
    }
    const destination =
      target.kind === 'named'
        ? controller.editor
            .destinations()
            .find((item) => item.name === target.name)?.target
        : target;
    const index = destination
      ? edit.pages.findIndex((item) => item.id === destination.pageId)
      : -1;
    if (!destination || index < 0) {
      report(text.missing);
      return;
    }
    const page = edit.pages[index]!;
    const matrix = geometry(controller, page);
    const original = invertMatrix(matrix);
    const [edgeX, edgeY] = transformPoint(original, [0, 0]);
    const [x, y, scale] = destination.values;
    let at: PagePoint | null = null;
    switch (destination.mode) {
      case 'Fit':
      case 'FitB':
        controller.setZoom({ kind: 'page' });
        break;
      case 'FitH':
      case 'FitBH':
        controller.setZoom({ kind: 'width' });
        if (x != null) at = transformPoint(matrix, [edgeX, x]);
        break;
      case 'XYZ':
        if (scale && scale > 0) controller.setZoom({ kind: 'manual', scale });
        if (x != null || y != null)
          at = transformPoint(matrix, [x ?? edgeX, y ?? edgeY]);
        break;
      default:
        report(text.unsupported);
        return;
    }
    controller.navigate(index + 1, at);
  }
  return (
    <NavigationContext.Provider
      value={{
        controller,
        text,
        edit,
        usable,
        editing,
        section: anotherToolActive ? null : section,
        draft,
        drawing,
        error,
        currentPage,
        labels,
        open,
        setDraft,
        setDrawing,
        report,
        follow,
      }}
    >
      {children}
    </NavigationContext.Provider>
  );
}

export function usePageLabels(): readonly string[] {
  return useContext(NavigationContext)?.labels ?? [];
}
export function NavigationPageLabel({ page }: { page: number }) {
  const nav = useContext(NavigationContext);
  const label = nav?.labels[page - 1];
  return nav && label !== undefined && label !== String(page) ? (
    <span aria-label={nav.text.label}>
      <bdi>{label}</bdi>
    </span>
  ) : null;
}
export function NavigationToggle() {
  const nav = useContext(NavigationContext);
  if (!nav) return null;
  return (
    <button
      type="button"
      aria-expanded={nav.section !== null}
      title={nav.usable ? undefined : nav.text.fallback}
      disabled={!nav.usable || (!nav.section && !nav.editing)}
      onClick={() => nav.open(nav.section ? null : 'links')}
    >
      {nav.text.panel}
    </button>
  );
}
export function NavigationStatus() {
  const nav = useContext(NavigationContext);
  return nav?.error && !nav.section ? <p role="alert">{nav.error}</p> : null;
}

/** Overlay is mounted only with the existing virtual page. The canvas remains the document renderer. */
export function LinkPage({
  page,
  scale,
}: {
  page: LogicalPage;
  scale: number;
}) {
  const nav = useContext(NavigationContext);
  const objects = useContext(EditingContext);
  const annotations = useContext(AnnotationContext);
  const gesture = useRef<{ id: number; from: PagePoint } | null>(null);
  const [region, setRegion] = useState<PageBox | null>(null);
  if (!nav?.usable) return null;
  const links = nav.controller.editor.links(page);
  const drawing = nav.section === 'links' && nav.drawing && nav.editing;
  const editing = nav.section === 'links' && nav.editing;
  const reading = !nav.section && !objects?.mode && !annotations?.mode;
  if ((!links.length || (!editing && !reading)) && !drawing) return null;
  const matrix = unitPoint(geometry(nav.controller, page), scale);
  const position = (rect: PageBox) => {
    // The pointer draft and legacy link bounds can have zero area before a drag grows them.
    const points = [
      transformPoint(matrix, [rect[0], rect[1]]),
      transformPoint(matrix, [rect[0], rect[3]]),
      transformPoint(matrix, [rect[2], rect[1]]),
      transformPoint(matrix, [rect[2], rect[3]]),
    ];
    const left = Math.min(...points.map(([x]) => x));
    const top = Math.min(...points.map(([, y]) => y));
    const right = Math.max(...points.map(([x]) => x));
    const bottom = Math.max(...points.map(([, y]) => y));
    return { left, top, width: right - left, height: bottom - top };
  };
  const point = (event: PointerEvent<HTMLDivElement>): PagePoint => {
    const host = event.currentTarget.getBoundingClientRect();
    return transformPoint(invertMatrix(matrix), [
      Math.max(0, Math.min(host.width, event.clientX - host.left)),
      Math.max(0, Math.min(host.height, event.clientY - host.top)),
    ]);
  };
  const pick = (value: PdfLink) =>
    nav.setDraft({
      kind: 'link',
      pageId: page.id,
      value: {
        ...value,
        ...(namedTarget(nav.controller, value)
          ? { target: namedTarget(nav.controller, value)! }
          : {}),
      },
    });
  return (
    <div
      className="pdf-links"
      data-drawing={drawing || undefined}
      onPointerDown={
        drawing
          ? (event) => {
              if (event.button !== 0 || !event.isPrimary) return;
              event.preventDefault();
              event.currentTarget.setPointerCapture(event.pointerId);
              const from = point(event);
              gesture.current = { id: event.pointerId, from };
              setRegion(bounds(from, from));
            }
          : undefined
      }
      onPointerMove={
        drawing
          ? (event) => {
              if (gesture.current?.id === event.pointerId)
                setRegion(bounds(gesture.current.from, point(event)));
            }
          : undefined
      }
      onPointerUp={
        drawing
          ? (event) => {
              if (gesture.current?.id !== event.pointerId) return;
              const rect = bounds(gesture.current.from, point(event));
              gesture.current = null;
              setRegion(null);
              if (rect[2] - rect[0] >= 1 && rect[3] - rect[1] >= 1)
                pick(initialLink(rect));
            }
          : undefined
      }
      onPointerCancel={() => {
        gesture.current = null;
        setRegion(null);
      }}
    >
      {!drawing &&
        links.map((link) => {
          const target = namedTarget(nav.controller, link);
          const safe =
            target && (target.kind !== 'url' || !!httpLink(target.url));
          const title =
            target?.kind === 'url'
              ? target.url
              : target?.kind === 'named'
                ? target.name
                : nav.text.open;
          const selected =
            nav.draft?.kind === 'link' &&
            nav.draft.pageId === page.id &&
            nav.draft.value.id === link.id;
          const style = {
            ...position(link.rect),
            borderColor: colorValue(link.color),
            borderWidth: Math.max(0, link.width * scale),
          };
          return editing || safe ? (
            <button
              key={link.id}
              type="button"
              className="pdf-link-region"
              data-selected={selected || undefined}
              style={style}
              title={title}
              aria-label={editing ? nav.text.edit + ' ' + title : title}
              onClick={() => {
                if (editing) pick(link);
                else nav.follow(target);
              }}
            />
          ) : null;
        })}
      {drawing && region && (
        <span className="pdf-link-draft" style={position(region)} />
      )}
    </div>
  );
}

export function NavigationPanel() {
  const nav = useContext(NavigationContext);
  return nav?.section && nav.usable ? (
    <Panel key={nav.section} nav={nav} section={nav.section} />
  ) : null;
}

function Panel({ nav, section }: { nav: NavigationView; section: Section }) {
  const { text, controller, draft, edit, currentPage } = nav;
  const editor = controller.editor;
  const current = edit.pages[currentPage - 1]!;
  const panel = useRef<HTMLElement>(null);
  const [windowIndex, setWindowIndex] = useState(0);
  const [bookmark, setBookmark] = useState<string | null>(null);
  const bookmarks = editor.bookmarks();
  const names = editor.destinations();
  const labels = editor.labelRules();
  const links = editor.links(current);
  const blocked = !nav.editing;
  const bookmarkChildren = new Map<string | null, PdfBookmark[]>();
  for (const item of bookmarks) {
    const siblings = bookmarkChildren.get(item.parent) ?? [];
    siblings.push(item);
    bookmarkChildren.set(item.parent, siblings);
  }
  const visibleBookmarks: PdfBookmark[] = [];
  const depth = new Map<string, number>();
  function collect(parent: string | null, level: number) {
    for (const item of bookmarkChildren.get(parent) ?? []) {
      visibleBookmarks.push(item);
      depth.set(item.id, level);
      if (item.expanded) collect(item.id, level + 1);
    }
  }
  if (section === 'bookmarks') collect(null, 0);
  const items =
    section === 'links'
      ? links
      : section === 'bookmarks'
        ? visibleBookmarks
        : section === 'destinations'
          ? names
          : labels;
  const offset =
    Math.min(
      windowIndex,
      Math.max(0, Math.floor((items.length - 1) / listSize)),
    ) * listSize;
  const slice = <T,>(values: readonly T[]) =>
    values.slice(offset, offset + listSize);
  const number = (id: string) =>
    edit.pages.findIndex((page) => page.id === id) + 1;
  const description = (target: NavigationTarget | undefined): string => {
    if (!target) return text.unsupported;
    if (target.kind === 'url') return target.url;
    if (target.kind === 'named') return target.name;
    const page = number(target.pageId);
    if (!page) return text.missing;
    const mode =
      target.mode === 'Fit' || target.mode === 'FitB'
        ? text.fit
        : target.mode === 'FitH' || target.mode === 'FitBH'
          ? text.width
          : target.mode === 'XYZ'
            ? text.position
            : text.unsupported;
    return `${text.page} ${page} · ${mode}`;
  };
  function run(action: () => void) {
    nav.report('');
    try {
      action();
    } catch {
      nav.report(text.invalid);
    }
  }
  function addBookmark(parent: string | null) {
    nav.setDraft({
      kind: 'bookmark',
      value: {
        id: `new-${crypto.randomUUID()}`,
        parent,
        title: '',
        target: pageTarget(current.id),
        expanded: true,
      },
    });
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || blocked) return;
    run(() => {
      if (draft.kind === 'link')
        editor.changeLink(draft.pageId, draft.value.id, draft.value);
      if (draft.kind === 'destination')
        editor.changeDestination(draft.original, draft.value);
      if (draft.kind === 'label')
        editor.changeLabelRules([
          ...labels.filter((rule) => rule.pageId !== draft.original),
          draft.value,
        ]);
      if (draft.kind === 'bookmark') {
        const existing = bookmarks.some((item) => item.id === draft.value.id);
        editor.changeBookmarks(
          existing
            ? bookmarks.map((item) =>
                item.id === draft.value.id ? draft.value : item,
              )
            : [...bookmarks, draft.value],
        );
        setBookmark(draft.value.id);
      }
      nav.setDraft(null);
    });
  }
  function linkSelection() {
    const workspace = panel.current?.closest<HTMLElement>('.document-layout');
    if (!workspace) return;
    const result = selectedTextQuads(
      window.getSelection(),
      workspace,
      (index) => {
        const scale = Number(
          workspace.querySelector<HTMLElement>(`[data-page="${index + 1}"]`)
            ?.dataset.pageScale,
        );
        return invertMatrix(
          unitPoint(geometry(controller, edit.pages[index]!), scale),
        );
      },
    );
    if (typeof result === 'string') {
      nav.report(text.selectionHint);
      return;
    }
    const points = result.quads.flat(1);
    const xs = points.map((point) => point[0]),
      ys = points.map((point) => point[1]);
    nav.setDraft({
      kind: 'link',
      pageId: edit.pages[result.page]!.id,
      value: initialLink(
        [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
        points.flat(),
      ),
    });
    window.getSelection()?.removeAllRanges();
  }
  const selected = bookmarks.find((item) => item.id === bookmark);
  function moveBookmark(
    id: string,
    move: 'up' | 'down' | 'indent' | 'outdent',
    drop?: string,
  ) {
    const node = bookmarks.find((item) => item.id === id);
    if (!node) return;
    const siblings = bookmarks.filter((item) => item.parent === node.parent);
    const before = siblings[siblings.findIndex((item) => item.id === id) - 1];
    const after = siblings[siblings.findIndex((item) => item.id === id) + 1];
    const tree = new Map<string | null, PdfBookmark[]>();
    for (const item of bookmarks) {
      const group = tree.get(item.parent) ?? [];
      if (item.id !== id) group.push(item);
      tree.set(item.parent, group);
    }
    const parent = bookmarks.find((item) => item.id === node.parent);
    const newParent =
      drop ??
      (move === 'indent'
        ? before?.id
        : move === 'outdent'
          ? parent?.parent
          : node.parent);
    if (newParent === undefined || newParent === id) return;
    const branch = tree.get(newParent) ?? [];
    const anchor =
      move === 'up'
        ? before
        : move === 'down'
          ? after
          : move === 'outdent'
            ? parent
            : undefined;
    if ((move === 'up' || move === 'down') && !anchor && !drop) return;
    const position = anchor
      ? branch.findIndex((item) => item.id === anchor.id) +
        (move === 'up' ? 0 : 1)
      : branch.length;
    branch.splice(position, 0, { ...node, parent: newParent });
    tree.set(newParent, branch);
    const next: PdfBookmark[] = [];
    const visit = (parentId: string | null) => {
      for (const item of tree.get(parentId) ?? []) {
        next.push(item);
        visit(item.id);
      }
    };
    visit(null);
    if (next.length !== bookmarks.length) {
      nav.report(text.invalid);
      return;
    }
    run(() => editor.changeBookmarks(next));
  }
  function targetFields(
    target: NavigationTarget,
    types: readonly NavigationTarget['kind'][],
    change: (value: NavigationTarget) => void,
  ) {
    return (
      <TargetFields
        text={text}
        target={target}
        pages={edit.pages}
        currentPage={current.id}
        names={names}
        types={types}
        onChange={change}
        pageTop={(id) => {
          const page = edit.pages.find((item) => item.id === id);
          if (!page) return [0, 0];
          return transformPoint(
            invertMatrix(geometry(controller, page)),
            [0, 0],
          );
        }}
      />
    );
  }
  return (
    <aside ref={panel} className="navigation-tools" aria-label={text.panel}>
      <div className="navigation-tabs">
        {(['links', 'bookmarks', 'destinations', 'labels'] as const).map(
          (item) => (
            <button
              type="button"
              key={item}
              disabled={!!draft || nav.drawing}
              aria-pressed={item === section}
              onClick={() => nav.open(item)}
            >
              {text[item]}
            </button>
          ),
        )}
        <button
          type="button"
          aria-label={text.close}
          onClick={() => nav.open(null)}
        >
          ×
        </button>
      </div>
      {nav.error && <p role="alert">{nav.error}</p>}
      {section === 'links' && (
        <>
          <p>
            {text.pageLinks} · {currentPage}
          </p>
          <button
            type="button"
            disabled={blocked || !!draft}
            onClick={() => nav.setDrawing(!nav.drawing)}
          >
            {nav.drawing ? text.cancel : text.draw}
          </button>
          <button
            type="button"
            disabled={blocked || !!draft || nav.drawing}
            onMouseDown={(event) => event.preventDefault()}
            onClick={linkSelection}
          >
            {text.selection}
          </button>
          {nav.drawing && <p role="status">{text.drawHint}</p>}
          {slice(links).map((link) => {
            const target = namedTarget(controller, link);
            return (
              <div className="navigation-row" key={link.id}>
                <bdi>{description(target)}</bdi>
                {target?.kind === 'url' && !httpLink(target.url) && (
                  <span>{text.unsupported}</span>
                )}
                <button
                  type="button"
                  disabled={blocked || !!draft || nav.drawing}
                  onClick={() =>
                    nav.setDraft({
                      kind: 'link',
                      pageId: current.id,
                      value: { ...link, ...(target ? { target } : {}) },
                    })
                  }
                >
                  {text.edit}
                </button>
              </div>
            );
          })}
        </>
      )}
      {section === 'bookmarks' && (
        <>
          <button
            type="button"
            disabled={blocked || !!draft}
            onClick={() => addBookmark(null)}
          >
            {text.add}
          </button>
          {selected && !draft && (
            <div className="navigation-tabs">
              <button
                type="button"
                disabled={blocked}
                onClick={() => addBookmark(selected.id)}
              >
                {text.add} · {selected.title}
              </button>
              {(['up', 'down', 'indent', 'outdent'] as const).map(
                (direction) => (
                  <button
                    key={direction}
                    type="button"
                    disabled={blocked}
                    onClick={() => moveBookmark(selected.id, direction)}
                  >
                    {text[direction]}
                  </button>
                ),
              )}
            </div>
          )}
          {slice(visibleBookmarks).map((item) => (
            <div
              className="navigation-row"
              key={item.id}
              style={{
                paddingInlineStart: Math.min(8, depth.get(item.id) ?? 0) * 10,
              }}
              draggable={!blocked && !draft}
              onDragStart={(event) => {
                event.dataTransfer.setData(
                  'application/x-pdfneko-bookmark',
                  item.id,
                );
                event.dataTransfer.effectAllowed = 'move';
              }}
              onDragOver={(event) => {
                if (
                  !blocked &&
                  !draft &&
                  event.dataTransfer.types.includes(
                    'application/x-pdfneko-bookmark',
                  )
                )
                  event.preventDefault();
              }}
              onDrop={(event) => {
                if (blocked || draft) return;
                const id = event.dataTransfer.getData(
                  'application/x-pdfneko-bookmark',
                );
                if (id) {
                  event.preventDefault();
                  moveBookmark(id, 'indent', item.id);
                }
              }}
            >
              {bookmarkChildren.has(item.id) && (
                <button
                  type="button"
                  aria-expanded={item.expanded}
                  aria-label={item.expanded ? text.collapse : text.expand}
                  disabled={blocked || !!draft}
                  onClick={() =>
                    run(() =>
                      editor.changeBookmarks(
                        bookmarks.map((entry) =>
                          entry.id === item.id
                            ? { ...entry, expanded: !entry.expanded }
                            : entry,
                        ),
                      ),
                    )
                  }
                >
                  {item.expanded ? '▾' : '▸'}
                </button>
              )}
              <button
                type="button"
                title={description(item.target)}
                aria-pressed={bookmark === item.id}
                onClick={() => {
                  setBookmark(item.id);
                  if (item.target) nav.follow(item.target);
                }}
              >
                <bdi>{item.title}</bdi>
              </button>
              <button
                type="button"
                disabled={blocked || !!draft}
                onClick={() => {
                  setBookmark(item.id);
                  nav.setDraft({ kind: 'bookmark', value: item });
                }}
              >
                {text.edit}
              </button>
            </div>
          ))}
        </>
      )}
      {section === 'destinations' && (
        <>
          <button
            type="button"
            disabled={blocked || !!draft}
            onClick={() =>
              nav.setDraft({
                kind: 'destination',
                original: null,
                value: { name: '', target: pageTarget(current.id) },
              })
            }
          >
            {text.add}
          </button>
          {slice(names).map((item) => (
            <div key={item.name} className="navigation-row">
              <button
                type="button"
                title={description(item.target)}
                onClick={() => nav.follow(item.target)}
              >
                <bdi>{item.name}</bdi>
              </button>
              <button
                type="button"
                disabled={blocked || !!draft}
                onClick={() =>
                  nav.setDraft({
                    kind: 'destination',
                    original: item.name,
                    value: item,
                  })
                }
              >
                {text.edit}
              </button>
            </div>
          ))}
        </>
      )}
      {section === 'labels' && (
        <>
          <button
            type="button"
            disabled={blocked || !!draft}
            onClick={() =>
              nav.setDraft({
                kind: 'label',
                original: null,
                value: { pageId: current.id, style: 'D', prefix: '', start: 1 },
              })
            }
          >
            {text.add}
          </button>
          <button
            type="button"
            disabled={blocked || !!draft || !labels.length}
            onClick={() => run(() => editor.changeLabelRules([]))}
          >
            {text.reset}
          </button>
          {slice(labels).map((item) => (
            <div key={item.pageId} className="navigation-row">
              <span>
                {text.page} {number(item.pageId) || text.missing} ·{' '}
                <bdi>{pageLabel(item)}</bdi>
              </span>
              <button
                type="button"
                disabled={blocked || !!draft}
                onClick={() =>
                  nav.setDraft({
                    kind: 'label',
                    original: item.pageId,
                    value: item,
                  })
                }
              >
                {text.edit}
              </button>
            </div>
          ))}
        </>
      )}
      {items.length === 0 && !draft && <p>{text.empty}</p>}
      {items.length > listSize && (
        <div className="navigation-tabs">
          <button
            type="button"
            disabled={offset === 0}
            onClick={() => setWindowIndex(offset / listSize - 1)}
          >
            {text.previous}
          </button>
          <button
            type="button"
            disabled={offset + listSize >= items.length}
            onClick={() => setWindowIndex(offset / listSize + 1)}
          >
            {text.next}
          </button>
        </div>
      )}
      {draft && (
        <form
          className="navigation-form"
          onSubmit={submit}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
              event.stopPropagation();
              nav.setDraft(null);
            }
          }}
        >
          {draft.kind === 'link' && (
            <>
              {targetFields(
                draft.value.target ?? pageTarget(current.id),
                ['url', 'page', 'named'],
                (target) =>
                  nav.setDraft({ ...draft, value: { ...draft.value, target } }),
              )}
              <fieldset>
                <legend>{text.region}</legend>
                <div className="navigation-coordinates">
                  {[
                    draft.value.rect[0],
                    draft.value.rect[1],
                    draft.value.rect[2] - draft.value.rect[0],
                    draft.value.rect[3] - draft.value.rect[1],
                  ].map((v, index, coords) => (
                    <label key={index}>
                      {[text.x, text.y, text.regionWidth, text.height][index]}
                      <input
                        type="number"
                        step="any"
                        required
                        value={Number.isNaN(v) ? '' : Number(v.toFixed(4))}
                        onChange={(event) => {
                          const number = event.currentTarget.valueAsNumber;
                          const next = coords.map((coord, i) =>
                            i === index ? number : coord,
                          );
                          const value = { ...draft.value };
                          delete value.quads;
                          nav.setDraft({
                            ...draft,
                            value: {
                              ...value,
                              rect: [
                                next[0]!,
                                next[1]!,
                                next[0]! + next[2]!,
                                next[1]! + next[3]!,
                              ],
                            },
                          });
                        }}
                      />
                    </label>
                  ))}
                </div>
              </fieldset>
              <label>
                {text.border}
                <input
                  type="number"
                  min={0}
                  max={20}
                  step="any"
                  required
                  value={
                    Number.isNaN(draft.value.width) ? '' : draft.value.width
                  }
                  onChange={(event) =>
                    nav.setDraft({
                      ...draft,
                      value: {
                        ...draft.value,
                        width: event.currentTarget.valueAsNumber,
                      },
                    })
                  }
                />
              </label>
              <label>
                {text.color}
                <input
                  type="color"
                  value={colorValue(draft.value.color)}
                  onChange={(event) =>
                    nav.setDraft({
                      ...draft,
                      value: {
                        ...draft.value,
                        color: colorParts(event.currentTarget.value),
                      },
                    })
                  }
                />
              </label>
              <label>
                {text.highlight}
                <select
                  value={draft.value.highlight}
                  onChange={(event) =>
                    nav.setDraft({
                      ...draft,
                      value: {
                        ...draft.value,
                        highlight: event.currentTarget
                          .value as PdfLink['highlight'],
                      },
                    })
                  }
                >
                  {(['N', 'I', 'O', 'P'] as const).map((value, index) => (
                    <option key={value} value={value}>
                      {[text.none, text.invert, text.outline, text.push][index]}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {draft.kind === 'bookmark' && (
            <>
              <label>
                {text.title}
                <input
                  required
                  maxLength={512}
                  value={draft.value.title}
                  onChange={(event) =>
                    nav.setDraft({
                      ...draft,
                      value: {
                        ...draft.value,
                        title: event.currentTarget.value,
                      },
                    })
                  }
                />
              </label>
              {targetFields(
                draft.value.target ?? pageTarget(current.id),
                ['page', 'named'],
                (target) =>
                  nav.setDraft({ ...draft, value: { ...draft.value, target } }),
              )}
              <label>
                {text.color}
                <input
                  type="color"
                  value={colorValue(draft.value.color ?? [0, 0, 0])}
                  onChange={(event) =>
                    nav.setDraft({
                      ...draft,
                      value: {
                        ...draft.value,
                        color: colorParts(event.currentTarget.value),
                      },
                    })
                  }
                />
              </label>
              {([1, 2] as const).map((flag) => (
                <label key={flag}>
                  <input
                    type="checkbox"
                    checked={!!((draft.value.flags ?? 0) & flag)}
                    onChange={() =>
                      nav.setDraft({
                        ...draft,
                        value: {
                          ...draft.value,
                          flags: (draft.value.flags ?? 0) ^ flag,
                        },
                      })
                    }
                  />
                  {flag === 1 ? text.italic : text.bold}
                </label>
              ))}
              <label>
                <input
                  type="checkbox"
                  checked={draft.value.expanded}
                  onChange={() =>
                    nav.setDraft({
                      ...draft,
                      value: {
                        ...draft.value,
                        expanded: !draft.value.expanded,
                      },
                    })
                  }
                />
                {text.expand}
              </label>
            </>
          )}
          {draft.kind === 'destination' && (
            <>
              <label>
                {text.name}
                <input
                  required
                  maxLength={512}
                  value={draft.value.name}
                  onChange={(event) =>
                    nav.setDraft({
                      ...draft,
                      value: {
                        ...draft.value,
                        name: event.currentTarget.value,
                      },
                    })
                  }
                />
              </label>
              {targetFields(draft.value.target, ['page'], (target) => {
                if (target.kind === 'page')
                  nav.setDraft({ ...draft, value: { ...draft.value, target } });
              })}
            </>
          )}
          {draft.kind === 'label' && (
            <LabelFields
              text={text}
              value={draft.value}
              pages={edit.pages}
              onChange={(value) => nav.setDraft({ ...draft, value })}
            />
          )}
          <div className="navigation-tabs">
            <button type="submit" disabled={blocked}>
              {text.apply}
            </button>
            <button type="button" onClick={() => nav.setDraft(null)}>
              {text.cancel}
            </button>
            {((draft.kind === 'link' &&
              editor
                .links(
                  edit.pages.find((page) => page.id === draft.pageId) ??
                    current,
                )
                .some((item) => item.id === draft.value.id)) ||
              (draft.kind === 'bookmark' &&
                bookmarks.some((item) => item.id === draft.value.id)) ||
              (draft.kind === 'destination' && draft.original !== null) ||
              (draft.kind === 'label' && draft.original !== null)) && (
              <button
                type="button"
                disabled={blocked}
                onClick={() =>
                  run(() => {
                    if (draft.kind === 'link')
                      editor.changeLink(draft.pageId, draft.value.id, null);
                    if (draft.kind === 'bookmark')
                      editor.changeBookmarks(
                        bookmarks.flatMap((item) =>
                          item.id === draft.value.id
                            ? []
                            : [
                                item.parent === draft.value.id
                                  ? { ...item, parent: draft.value.parent }
                                  : item,
                              ],
                        ),
                      );
                    if (
                      draft.kind === 'destination' &&
                      !editor.changeDestination(draft.original, null)
                    ) {
                      nav.report(text.used);
                      return;
                    }
                    if (draft.kind === 'label')
                      editor.changeLabelRules(
                        labels.filter((item) => item.pageId !== draft.original),
                      );
                    nav.setDraft(null);
                  })
                }
              >
                {draft.kind === 'bookmark' &&
                bookmarks.some((item) => item.parent === draft.value.id)
                  ? text.promote
                  : text.remove}
              </button>
            )}
          </div>
        </form>
      )}
    </aside>
  );
}
