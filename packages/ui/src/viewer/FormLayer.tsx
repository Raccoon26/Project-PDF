import {
  defaultFormStyle,
  formPolicy,
  invertMatrix,
  multiplyMatrices,
  pdfToVisible,
  transformBox,
  visibleSize,
  type FormValue,
  type FormWidget,
  type LogicalPage,
  type PageBox,
  type PdfFormField,
} from '@pdf/pdf-core';
import type { ViewerController } from '@pdf/viewer';
import {
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react';
import { FormsContext } from './forms-context';

type Point = readonly [number, number];
type Gesture = {
  pointer: number;
  origin: Point;
  box: PageBox;
  target: 'placement' | 'move' | 'size';
  field?: PdfFormField;
  widget?: FormWidget;
};
const empty: PageBox = [0, 0, 0, 0];

export function FormLayer({
  controller,
  page,
  index,
  scale,
}: {
  controller: ViewerController;
  page: LogicalPage;
  index: number;
  scale: number;
}) {
  const forms = useContext(FormsContext);
  const layer = useRef<HTMLDivElement>(null);
  const active = useRef<Gesture | null>(null);
  const [preview, setPreview] = useState<{
    box: PageBox;
    widget?: string;
  } | null>(null);
  const entries = forms?.byPage.get(index);
  useEffect(() => {
    const focus = forms?.focus;
    if (!focus || !forms.open || forms.mode !== 'fill' || !layer.current)
      return;
    const id = CSS.escape(`${focus.field}:${focus.widget}`);
    const control = layer.current.querySelector<HTMLElement>(
      `[data-form-widget="${id}"] :is(input, select, textarea)`,
    );
    if (control) {
      control.focus();
      forms.clearFocus();
    }
  }, [forms]);
  const placing =
    forms?.open &&
    forms.mode === 'design' &&
    forms.interactive &&
    page.kind === 'source' &&
    page.formReplica === undefined &&
    forms.placing;
  if (!forms || (!entries?.length && !placing)) return null;
  const geometry = controller.editor.geometry(page);
  const matrix = multiplyMatrices(
    pdfToVisible(geometry.geometry),
    geometry.transform,
  );
  const inverse = invertMatrix(matrix);
  const [width, height] = visibleSize(geometry.geometry);
  const area: PageBox = [0, 0, width, height];
  const ratio = Math.hypot(matrix[0], matrix[1]) * scale;
  function point(event: PointerEvent): Point {
    const bounds = layer.current!.getBoundingClientRect();
    return [
      (event.clientX - bounds.left) / scale,
      (event.clientY - bounds.top) / scale,
    ];
  }
  function bound(box: PageBox): PageBox {
    return [
      Math.max(area[0], Math.min(area[2] - 4, box[0])),
      Math.max(area[1], Math.min(area[3] - 4, box[1])),
      Math.min(area[2], Math.max(area[0] + 4, box[2])),
      Math.min(area[3], Math.max(area[1] + 4, box[3])),
    ];
  }
  function shift(box: PageBox, dx: number, dy: number): PageBox {
    const x = Math.max(area[0] - box[0], Math.min(area[2] - box[2], dx));
    const y = Math.max(area[1] - box[1], Math.min(area[3] - box[3], dy));
    return [box[0] + x, box[1] + y, box[2] + x, box[3] + y];
  }
  function update(field: PdfFormField, widget: FormWidget, box: PageBox) {
    forms?.setField({
      ...field,
      widgets: field.widgets.map((item) =>
        item.id === widget.id
          ? { ...item, box: transformBox(inverse, box) }
          : item,
      ),
    });
  }
  function nextBox(gesture: Gesture, now: Point): PageBox {
    const [x, y] = gesture.origin;
    const dx = now[0] - x,
      dy = now[1] - y;
    const [l, t, r, b] = gesture.box;
    if (gesture.target === 'move') return shift(gesture.box, dx, dy);
    if (gesture.target === 'size')
      return bound([l, t, Math.max(l + 6, r + dx), Math.max(t + 6, b + dy)]);
    if (Math.hypot(dx, dy) * scale < 5) {
      const kind = placing && ('kind' in placing ? placing.kind : 'radio');
      const button = kind === 'checkbox' || kind === 'radio';
      const width = Math.min(area[2] - area[0], button ? 22 : 158);
      const height = Math.min(
        area[3] - area[1],
        kind === 'multiline' || kind === 'list' ? 62 : 24,
      );
      const left = Math.min(x, area[2] - width),
        top = Math.min(y, area[3] - height);
      return bound([left, top, left + width, top + height]);
    }
    return bound([
      Math.min(x, now[0]),
      Math.min(y, now[1]),
      Math.max(x, now[0]),
      Math.max(y, now[1]),
    ]);
  }
  function begin(
    event: PointerEvent,
    target: Gesture['target'],
    field?: PdfFormField,
    widget?: FormWidget,
  ) {
    if (event.button !== 0 || active.current) return;
    if (field && widget) {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      forms?.select({ field: field.id, widget: widget.id });
      if (!field.configurable || !forms?.interactive) return;
    }
    const origin = point(event);
    active.current = {
      pointer: event.pointerId,
      origin,
      target,
      box: widget ? transformBox(matrix, widget.box) : empty,
      ...(field ? { field } : {}),
      ...(widget ? { widget } : {}),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    if (target === 'size') event.stopPropagation();
  }
  function end(event: PointerEvent, commit: boolean) {
    const gesture = active.current;
    if (!gesture || gesture.pointer !== event.pointerId) return;
    active.current = null;
    setPreview(null);
    if (!commit) return;
    const position = point(event);
    const box = nextBox(gesture, position);
    if (box[2] - box[0] < 4 || box[3] - box[1] < 4) return;
    if (gesture.target === 'placement')
      forms?.insert(index, transformBox(inverse, box));
    else if (
      gesture.field &&
      gesture.widget &&
      Math.hypot(
        position[0] - gesture.origin[0],
        position[1] - gesture.origin[1],
      ) > 0
    )
      update(gesture.field, gesture.widget, box);
  }
  function styleFor(box: PageBox): CSSProperties {
    return {
      left: box[0] * scale,
      top: box[1] * scale,
      width: (box[2] - box[0]) * scale,
      height: (box[3] - box[1]) * scale,
    };
  }
  return (
    <div
      className="form-page-layer"
      ref={layer}
      onPointerMove={(event) => {
        const gesture = active.current;
        if (gesture?.pointer === event.pointerId)
          setPreview({
            box: nextBox(gesture, point(event)),
            ...(gesture.widget ? { widget: gesture.widget.id } : {}),
          });
      }}
      onPointerUp={(event) => end(event, true)}
      onPointerCancel={(event) => end(event, false)}
      onLostPointerCapture={(event) => end(event, false)}
    >
      {entries?.map(({ field, widget, flat }) => {
        const box = transformBox(matrix, widget.box);
        const selected = forms.selection.some(
          (entry) => entry.widget === widget.id && entry.field === field.id,
        );
        const shown = preview?.widget === widget.id ? preview.box : box;
        const design = forms.open && forms.mode === 'design' && !flat;
        const fill =
          forms.open &&
          forms.mode === 'fill' &&
          !flat &&
          (field.editable || field.configurable);
        const fieldStyle = field.style ?? defaultFormStyle;
        const spanStyle: CSSProperties = {
          ...styleFor(shown),
          color: fieldStyle.color,
          backgroundColor: fieldStyle.fill ?? 'transparent',
          borderColor: fieldStyle.border ?? 'transparent',
          borderWidth: fieldStyle.borderWidth * ratio,
          fontSize: (fieldStyle.size || defaultFormStyle.size) * ratio,
          textAlign: fieldStyle.alignment,
          fontFamily: fieldStyle.font === 'serif' ? 'serif' : 'inherit',
        };
        const label = `${field.label || field.name}${field.required ? ' *' : ''}`;
        return (
          <div
            key={`${field.id}:${widget.id}`}
            className="form-widget"
            data-form-widget={`${field.id}:${widget.id}`}
            onFocusCapture={() => {
              if (forms.open && forms.mode === 'fill' && !selected)
                forms.select({ field: field.id, widget: widget.id });
            }}
            style={spanStyle}
            data-selected={selected}
          >
            {design ? (
              <>
                <button
                  type="button"
                  className="form-widget-select"
                  data-control="forms.widget.select"
                  aria-pressed={selected}
                  aria-label={label}
                  onClick={(event) =>
                    forms.select(
                      { field: field.id, widget: widget.id },
                      event.ctrlKey || event.metaKey || event.shiftKey,
                    )
                  }
                  onPointerDown={(event) => begin(event, 'move', field, widget)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                      forms.select(null);
                      return;
                    }
                    if (!selected || !forms.interactive || !field.configurable)
                      return;
                    const movement: Record<string, Point> = {
                      ArrowLeft: [-1, 0],
                      ArrowRight: [1, 0],
                      ArrowUp: [0, -1],
                      ArrowDown: [0, 1],
                    };
                    const vector = movement[event.key];
                    if (!vector) return;
                    event.preventDefault();
                    event.stopPropagation();
                    const step = event.shiftKey ? 10 : 1;
                    update(
                      field,
                      widget,
                      shift(box, vector[0] * step, vector[1] * step),
                    );
                  }}
                >
                  {label}
                </button>
                {selected && field.configurable && forms.interactive && (
                  <button
                    className="form-widget-resize"
                    type="button"
                    data-control="forms.widget.resize"
                    aria-label={forms.text.resize}
                    onPointerDown={(event) =>
                      begin(event, 'size', field, widget)
                    }
                    onKeyDown={(event) => {
                      if (event.key !== '+' && event.key !== '-') return;
                      event.preventDefault();
                      const step = event.key === '+' ? 2 : -2;
                      update(
                        field,
                        widget,
                        bound([
                          box[0],
                          box[1],
                          Math.max(box[0] + 6, box[2] + step),
                          Math.max(box[1] + 6, box[3] + step),
                        ]),
                      );
                    }}
                  />
                )}
              </>
            ) : fill ? (
              <FormInput
                field={field}
                widget={widget}
                label={label}
                disabled={!forms.interactive || field.readOnly}
                save={(value) => forms.setValue(field.id, value)}
              />
            ) : field.editable || field.configurable ? (
              <span aria-hidden="true">{displayFormValue(field, widget)}</span>
            ) : null}
          </div>
        );
      })}
      {placing && (
        <div
          className="form-placement"
          data-control="forms.widget.place"
          onPointerDown={(event) => begin(event, 'placement')}
          aria-hidden="true"
        />
      )}
      {placing && preview && (
        <div className="form-area-preview" style={styleFor(preview.box)} />
      )}
    </div>
  );
}

export function displayFormValue(
  field: PdfFormField,
  widget?: FormWidget,
): string {
  if (field.kind === 'checkbox' || field.kind === 'radio')
    return widget && field.value === widget.exportValue ? '✓' : '';
  const values = Array.isArray(field.value) ? field.value : [field.value];
  return values
    .map(
      (item) =>
        field.options.find(({ value }) => value === item)?.label ?? item,
    )
    .join('\n');
}

function FormInput({
  field,
  widget,
  label,
  disabled,
  save,
}: {
  field: PdfFormField;
  widget: FormWidget;
  label: string;
  disabled: boolean;
  save(value: FormValue): boolean;
}) {
  const optionsId = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const pending = useRef<(() => void) | null>(null);
  const value = typeof field.value === 'string' ? field.value : '';
  const attrs = { 'aria-label': label, 'aria-required': field.required };
  useEffect(
    () => () => {
      const finish = pending.current;
      if (finish) queueMicrotask(finish);
    },
    [],
  );
  if (field.kind === 'checkbox' || field.kind === 'radio')
    return (
      <input
        {...attrs}
        type={field.kind}
        name={field.id}
        data-control={`forms.fill.${field.kind}`}
        disabled={disabled}
        checked={field.value === widget.exportValue}
        onChange={(event) =>
          save(
            event.currentTarget.checked ? (widget.exportValue ?? null) : null,
          )
        }
      />
    );
  if ((field.kind === 'combo' && !field.custom) || field.kind === 'list')
    return (
      <select
        {...attrs}
        data-control={`forms.fill.${field.kind}`}
        multiple={field.multiple}
        size={field.kind === 'list' ? Math.min(4, field.options.length + 1) : 1}
        disabled={disabled}
        value={
          field.multiple
            ? Array.isArray(field.value)
              ? field.value
              : value
                ? [value]
                : []
            : value
        }
        onChange={(event) =>
          save(
            field.multiple
              ? Array.from(
                  event.currentTarget.selectedOptions,
                  (entry) => entry.value,
                )
              : event.currentTarget.value || null,
          )
        }
      >
        {!field.multiple && <option value="" />}
        {field.options.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    );
  const properties = {
    ...attrs,
    readOnly: disabled,
    autoComplete: 'off',
    'data-control': `forms.fill.${field.kind}`,
    spellCheck: false,
    maxLength: field.maxLength ?? formPolicy.text,
    value: draft ?? value,
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => {
      const next = event.currentTarget.value;
      pending.current =
        next === value
          ? null
          : () => {
              save(next || null);
            };
      setDraft(next);
    },
    onBlur: () => {
      const finish = pending.current;
      pending.current = null;
      finish?.();
      setDraft(null);
    },
    onKeyDown: (
      event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => {
      if (event.nativeEvent.isComposing) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        pending.current = null;
        setDraft(null);
      } else if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === 's'
      ) {
        event.preventDefault();
        const button = event.currentTarget
          .closest('.viewer')
          ?.querySelector<HTMLButtonElement>('[data-control="document.save"]');
        event.currentTarget.blur();
        requestAnimationFrame(() => {
          if (button?.isConnected) button.click();
        });
      } else if (event.key === 'Enter' && field.kind !== 'multiline') {
        event.preventDefault();
        event.currentTarget.blur();
      }
    },
  };
  if (field.kind === 'multiline') return <textarea {...properties} />;
  return (
    <>
      <input
        {...properties}
        type="text"
        list={field.custom ? optionsId : undefined}
      />
      {field.custom && (
        <datalist id={optionsId}>
          {field.options.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </datalist>
      )}
    </>
  );
}
