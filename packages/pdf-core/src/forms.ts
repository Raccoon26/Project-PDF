import { MutationError } from './mutation';
import type { PageBox } from './geometry';

export type FormKind =
  | 'text'
  | 'multiline'
  | 'checkbox'
  | 'radio'
  | 'combo'
  | 'list'
  | 'signature'
  | 'unsupported';
export type EditableFormKind = Exclude<FormKind, 'signature' | 'unsupported'>;
export type FormValue = string | readonly string[] | null;

export interface FormOption {
  readonly value: string;
  readonly label: string;
}
export interface FormStyle {
  readonly font: 'sans' | 'serif';
  readonly size: number;
  readonly color: string;
  readonly fill: string | null;
  readonly border: string | null;
  readonly borderWidth: number;
  readonly alignment: 'left' | 'center' | 'right';
}
export interface FormWidget {
  /** The source default layer configuration hides this widget or cannot be resolved safely. */
  readonly layerHidden?: true;
  readonly id: string;
  readonly pageIndex: number;
  /** A session widget may target a page that has no original PDF object. */
  readonly pageId?: string;
  /** Original Widget used to initialize an independent session copy. */
  readonly sourceAppearance?: string;
  readonly box: PageBox;
  readonly rotation?: number;
  readonly exportValue?: string;
  readonly onState?: string;
}
export interface PdfFormField {
  readonly id: string;
  readonly name: string;
  readonly label: string;
  readonly kind: FormKind;
  readonly value: FormValue;
  readonly defaultValue: FormValue;
  readonly options: readonly FormOption[];
  readonly topIndex?: number;
  readonly widgets: readonly FormWidget[];
  readonly required: boolean;
  readonly readOnly: boolean;
  readonly editable: boolean;
  readonly configurable: boolean;
  readonly multiple: boolean;
  readonly custom: boolean;
  readonly comb?: boolean;
  readonly maxLength: number | null;
  readonly style?: FormStyle;
}
export interface PdfForms {
  readonly status: 'ready' | 'xfa' | 'invalid' | 'protected' | 'actions';
  readonly fields: readonly PdfFormField[];
}
export interface FormChange {
  readonly id: string;
  readonly field: PdfFormField | null;
  readonly flatten?: boolean;
  readonly omittedSelection?: true;
}
export type FormPlan = readonly FormChange[];
export const noFormChanges: FormPlan = Object.freeze([]);
export const defaultFormStyle: FormStyle = Object.freeze({
  font: 'sans',
  size: 12,
  color: '#18243a',
  fill: '#ffffff',
  border: '#52647c',
  borderWidth: 1,
  alignment: 'left',
});
export const formPolicy = Object.freeze({
  fields: 2000,
  widgets: 6000,
  depth: 24,
  name: 160,
  text: 4096,
  options: 128,
  optionLength: 160,
  planBytes: 2 * 1024 * 1024,
  historyBytes: 12 * 1024 * 1024,
});
export const formFieldKinds: readonly EditableFormKind[] = [
  'text',
  'multiline',
  'checkbox',
  'radio',
  'combo',
  'list',
];
export const formValuesEqual = (a: FormValue, b: FormValue): boolean =>
  Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((item, index) => item === b[index])
    : a === b;

function hasControl(value: string, multiline = false): boolean {
  return Array.from(value).some((character) => {
    const code = character.charCodeAt(0);
    return (
      (code < 32 || code === 127) && !(multiline && (code === 9 || code === 10))
    );
  });
}

export function validFormName(name: string): boolean {
  return (
    name.length > 0 &&
    name.length <= formPolicy.name &&
    name
      .split('.')
      .every(
        (segment) =>
          !!segment.trim() &&
          segment === segment.trim() &&
          !hasControl(segment),
      )
  );
}
export function validateFormValue(field: PdfFormField, value: FormValue): void {
  if (value === null) return;
  const validText = (text: string) =>
    text.length <= (field.maxLength ?? formPolicy.text) &&
    text.length <= formPolicy.text &&
    !hasControl(text, field.kind === 'multiline');
  let valid = false;
  switch (field.kind) {
    case 'text':
    case 'multiline':
      valid = typeof value === 'string' && validText(value);
      break;
    case 'combo':
    case 'list': {
      const values = typeof value === 'string' ? [value] : value;
      valid =
        ((field.kind === 'list' && field.multiple) ||
          typeof value === 'string') &&
        values.length <= formPolicy.options &&
        new Set(values).size === values.length &&
        values.every(
          (entry) =>
            validText(entry) &&
            ((field.kind === 'combo' && field.custom) ||
              field.options.some((option) => option.value === entry)),
        );
      break;
    }
    case 'checkbox':
    case 'radio':
      valid =
        typeof value === 'string' &&
        field.widgets.some((widget) => widget.exportValue === value);
      break;
  }
  if (!valid) throw new MutationError('invalid-operation');
}
export function validateFormField(
  field: PdfFormField,
  pageCount: number,
): void {
  if (
    !validFormName(field.name) ||
    field.label.length > formPolicy.name ||
    !formFieldKinds.some((kind) => kind === field.kind) ||
    !field.widgets.length ||
    field.widgets.length > formPolicy.widgets ||
    field.options.length > formPolicy.options ||
    (field.topIndex !== undefined &&
      (field.kind !== 'list' ||
        !Number.isSafeInteger(field.topIndex) ||
        field.topIndex < 0 ||
        field.topIndex >= Math.max(1, field.options.length))) ||
    (field.maxLength !== null &&
      (!Number.isSafeInteger(field.maxLength) ||
        field.maxLength < 1 ||
        field.maxLength > formPolicy.text)) ||
    (field.multiple && field.kind !== 'list') ||
    (field.comb && (field.kind !== 'text' || field.maxLength === null)) ||
    (field.custom && field.kind !== 'combo')
  )
    throw new MutationError('invalid-operation');
  const exportValues = new Set<string>();
  for (const option of field.options) {
    if (
      !option.value ||
      option.value.length > formPolicy.optionLength ||
      option.label.length > formPolicy.optionLength ||
      exportValues.has(option.value) ||
      hasControl(option.value + option.label)
    )
      throw new MutationError('invalid-operation');
    exportValues.add(option.value);
  }
  const ids = new Set<string>(),
    states = new Set<string>();
  for (const widget of field.widgets) {
    const [x, y, right, top] = widget.box;
    if (
      ids.has(widget.id) ||
      !Number.isInteger(widget.pageIndex) ||
      widget.pageIndex < 0 ||
      widget.pageIndex >= pageCount ||
      (widget.pageId !== undefined &&
        !/^[1-9][0-9]{0,15}$/u.test(widget.pageId)) ||
      (widget.sourceAppearance !== undefined &&
        !/^[1-9][0-9]{0,15}R[0-9]{0,8}$/u.test(widget.sourceAppearance)) ||
      widget.box.some((n) => !Number.isFinite(n) || Math.abs(n) > 200_000) ||
      (widget.rotation !== undefined &&
        ![0, 90, 180, 270].includes(widget.rotation)) ||
      right <= x ||
      top <= y
    )
      throw new MutationError('invalid-operation');
    ids.add(widget.id);
    if (field.kind === 'checkbox' || field.kind === 'radio') {
      const state = widget.exportValue;
      if (
        !state ||
        state === 'Off' ||
        state.length > formPolicy.optionLength ||
        hasControl(state) ||
        (field.kind === 'radio' && states.has(state))
      )
        throw new MutationError('invalid-operation');
      states.add(state);
    }
  }
  if (field.kind === 'checkbox' && states.size !== 1)
    throw new MutationError('invalid-operation');
  if (field.style) {
    const { font, size, color, fill, border, borderWidth, alignment } =
      field.style;
    if (
      !['sans', 'serif'].includes(font) ||
      !['left', 'center', 'right'].includes(alignment) ||
      !Number.isFinite(size) ||
      size < 0 ||
      size > 144 ||
      !Number.isFinite(borderWidth) ||
      borderWidth < 0 ||
      borderWidth > 20 ||
      !/^#[0-9a-f]{6}$/iu.test(color) ||
      [fill, border].some(
        (item) => item !== null && !/^#[0-9a-f]{6}$/iu.test(item),
      )
    )
      throw new MutationError('invalid-operation');
  }
  validateFormValue(field, field.value);
  validateFormValue(field, field.defaultValue);
}

/** Project the values of a field when only some of its widgets survive. */
export function withFormWidgets(
  field: PdfFormField,
  widgets: readonly FormWidget[],
): PdfFormField {
  const choose = (value: FormValue) =>
    (field.kind === 'radio' || field.kind === 'checkbox') &&
    !widgets.some((widget) => widget.exportValue === value)
      ? null
      : value;
  return {
    ...field,
    widgets,
    value: choose(field.value),
    defaultValue: choose(field.defaultValue),
  };
}

export function applyFormPlan(
  source: readonly PdfFormField[],
  plan: FormPlan,
): readonly PdfFormField[] {
  const fields = new Map(source.map((field) => [field.id, field]));
  for (const change of plan) {
    if (change.field && !change.flatten) fields.set(change.id, change.field);
    else fields.delete(change.id);
  }
  return [...fields.values()];
}

export function validateFormPlan(
  source: readonly PdfFormField[],
  plan: FormPlan,
  pageCount: number,
): void {
  if (
    plan.length > formPolicy.fields ||
    JSON.stringify(plan).length > formPolicy.planBytes
  )
    throw new MutationError('memory-pressure');
  const original = new Map(source.map((field) => [field.id, field]));
  const changes = new Set<string>();
  for (const { id, field, flatten } of plan) {
    const prior = original.get(id);
    if (
      changes.has(id) ||
      (field && field.id !== id) ||
      (!prior &&
        (!field ||
          !/^(?:new-[1-9][0-9]*|copy-[1-9][0-9]*-[1-9][0-9]*)$/u.test(id))) ||
      (prior && !prior.editable && !prior.configurable) ||
      (flatten && (!field || prior?.kind === 'signature'))
    )
      throw new MutationError('invalid-operation');
    changes.add(id);
    if (field) validateFormField(field, pageCount);
    if (
      prior &&
      !prior.configurable &&
      (!field ||
        flatten ||
        JSON.stringify({ ...prior, value: null }) !==
          JSON.stringify({ ...field, value: null }))
    )
      throw new MutationError('invalid-operation');
    if (prior && field && prior.kind !== field.kind)
      throw new MutationError('invalid-operation');
  }
  const output = applyFormPlan(source, plan);
  if (
    output.length > formPolicy.fields ||
    output.reduce((total, field) => total + field.widgets.length, 0) >
      formPolicy.widgets
  )
    throw new MutationError('memory-pressure');
  const names = output.map((field) => field.name).sort();
  if (names.some((name, index) => index > 0 && name === names[index - 1]))
    throw new MutationError('invalid-operation');
  const namesSet = new Set(names);
  for (const name of names) {
    for (
      let dot = name.indexOf('.');
      dot >= 0;
      dot = name.indexOf('.', dot + 1)
    ) {
      if (namesSet.has(name.slice(0, dot)))
        throw new MutationError('invalid-operation');
    }
  }
}
