import { useContext, useRef, useState, type FormEvent } from 'react';
import {
  defaultFormStyle,
  formFieldKinds,
  formPolicy,
  formValuesEqual,
  validateFormValue,
  type EditableFormKind,
  type FormChange,
  type FormValue,
  type FormWidget,
  type PdfFormField,
  MutationError,
} from '@pdf/pdf-core';
import { displayFormValue } from './FormLayer';
import { FormsContext } from './forms-context';
import { Modal } from './Modal';

type Forms = NonNullable<React.ContextType<typeof FormsContext>>;
type Review = {
  type: 'reset' | 'flatten' | 'import' | 'delete';
  changes: readonly FormChange[];
  excluded?: number;
  baseline?: readonly PdfFormField[];
};
const emptyValue = (value: FormValue) =>
  value === null || value === '' || (Array.isArray(value) && !value.length);
const importLimit = 1024 * 1024;

function readImport(raw: string, fields: readonly PdfFormField[]): Review {
  const data: unknown = JSON.parse(raw);
  if (
    !data ||
    typeof data !== 'object' ||
    !('format' in data) ||
    data.format !== 'pdfneko.form-values.v1' ||
    !('fields' in data) ||
    !Array.isArray(data.fields) ||
    data.fields.length > formPolicy.fields
  )
    throw new Error();
  const byName = new Map(fields.map((field) => [field.name, field]));
  const used = new Set<string>();
  const changes: FormChange[] = [];
  let excluded = 0;
  for (const row of data.fields as unknown[]) {
    if (
      !row ||
      typeof row !== 'object' ||
      !('name' in row) ||
      typeof row.name !== 'string' ||
      row.name.length > formPolicy.name ||
      used.has(row.name) ||
      !('kind' in row) ||
      !('value' in row)
    )
      throw new Error();
    used.add(row.name);
    const field = byName.get(row.name);
    const value = row.value;
    if (
      !field?.editable ||
      field.readOnly ||
      field.kind !== row.kind ||
      !(
        value === null ||
        typeof value === 'string' ||
        (Array.isArray(value) &&
          value.length <= formPolicy.options &&
          value.every((item: unknown) => typeof item === 'string'))
      )
    ) {
      excluded++;
      continue;
    }
    try {
      validateFormValue(field, value);
      if (!formValuesEqual(field.value, value))
        changes.push({ id: field.id, field: { ...field, value } });
    } catch {
      excluded++;
    }
  }
  return { type: 'import', changes, excluded, baseline: fields };
}

export function FormInspector() {
  const forms = useContext(FormsContext);
  const [query, setQuery] = useState('');
  const [filterKind, setFilterKind] = useState('');
  const [scope, setScope] = useState(false);
  const [missingOnly, setMissingOnly] = useState(false);
  const [kind, setKind] = useState<EditableFormKind>('text');
  const [review, setReview] = useState<Review | null>(null);
  const [localError, setLocalError] = useState(false);
  const [reading, setReading] = useState(false);
  const [writing, setWriting] = useState(false);
  const [limit, setLimit] = useState(60);
  const file = useRef<HTMLInputElement>(null);
  if (!forms?.open) return null;
  const { fields, interactive, selected, text, mode, status } = forms;
  const staleImport =
    review?.baseline !== undefined && review.baseline !== fields;
  const field = fields.find((entry) => entry.id === selected?.field);
  const visibleWidgets = (field: PdfFormField) =>
    field.widgets.filter(
      (widget) =>
        forms.widgetVisible(widget) &&
        forms.pageForWidget(widget) !== undefined,
    );
  const widgets = field ? visibleWidgets(field) : [];
  const active =
    widgets.find((widget) => widget.id === selected?.widget) ?? widgets[0];
  const missing = fields.filter(
    (field) => field.required && emptyValue(field.value),
  ).length;
  const search = query.trim().toLocaleLowerCase();
  const matches = fields.filter(
    (field) =>
      (!filterKind || filterKind === field.kind) &&
      (!scope ||
        visibleWidgets(field).some(
          (widget) => forms.pageForWidget(widget) === forms.currentPage - 1,
        )) &&
      (!missingOnly || (field.required && emptyValue(field.value))) &&
      (!search ||
        field.name.toLocaleLowerCase().includes(search) ||
        field.label.toLocaleLowerCase().includes(search)),
  );
  const resettable = fields.filter(
    (field) =>
      field.editable &&
      !field.readOnly &&
      !formValuesEqual(field.value, field.defaultValue),
  );
  function reset(targets: readonly PdfFormField[]) {
    setReview({
      type: 'reset',
      changes: targets.map((field) => ({
        id: field.id,
        field: { ...field, value: field.defaultValue },
      })),
    });
  }
  function flatten(targets: readonly PdfFormField[]) {
    setReview({
      type: 'flatten',
      changes: targets.map((field) => ({ id: field.id, field, flatten: true })),
    });
  }
  return (
    <aside className="form-tools" aria-label={text.title}>
      <div className="text-tool-actions" role="group" aria-label={text.title}>
        <button
          type="button"
          data-control="forms.mode.fill"
          aria-pressed={mode === 'fill'}
          onClick={() => forms.setMode('fill')}
        >
          {text.fill}
        </button>
        <button
          type="button"
          data-control="forms.mode.design"
          aria-pressed={mode === 'design'}
          disabled={!interactive}
          onClick={() => forms.setMode('design')}
        >
          {text.design}
        </button>
      </div>
      {!interactive && (
        <p role="status">
          {status === 'ready' ? text.geometry : text.status[status]}
        </p>
      )}
      {mode === 'fill' && (
        <button
          type="button"
          data-control="forms.fill.next"
          disabled={
            !interactive ||
            !fields.some((field) => field.editable && !field.readOnly)
          }
          onClick={forms.nextInput}
        >
          {text.nextInput}
        </button>
      )}
      {(forms.error || localError) && (
        <p role="alert">{localError ? text.dataError : text.invalid}</p>
      )}
      {mode === 'design' && (
        <div className="text-tool-actions">
          {forms.hasHiddenWidgets && (
            <label>
              <input
                type="checkbox"
                data-control="forms.layers.show-hidden"
                checked={forms.showHiddenWidgets}
                onChange={(event) =>
                  forms.setShowHiddenWidgets(event.currentTarget.checked)
                }
              />
              {text.showHiddenLayers}
            </label>
          )}
          {active?.layerHidden && <p role="status">{text.hiddenLayer}</p>}
          <label>
            {text.type}
            <select
              data-control="forms.kind"
              value={kind}
              onChange={(event) =>
                setKind(event.currentTarget.value as EditableFormKind)
              }
            >
              {formFieldKinds.map((entry) => (
                <option key={entry} value={entry}>
                  {text.kinds[entry]}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            data-control="forms.add"
            disabled={!interactive || !forms.canPlace}
            aria-pressed={!!forms.placing}
            onClick={() => forms.place(forms.placing ? null : { kind })}
          >
            {text.add}
          </button>
          <button
            type="button"
            data-control="forms.add.centered"
            disabled={!interactive || !forms.canPlace}
            onClick={() => forms.insertCentered(kind)}
          >
            {text.addCentered}
          </button>
          {forms.placing && <p role="status">{text.placeHint}</p>}
          {forms.alignmentCount > 1 && (
            <>
              <button
                type="button"
                data-control="forms.align.left"
                disabled={!interactive}
                onClick={() => forms.align('left')}
              >
                {text.alignLeft}
              </button>
              <button
                type="button"
                data-control="forms.align.top"
                disabled={!interactive}
                onClick={() => forms.align('top')}
              >
                {text.alignTop}
              </button>
              <button
                type="button"
                data-control="forms.align.distribute"
                disabled={!interactive || forms.alignmentCount < 3}
                onClick={() => forms.align('distribute')}
              >
                {text.distribute}
              </button>
            </>
          )}
        </div>
      )}
      <fieldset className="form-fields">
        <legend>{text.fields}</legend>
        <label>
          {text.search}
          <input
            data-control="forms.search"
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.currentTarget.value);
              setLimit(60);
            }}
          />
        </label>
        <label>
          {text.type}
          <select
            data-control="forms.filter.kind"
            value={filterKind}
            onChange={(event) => setFilterKind(event.currentTarget.value)}
          >
            <option value="">{text.all}</option>
            {Object.entries(text.kinds).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            data-control="forms.filter.page"
            checked={scope}
            onChange={(event) => setScope(event.currentTarget.checked)}
          />
          {text.currentPage}
        </label>
        <label>
          <input
            type="checkbox"
            data-control="forms.filter.missing"
            checked={missingOnly}
            onChange={(event) => setMissingOnly(event.currentTarget.checked)}
          />
          {text.missing} ({missing})
        </label>
        {matches.length === 0 && <p>{text.empty}</p>}
        <ul className="form-field-list">
          {matches.slice(0, limit).map((field) => {
            const visible = visibleWidgets(field);
            const widget = scope
              ? visible.find(
                  (widget) =>
                    forms.pageForWidget(widget) === forms.currentPage - 1,
                )
              : visible[0];
            const displayPage = widget
              ? forms.pageForWidget(widget)
              : undefined;
            return (
              <li key={field.id}>
                <button
                  type="button"
                  data-control="forms.field.select"
                  aria-pressed={forms.selection.some(
                    (entry) => entry.field === field.id,
                  )}
                  onClick={(event) => {
                    const extend =
                      mode === 'design' &&
                      (event.ctrlKey || event.metaKey || event.shiftKey);
                    forms.select(
                      { field: field.id, widget: widget?.id ?? '' },
                      extend,
                    );
                    if (widget && !extend) forms.jump(widget);
                  }}
                >
                  <bdi>{field.label || field.name}</bdi> ·{' '}
                  {text.kinds[field.kind]}
                  {displayPage !== undefined ? ` · ${displayPage + 1}` : ''}
                  {field.required ? ' *' : ''}
                </button>
              </li>
            );
          })}
        </ul>
        {matches.length > limit && (
          <button
            type="button"
            data-control="forms.list.more"
            onClick={() => setLimit(limit + 60)}
          >
            {text.more}
          </button>
        )}
      </fieldset>
      {field && (
        <fieldset className="form-fields">
          <legend>{text.properties}</legend>
          <bdi>{field.name}</bdi>
          <span>
            {text.kinds[field.kind]}
            {field.readOnly ? ` · ${text.readOnly}` : ''}
          </span>
          <span>
            {text.current}: <bdi>{displayFormValue(field, active) || '—'}</bdi>
          </span>
          <span>
            {text.defaultValue}:{' '}
            <bdi>
              {displayFormValue(
                { ...field, value: field.defaultValue },
                active,
              ) || '—'}
            </bdi>
          </span>
          {!field.editable && !field.configurable && <p>{text.limited}</p>}
          {field.widgets.length > 1 && (
            <label>
              {text.widget}
              <select
                data-control="forms.widget.choose"
                value={active?.id}
                onChange={(event) => {
                  const widget = field.widgets.find(
                    ({ id }) => id === event.currentTarget.value,
                  );
                  if (widget) {
                    forms.select({ field: field.id, widget: widget.id });
                    forms.jump(widget);
                  }
                }}
              >
                {widgets.map((widget, index) => (
                  <option key={widget.id} value={widget.id}>
                    {index + 1} · {text.page} {forms.pageForWidget(widget)! + 1}
                  </option>
                ))}
              </select>
            </label>
          )}
          {mode === 'design' && field.configurable && interactive && active && (
            <>
              <FormProperties
                key={JSON.stringify([field, active.id])}
                field={field}
                widget={active}
                forms={forms}
              />
              {field.kind === 'radio' && (
                <button
                  type="button"
                  data-control="forms.radio.add"
                  disabled={!forms.canPlace}
                  onClick={() => forms.place({ radio: field.id })}
                >
                  {text.radioAdd}
                </button>
              )}
              <button
                type="button"
                data-control="forms.field.duplicate"
                onClick={() => forms.duplicate(field)}
              >
                {text.duplicate}
              </button>
              {forms.canMoveWidget &&
                forms.pageForWidget(active) !== forms.currentPage - 1 && (
                  <button
                    type="button"
                    data-control="forms.widget.move.current"
                    onClick={() => forms.moveWidget(field, active)}
                  >
                    {text.moveWidgetHere}
                  </button>
                )}
              {field.widgets.length > 1 && (
                <button
                  type="button"
                  data-control="forms.widget.delete"
                  onClick={() => {
                    const widgets = field.widgets.filter(
                      ({ id }) => id !== active.id,
                    );
                    const keep = (value: FormValue) =>
                      value === active.exportValue &&
                      !widgets.some((widget) => widget.exportValue === value)
                        ? null
                        : value;
                    if (
                      forms.setField({
                        ...field,
                        widgets,
                        value: keep(field.value),
                        defaultValue: keep(field.defaultValue),
                      })
                    )
                      forms.select({ field: field.id, widget: widgets[0]!.id });
                  }}
                >
                  {text.deleteWidget}
                </button>
              )}
              <button
                type="button"
                data-control="forms.field.delete"
                onClick={() =>
                  setReview({
                    type: 'delete',
                    changes: [{ id: field.id, field: null }],
                  })
                }
              >
                {text.deleteField}
              </button>
              <button
                type="button"
                data-control="forms.flatten.field"
                onClick={() => flatten([field])}
              >
                {text.flatten}
              </button>
            </>
          )}
          {mode === 'fill' &&
            field.editable &&
            !field.readOnly &&
            interactive && (
              <button
                type="button"
                data-control="forms.reset.field"
                disabled={formValuesEqual(field.value, field.defaultValue)}
                onClick={() => reset([field])}
              >
                {text.resetField}
              </button>
            )}
        </fieldset>
      )}
      <details className="form-actions">
        <summary data-control="forms.actions">{text.actions}</summary>
        <div className="text-tool-actions">
          <button
            type="button"
            data-control="forms.reset.all"
            disabled={!interactive || !resettable.length}
            onClick={() => reset(resettable)}
          >
            {text.reset}
          </button>
          <input
            ref={file}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={async (event) => {
              const picked = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (!picked) return;
              setReading(true);
              setLocalError(false);
              try {
                if (picked.size > importLimit) throw new Error();
                setReview(readImport(await picked.text(), fields));
              } catch {
                setLocalError(true);
              } finally {
                setReading(false);
              }
            }}
          />
          <button
            type="button"
            data-control="forms.data.import"
            disabled={!interactive || reading || !fields.length}
            onClick={() => file.current?.click()}
          >
            {reading ? text.loading : text.import}
          </button>
          <button
            type="button"
            data-control="forms.data.export"
            disabled={
              writing ||
              !fields.some((field) =>
                formFieldKinds.some((kind) => kind === field.kind),
              )
            }
            onClick={async () => {
              setLocalError(false);
              const values = fields
                .filter((field) =>
                  formFieldKinds.some((kind) => kind === field.kind),
                )
                .map(({ name, kind, value }) => ({ name, kind, value }));
              const bytes = new TextEncoder().encode(
                JSON.stringify({
                  format: 'pdfneko.form-values.v1',
                  fields: values,
                }),
              );
              if (bytes.length > importLimit) {
                setLocalError(true);
                return;
              }
              setWriting(true);
              try {
                await forms.saveData(bytes);
              } catch (error) {
                if (!(
                  error instanceof MutationError && error.code === 'cancelled'
                ))
                  setLocalError(true);
              } finally {
                setWriting(false);
              }
            }}
          >
            {text.export}
          </button>
          {mode === 'design' && (
            <button
              type="button"
              data-control="forms.flatten.all"
              disabled={
                !interactive || !fields.some((field) => field.configurable)
              }
              onClick={() =>
                flatten(fields.filter((field) => field.configurable))
              }
            >
              {text.flattenAll}
            </button>
          )}
          {mode === 'design' && (
            <button
              type="button"
              data-control="forms.flatten.page"
              disabled={
                !interactive ||
                !fields.some(
                  (field) =>
                    field.configurable &&
                    field.widgets.every(
                      (widget) =>
                        forms.pageForWidget(widget) === forms.currentPage - 1,
                    ),
                )
              }
              onClick={() =>
                flatten(
                  fields.filter(
                    (field) =>
                      field.configurable &&
                      field.widgets.every(
                        (widget) =>
                          forms.pageForWidget(widget) === forms.currentPage - 1,
                      ),
                  ),
                )
              }
            >
              {text.flattenPage}
            </button>
          )}
        </div>
      </details>
      {review && (
        <Modal label={text.confirm[review.type]} cancel={() => setReview(null)}>
          <p>{text.confirm[review.type]}</p>
          <p>
            {text.affected} {review.changes.length}
          </p>
          {review.excluded !== undefined && (
            <p>
              {text.excluded} {review.excluded}
            </p>
          )}
          {staleImport && <p role="alert">{text.staleImport}</p>}
          <ul className="form-review">
            {review.changes.slice(0, 20).map((change) => (
              <li key={change.id}>
                <bdi>{fields.find(({ id }) => id === change.id)?.name}</bdi>
              </li>
            ))}
          </ul>
          <div className="dialog-actions">
            <button
              autoFocus
              type="button"
              data-control="forms.confirm.cancel"
              onClick={() => setReview(null)}
            >
              {text.cancel}
            </button>
            <button
              type="button"
              data-control="forms.confirm.apply"
              disabled={!interactive || !review.changes.length || staleImport}
              onClick={() => {
                forms.change(review.changes);
                setReview(null);
              }}
            >
              {text.apply}
            </button>
          </div>
        </Modal>
      )}
    </aside>
  );
}

function FormProperties({
  forms,
  field,
  widget,
}: {
  forms: Forms;
  field: PdfFormField;
  widget: FormWidget;
}) {
  const { text } = forms;
  const style = field.style ?? defaultFormStyle;
  const button = field.kind === 'checkbox' || field.kind === 'radio';
  const variableText = field.kind === 'text' || field.kind === 'multiline';
  const choice = field.kind === 'combo' || field.kind === 'list';
  const [x, y, right, top] = widget.box;
  const defaultValue = Array.isArray(field.defaultValue)
    ? field.defaultValue.join('\n')
    : (field.defaultValue ?? '');
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const read = (name: string) => String(data.get(name) ?? '');
    const on = (name: string) => data.has(name);
    const left = Number(read('x')),
      bottom = Number(read('y'));
    const multiple = field.kind === 'list' && on('multiple');
    const value = read('defaultValue');
    const exportValue = read('exportValue');
    const newDefault = multiple
      ? value.split('\n').filter(Boolean)
      : value || null;
    const adjust = (item: FormValue) => {
      if (
        button &&
        item === widget.exportValue &&
        exportValue !== widget.exportValue
      )
        return exportValue;
      if (field.kind !== 'list' || multiple === field.multiple || item === null)
        return item;
      if (multiple && typeof item === 'string') return [item];
      if (Array.isArray(item) && item.length <= 1)
        return (item[0] as string | undefined) ?? null;
      return item;
    };
    const options = choice
      ? read('options')
          .split('\n')
          .filter(Boolean)
          .map((row) => {
            const tab = row.indexOf('\t');
            return tab < 0
              ? { value: row, label: row }
              : { value: row.slice(0, tab), label: row.slice(tab + 1) };
          })
      : field.options;
    forms.setField({
      ...field,
      name: read('name'),
      label: read('label'),
      required: on('required'),
      readOnly: on('readOnly'),
      editable: !on('readOnly') && field.configurable,
      defaultValue: adjust(newDefault),
      value: adjust(field.value),
      options,
      ...(field.topIndex !== undefined
        ? {
            topIndex: Math.min(field.topIndex, Math.max(0, options.length - 1)),
          }
        : {}),
      multiple,
      custom: field.kind === 'combo' && on('custom'),
      ...(field.kind === 'text' ? { comb: on('comb') } : {}),
      maxLength:
        variableText && read('maxLength') ? Number(read('maxLength')) : null,
      widgets: field.widgets.map((item) => {
        const exportPatch =
          button && (item.id === widget.id || field.kind === 'checkbox')
            ? { exportValue }
            : {};
        return item.id === widget.id
          ? {
              ...item,
              ...exportPatch,
              box: [
                left,
                bottom,
                left + Number(read('width')),
                bottom + Number(read('height')),
              ],
            }
          : { ...item, ...exportPatch };
      }),
      style: {
        font: read('font') === 'serif' ? 'serif' : 'sans',
        size: Number(read('size')),
        color: read('color'),
        alignment:
          read('alignment') === 'center'
            ? 'center'
            : read('alignment') === 'right'
              ? 'right'
              : 'left',
        fill: on('transparent') ? null : read('background'),
        border: Number(read('borderWidth')) === 0 ? null : read('border'),
        borderWidth: Number(read('borderWidth')),
      },
    });
  }
  return (
    <form className="form-properties" onSubmit={apply}>
      <label>
        {text.name}
        <input
          name="name"
          data-control="forms.property.name"
          required
          maxLength={formPolicy.name}
          defaultValue={field.name}
        />
      </label>
      <label>
        {text.label}
        <input
          name="label"
          data-control="forms.property.label"
          maxLength={formPolicy.name}
          defaultValue={field.label}
        />
      </label>
      <div className="form-coordinates">
        {(
          [
            { name: 'x', value: x },
            { name: 'y', value: y },
            { name: 'width', value: right - x },
            { name: 'height', value: top - y },
          ] as const
        ).map(({ name, value }) => (
          <label key={name}>
            {text[name]}
            <input
              data-control={`forms.property.${name}`}
              name={name}
              type="number"
              step="any"
              required
              min={name === 'width' || name === 'height' ? 0.01 : -200000}
              max={200000}
              defaultValue={Number(value.toFixed(4))}
            />
          </label>
        ))}
      </div>
      {button && (
        <label>
          {text.exportValue}
          <input
            name="exportValue"
            data-control="forms.property.export-value"
            required
            maxLength={formPolicy.optionLength}
            defaultValue={widget.exportValue}
          />
        </label>
      )}
      {field.kind === 'text' && (
        <label>
          <input
            type="checkbox"
            name="comb"
            data-control="forms.property.comb"
            defaultChecked={field.comb}
          />
          {text.comb}
        </label>
      )}
      {choice && (
        <label>
          {text.options}
          <textarea
            name="options"
            data-control="forms.property.options"
            rows={3}
            defaultValue={field.options
              .map(({ value, label }) => `${value}\t${label}`)
              .join('\n')}
          />
        </label>
      )}
      {field.kind === 'combo' && (
        <label>
          <input
            type="checkbox"
            name="custom"
            data-control="forms.property.custom"
            defaultChecked={field.custom}
          />
          {text.custom}
        </label>
      )}
      {field.kind === 'list' && (
        <label>
          <input
            type="checkbox"
            name="multiple"
            data-control="forms.property.multiple"
            defaultChecked={field.multiple}
          />
          {text.multiple}
        </label>
      )}
      <label>
        {text.defaultValue}
        {field.kind === 'multiline' || field.kind === 'list' ? (
          <textarea
            name="defaultValue"
            data-control="forms.property.default"
            rows={2}
            maxLength={formPolicy.text}
            defaultValue={defaultValue}
          />
        ) : (
          <input
            name="defaultValue"
            data-control="forms.property.default"
            maxLength={formPolicy.text}
            defaultValue={defaultValue}
          />
        )}
      </label>
      {variableText && (
        <label>
          {text.maximum}
          <input
            type="number"
            name="maxLength"
            data-control="forms.property.maximum"
            min={1}
            max={formPolicy.text}
            defaultValue={field.maxLength ?? ''}
          />
        </label>
      )}
      <label>
        <input
          type="checkbox"
          name="required"
          data-control="forms.property.required"
          defaultChecked={field.required}
        />
        {text.required}
      </label>
      <label>
        <input
          type="checkbox"
          name="readOnly"
          data-control="forms.property.readonly"
          defaultChecked={field.readOnly}
        />
        {text.readOnly}
      </label>
      <details>
        <summary data-control="forms.property.appearance">
          {text.appearance}
        </summary>
        <div className="form-properties">
          <label>
            {text.font}
            <select
              name="font"
              data-control="forms.property.font"
              defaultValue={style.font}
            >
              <option value="sans">{text.sans}</option>
              <option value="serif">{text.serif}</option>
            </select>
          </label>
          <label>
            {text.size}
            <input
              name="size"
              data-control="forms.property.font-size"
              type="number"
              min={0}
              max={144}
              step="0.1"
              defaultValue={style.size}
            />
          </label>
          <label>
            {text.alignment}
            <select
              name="alignment"
              data-control="forms.property.alignment"
              defaultValue={style.alignment}
            >
              <option value="left">{text.left}</option>
              <option value="center">{text.center}</option>
              <option value="right">{text.right}</option>
            </select>
          </label>
          <label>
            {text.color}
            <input
              name="color"
              type="color"
              data-control="forms.property.color"
              defaultValue={style.color}
            />
          </label>
          <label>
            <input
              name="transparent"
              type="checkbox"
              data-control="forms.property.transparent"
              defaultChecked={style.fill === null}
            />
            {text.transparent}
          </label>
          <label>
            {text.background}
            <input
              name="background"
              type="color"
              data-control="forms.property.background"
              defaultValue={style.fill ?? '#ffffff'}
            />
          </label>
          <label>
            {text.border}
            <input
              name="border"
              type="color"
              data-control="forms.property.border"
              defaultValue={style.border ?? '#52647c'}
            />
          </label>
          <label>
            {text.borderWidth}
            <input
              name="borderWidth"
              type="number"
              data-control="forms.property.border-width"
              min={0}
              max={20}
              step="0.1"
              defaultValue={style.borderWidth}
            />
          </label>
        </div>
      </details>
      <button type="submit" data-control="forms.property.apply">
        {text.apply}
      </button>
    </form>
  );
}
