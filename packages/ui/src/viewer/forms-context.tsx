import {
  createContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Messages } from '@pdf/i18n';
import {
  applyFormPlan,
  defaultFormStyle,
  invertMatrix,
  multiplyMatrices,
  pdfToVisible,
  transformBox,
  visibleSize,
  type EditableFormKind,
  type FormChange,
  type FormValue,
  type PdfFormField,
  type PdfSaveTarget,
  type FormWidget,
  type PageBox,
} from '@pdf/pdf-core';
import type { EditorState, ViewerController } from '@pdf/viewer';

type Mode = 'fill' | 'design';
export type FormSelection = { field: string; widget: string };
export type FormPlacement = { kind: EditableFormKind } | { radio: string };
type FormsText = Messages['viewer']['forms'];
type PageField = { field: PdfFormField; widget: FormWidget; flat: boolean };
type Alignment = 'left' | 'top' | 'distribute';

interface FormsState {
  text: FormsText;
  open: boolean;
  interactive: boolean;
  mode: Mode;
  setMode(value: Mode): void;
  hasHiddenWidgets: boolean;
  showHiddenWidgets: boolean;
  setShowHiddenWidgets(value: boolean): void;
  widgetVisible(widget: FormWidget): boolean;
  selected: FormSelection | null;
  focus: FormSelection | null;
  clearFocus(): void;
  nextInput(): void;
  selection: readonly FormSelection[];
  select(value: FormSelection | null, extend?: boolean): void;
  placing: FormPlacement | null;
  place(value: FormPlacement | null): void;
  fields: readonly PdfFormField[];
  byPage: ReadonlyMap<number, readonly PageField[]>;
  status: 'ready' | 'xfa' | 'invalid' | 'protected' | 'actions';
  currentPage: number;
  pageCount: number;
  canPlace: boolean;
  canMoveWidget: boolean;
  pageForWidget(widget: FormWidget): number | undefined;
  error: boolean;
  jump(widget: FormWidget): void;
  saveData(bytes: Uint8Array<ArrayBuffer>): Promise<void>;
  change(changes: readonly FormChange[]): boolean;
  setField(field: PdfFormField): boolean;
  setValue(id: string, value: FormValue): boolean;
  duplicate(field: PdfFormField): void;
  moveWidget(field: PdfFormField, widget: FormWidget): void;
  insert(page: number, box: PageBox): void;
  insertCentered(kind: EditableFormKind): void;
  align(action: Alignment): void;
  alignmentCount: number;
}

export const FormsContext = createContext<FormsState | null>(null);

export function FormsProvider({
  controller,
  edit,
  open,
  ready,
  canMoveWidget,
  currentPage,
  generation,
  text,
  saveTarget,
  children,
}: {
  controller: ViewerController;
  edit: EditorState;
  open: boolean;
  ready: boolean;
  canMoveWidget: boolean;
  currentPage: number;
  generation: number;
  text: FormsText;
  saveTarget: PdfSaveTarget;
  children: ReactNode;
}) {
  const source = controller.editor.formInspection();
  const interactive = ready && controller.editor.canEditForms();
  const [mode, setMode] = useState<Mode>('fill');
  const [showHiddenWidgets, setShowHiddenWidgets] = useState(false);
  const [selection, setSelection] = useState<readonly FormSelection[]>([]);
  const [focus, setFocus] = useState<FormSelection | null>(null);
  const selected = selection.at(-1) ?? null;
  const [placing, place] = useState<FormPlacement | null>(null);
  const [error, setError] = useState(false);
  const serial = useRef(0);
  const allFields = useMemo(
    () => applyFormPlan(source?.fields ?? [], edit.forms),
    [source, edit.forms],
  );
  const reveal = open && mode === 'design' && showHiddenWidgets;
  const widgetVisible = useMemo(
    () => (widget: FormWidget) => !widget.layerHidden || reveal,
    [reveal],
  );
  const fields = useMemo(() => {
    const visible = allFields.filter(
      (field) => !field.widgets.length || field.widgets.some(widgetVisible),
    );
    return visible.length === allFields.length ? allFields : visible;
  }, [allFields, widgetVisible]);
  const hasHiddenWidgets = useMemo(
    () =>
      allFields.some((field) =>
        field.widgets.some((widget) => widget.layerHidden),
      ),
    [allFields],
  );
  const pageForWidget = useMemo(() => {
    const sourcePages = new Map<number, number>();
    const logicalPages = new Map<string, number>();
    edit.pages.forEach((page, index) => {
      logicalPages.set(page.id, index);
      if (page.kind === 'source' && page.formReplica === undefined)
        sourcePages.set(page.sourceIndex, index);
    });
    return (widget: FormWidget) =>
      widget.pageId
        ? logicalPages.get(widget.pageId)
        : sourcePages.get(widget.pageIndex);
  }, [edit.pages]);
  const canPlace = edit.pages[currentPage - 1];
  const byPage = useMemo(() => {
    const index = new Map<number, PageField[]>();
    const changed = new Set(edit.forms.map(({ id }) => id));
    const add = (field: PdfFormField, flat: boolean) => {
      for (const widget of field.widgets) {
        if (!widgetVisible(widget)) continue;
        const instance = pageForWidget(widget);
        if (instance === undefined) continue;
        const entry = { field, widget, flat };
        const page = index.get(instance);
        if (page) page.push(entry);
        else index.set(instance, [entry]);
      }
    };
    for (const field of fields) {
      if (open || changed.has(field.id)) add(field, false);
    }
    for (const { field, flatten } of edit.forms)
      if (field && flatten) add(field, true);
    for (const page of index.values())
      page.sort(
        (a, b) =>
          b.widget.box[3] - a.widget.box[3] ||
          a.widget.box[0] - b.widget.box[0],
      );
    return index;
  }, [edit.forms, fields, open, pageForWidget, widgetVisible]);
  function change(changes: readonly FormChange[]): boolean {
    try {
      if (!interactive || controller.getSnapshot().generation !== generation)
        return false;
      controller.editor.changeForms(changes);
      setError(false);
      return true;
    } catch {
      setError(true);
      return false;
    }
  }
  const setField = (field: PdfFormField) => change([{ id: field.id, field }]);
  function select(value: FormSelection | null, extend = false) {
    if (!value) setSelection([]);
    else if (!extend) setSelection([value]);
    else
      setSelection((current) => {
        const next = current.filter(
          (entry) =>
            entry.widget !== value.widget || entry.field !== value.field,
        );
        return next.length === current.length ? [...next, value] : next;
      });
  }
  function identity() {
    let id: string;
    do {
      id = `new-${++serial.current}`;
    } while (edit.forms.some((entry) => entry.id === id));
    return id;
  }
  function uniqueName(seed: string) {
    let name = seed;
    let counter = 1;
    while (
      fields.some(
        (field) =>
          field.name === name ||
          field.name.startsWith(`${name}.`) ||
          name.startsWith(`${field.name}.`),
      )
    )
      name = `${seed.slice(0, 146)}_${++counter}`;
    return name;
  }
  function duplicate(field: PdfFormField) {
    const id = identity();
    const widgets = field.widgets.map((widget, index) => ({
      ...widget,
      id: `${id}-${index}`,
    }));
    const name = uniqueName(`${field.name.slice(0, 146)}_copy`);
    if (
      setField({
        ...field,
        id,
        name,
        widgets,
        editable: true,
        configurable: true,
      })
    )
      select({ field: id, widget: widgets[0]!.id });
  }
  function insert(pageIndex: number, box: PageBox, target = placing) {
    if (!target) return;
    const page = edit.pages[pageIndex];
    if (!page) return;
    const location =
      page.kind === 'source' && page.formReplica === undefined
        ? { pageIndex: page.sourceIndex }
        : {
            pageIndex: page.kind === 'source' ? page.sourceIndex : 0,
            pageId: page.id,
          };
    const { geometry, transform } = controller.editor.geometry(page);
    const added = Math.round(
      (Math.atan2(transform[1], transform[0]) * 180) / Math.PI,
    );
    const rotation = (((geometry.rotation - added) % 360) + 360) % 360;
    const id = identity();
    if ('radio' in target) {
      const field = fields.find((entry) => entry.id === target.radio);
      if (!field?.configurable || field.kind !== 'radio') return;
      let number = field.widgets.length + 1;
      while (
        field.widgets.some((widget) => widget.exportValue === `Option${number}`)
      )
        number++;
      const widget = {
        id,
        ...location,
        box,
        rotation,
        exportValue: `Option${number}`,
      };
      if (!setField({ ...field, widgets: [...field.widgets, widget] })) return;
      select({ field: field.id, widget: id });
    } else {
      const { kind } = target;
      const name = uniqueName(`${kind}_${serial.current}`);
      const exportValue =
        kind === 'checkbox' ? 'Yes' : kind === 'radio' ? 'Option1' : undefined;
      const widget: FormWidget = {
        id,
        ...location,
        box,
        rotation,
        ...(exportValue ? { exportValue } : {}),
      };
      const field: PdfFormField = {
        id,
        name,
        label: '',
        kind,
        widgets: [widget],
        value: null,
        defaultValue: null,
        options:
          kind === 'combo' || kind === 'list'
            ? [{ value: 'Option1', label: text.option }]
            : [],
        required: false,
        readOnly: false,
        editable: true,
        configurable: true,
        multiple: false,
        custom: false,
        maxLength: null,
        style: defaultFormStyle,
      };
      if (!setField(field)) return;
      select({ field: id, widget: id });
    }
    place(null);
  }
  function insertCentered(kind: EditableFormKind) {
    const page = edit.pages[currentPage - 1];
    if (!page) return;
    const { geometry, transform } = controller.editor.geometry(page);
    const [width, height] = visibleSize(geometry);
    const button = kind === 'checkbox' || kind === 'radio';
    const w = Math.min(width, button ? 22 : 158);
    const h = Math.min(
      height,
      kind === 'multiline' || kind === 'list' ? 62 : 24,
    );
    insert(
      currentPage - 1,
      transformBox(
        invertMatrix(multiplyMatrices(pdfToVisible(geometry), transform)),
        [(width - w) / 2, (height - h) / 2, (width + w) / 2, (height + h) / 2],
      ),
      { kind },
    );
  }
  function moveWidget(field: PdfFormField, widget: FormWidget) {
    const sourceIndex = pageForWidget(widget);
    const previous =
      sourceIndex === undefined ? undefined : edit.pages[sourceIndex];
    const target = edit.pages[currentPage - 1];
    if (
      !canMoveWidget ||
      !previous ||
      !target ||
      previous === target ||
      !field.configurable
    )
      return;
    const from = controller.editor.geometry(previous);
    const to = controller.editor.geometry(target);
    const [left, top, right, bottom] = transformBox(
      multiplyMatrices(pdfToVisible(from.geometry), from.transform),
      widget.box,
    );
    const [width, height] = visibleSize(to.geometry);
    const widgetWidth = right - left;
    const widgetHeight = bottom - top;
    if (widgetWidth > width || widgetHeight > height) {
      setError(true);
      return;
    }
    const angle = (edit: typeof to) =>
      Math.round(
        (Math.atan2(edit.transform[1], edit.transform[0]) * 180) / Math.PI,
      ) - edit.geometry.rotation;
    const rotation =
      ((((widget.rotation ?? 0) + angle(from) - angle(to)) % 360) + 360) % 360;
    const matrix = multiplyMatrices(pdfToVisible(to.geometry), to.transform);
    const box = transformBox(invertMatrix(matrix), [
      (width - widgetWidth) / 2,
      (height - widgetHeight) / 2,
      (width + widgetWidth) / 2,
      (height + widgetHeight) / 2,
    ]);
    setField({
      ...field,
      widgets: field.widgets.map((item) =>
        item.id === widget.id
          ? { ...item, pageId: target.id, box, rotation }
          : item,
      ),
    });
  }
  const alignmentWidget =
    selected &&
    fields
      .find((field) => field.id === selected.field)
      ?.widgets.find((w) => w.id === selected.widget);
  const alignmentPage = alignmentWidget
    ? pageForWidget(alignmentWidget)
    : undefined;
  const aligned =
    alignmentPage === null || alignmentPage === undefined
      ? []
      : (byPage.get(alignmentPage) ?? []).filter(
          ({ field, widget }) =>
            field.configurable &&
            selection.some(
              (entry) => entry.field === field.id && entry.widget === widget.id,
            ),
        );
  function align(action: Alignment) {
    if (
      !interactive ||
      aligned.length < (action === 'distribute' ? 3 : 2) ||
      alignmentPage === null ||
      alignmentPage === undefined
    )
      return;
    const logical = edit.pages[alignmentPage];
    if (!logical) return;
    const { geometry, transform } = controller.editor.geometry(logical);
    const matrix = multiplyMatrices(pdfToVisible(geometry), transform);
    const inverse = invertMatrix(matrix);
    const items = aligned
      .map((item) => ({ ...item, box: transformBox(matrix, item.widget.box) }))
      .sort((a, b) => a.box[0] - b.box[0]);
    const left = items[0]!.box[0],
      top = Math.min(...items.map(({ box }) => box[1]));
    const edge = Math.max(...items.map(({ box }) => box[2]));
    const gap =
      (edge - left - items.reduce((sum, { box }) => sum + box[2] - box[0], 0)) /
      (items.length - 1);
    if (action === 'distribute' && gap < 0) {
      setError(true);
      return;
    }
    let next = left;
    const changed = new Map<string, PdfFormField>();
    for (const { box, widget, field } of items) {
      const width = box[2] - box[0],
        height = box[3] - box[1];
      const x =
        action === 'left' ? left : action === 'distribute' ? next : box[0];
      const y = action === 'top' ? top : box[1];
      const before = changed.get(field.id) ?? field;
      const target = transformBox(inverse, [x, y, x + width, y + height]);
      changed.set(field.id, {
        ...before,
        widgets: before.widgets.map((entry) =>
          entry.id === widget.id ? { ...entry, box: target } : entry,
        ),
      });
      next += width + gap;
    }
    change([...changed].map(([id, field]) => ({ id, field })));
  }
  function nextInput() {
    const targets = [...byPage]
      .sort(([a], [b]) => a - b)
      .flatMap(([, entries]) =>
        entries.filter(
          ({ field, flat }) => !flat && field.editable && !field.readOnly,
        ),
      );
    if (!targets.length) return;
    const index = targets.findIndex(
      ({ field, widget }) =>
        field.id === selected?.field && widget.id === selected?.widget,
    );
    const next =
      index < 0
        ? (targets.find(
            ({ widget }) => (pageForWidget(widget) ?? -1) >= currentPage - 1,
          ) ?? targets[0]!)
        : targets[(index + 1) % targets.length]!;
    const selection = { field: next.field.id, widget: next.widget.id };
    select(selection);
    setFocus(selection);
    controller.navigate(pageForWidget(next.widget)! + 1);
  }
  return (
    <FormsContext.Provider
      value={{
        text,
        open,
        interactive,
        mode,
        setMode: (value) => {
          setMode(value);
          place(null);
          if (value === 'fill' && showHiddenWidgets) {
            setShowHiddenWidgets(false);
            setSelection([]);
            setFocus(null);
          }
        },
        hasHiddenWidgets,
        showHiddenWidgets,
        setShowHiddenWidgets: (value) => {
          setShowHiddenWidgets(value);
          setSelection([]);
          setFocus(null);
        },
        widgetVisible,
        selected,
        focus,
        clearFocus: () => setFocus(null),
        nextInput,
        selection,
        select,
        placing,
        place,
        fields,
        byPage,
        currentPage,
        error,
        pageCount: edit.pages.length,
        canPlace: !!canPlace,
        canMoveWidget,
        pageForWidget,
        status: source?.status ?? 'invalid',
        jump: (widget) => {
          const index = pageForWidget(widget);
          if (index !== undefined) controller.navigate(index + 1);
        },
        saveData: (bytes) =>
          controller.runLocal((_source, context) =>
            saveTarget.save(
              bytes,
              'pdfneko-form-values.json',
              text.export,
              context,
            ),
          ),
        change,
        setField,
        setValue: (id, value) => {
          const field = controller.editor
            .formFields()
            .find((entry) => entry.id === id);
          return (
            !!field?.editable &&
            !field.readOnly &&
            setField({ ...field, value })
          );
        },
        duplicate,
        moveWidget,
        insert,
        insertCentered,
        align,
        alignmentCount: aligned.length,
      }}
    >
      {children}
    </FormsContext.Provider>
  );
}
