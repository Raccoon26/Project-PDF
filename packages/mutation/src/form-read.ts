import {
  MutationError,
  formPolicy,
  defaultFormStyle,
  validFormName,
  validateFormField,
  type FormKind,
  type FormOption,
  type FormStyle,
  type FormValue,
  type FormWidget,
  type PdfFormField,
  type PdfForms,
  type PageBox,
} from '@pdf/pdf-core';
import {
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRef,
  PDFString,
  PDFWidgetAnnotation,
  type PDFDocument,
  type PDFObject,
} from 'pdf-lib';
import { key, nameOf } from './compatibility';
import { widgetLayerVisibility } from './form-layers';

const allowedKeys = [
  'FT',
  'Ff',
  'V',
  'DV',
  'Opt',
  'MaxLen',
  'TU',
  'DA',
  'Q',
  'TI',
  'AA',
  'A',
] as const;
type Attributes = Partial<Record<(typeof allowedKeys)[number], PDFObject>>;
const flag = {
  readOnly: 1,
  required: 2,
  multiline: 1 << 12,
  password: 1 << 13,
  radio: 1 << 15,
  push: 1 << 16,
  combo: 1 << 17,
  edit: 1 << 18,
  file: 1 << 20,
  multi: 1 << 21,
  rich: 1 << 25,
  comb: 1 << 24,
};
export function readFormText(
  value: PDFObject | undefined,
  limit: number = formPolicy.text,
): string | undefined {
  if (!(value instanceof PDFString || value instanceof PDFHexString)) return;
  if (value.asString().length > limit * 8 + 16) return;
  const text = value.decodeText();
  return text.length <= limit ? text : undefined;
}
function kindOf(type: string | undefined, flags: number): FormKind {
  if (type === 'Sig') return 'signature';
  if (type === 'Tx')
    return flags & (flag.password | flag.file | flag.rich)
      ? 'unsupported'
      : flags & flag.multiline
        ? 'multiline'
        : 'text';
  if (type === 'Btn')
    return flags & flag.push
      ? 'unsupported'
      : flags & flag.radio
        ? 'radio'
        : 'checkbox';
  if (type === 'Ch') return flags & flag.combo ? 'combo' : 'list';
  return 'unsupported';
}
function optionsOf(
  pdf: PDFDocument,
  entry: PDFObject | undefined,
): readonly FormOption[] {
  if (!entry) return [];
  if (!(entry instanceof PDFArray) || entry.size() > formPolicy.options)
    throw new MutationError('invalid-pdf');
  return entry.asArray().map((raw) => {
    const option = pdf.context.lookup(raw);
    const value = readFormText(
      option instanceof PDFArray ? option.lookup(0) : option,
      formPolicy.optionLength,
    );
    const label =
      option instanceof PDFArray
        ? readFormText(option.lookup(1), formPolicy.optionLength)
        : value;
    if (value === undefined || label === undefined)
      throw new MutationError('invalid-pdf');
    return { value, label };
  });
}
function valueOf(
  pdf: PDFDocument,
  kind: FormKind,
  value: PDFObject | undefined,
  widgets: readonly FormWidget[],
): FormValue {
  if (!value) return null;
  if (kind === 'checkbox' || kind === 'radio') {
    const on =
      value instanceof PDFName ? value.decodeText() : readFormText(value);
    if (on === 'Off' || !on) return null;
    return widgets.find((widget) => widget.onState === on)?.exportValue ?? on;
  }
  if (kind === 'signature' || kind === 'unsupported') return null;
  if (kind === 'list' && value instanceof PDFArray) {
    if (value.size() > formPolicy.options)
      throw new MutationError('invalid-pdf');
    return value.asArray().map((item) => {
      const text = readFormText(
        pdf.context.lookup(item),
        formPolicy.optionLength,
      );
      if (text === undefined) throw new MutationError('invalid-pdf');
      return text;
    });
  }
  const text = readFormText(value);
  if (text === undefined) throw new MutationError('invalid-pdf');
  return text.replace(/\r\n?/gu, '\n');
}
export interface FieldNode {
  readonly field: PdfFormField;
  readonly ref: PDFRef;
  readonly dict: PDFDict;
  readonly attributes: Attributes;
  readonly widgets: readonly {
    ref: PDFRef;
    dict: PDFDict;
    widget: FormWidget;
  }[];
}
export interface FormGraph {
  readonly calculationOrder?: readonly PDFRef[];
  readonly fields: readonly FieldNode[];
  readonly status: PdfForms['status'];
}
const busy = (): never => {
  throw new MutationError('invalid-pdf');
};

function cssColor(components: readonly number[] | undefined): string | null {
  if (
    !components ||
    ![1, 3, 4].includes(components.length) ||
    components.some(
      (value) => !Number.isFinite(value) || value < 0 || value > 1,
    )
  )
    return null;
  const color =
    components.length === 1
      ? Array<number>(3).fill(components[0]!)
      : components.length === 4
        ? components
            .slice(0, 3)
            .map((component) => (1 - component) * (1 - components[3]!))
        : components;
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

function readStyle(
  dict: PDFDict,
  attributes: Attributes,
  acroform: PDFDict,
): FormStyle {
  const widget = PDFWidgetAnnotation.fromDict(dict);
  const appearance = widget.getAppearanceCharacteristics();
  const da =
    widget.getDefaultAppearance()?.slice(0, 2048) ??
    readFormText(attributes.DA ?? acroform.lookup(key('DA')), 2048) ??
    '';
  const font = Array.from(da.matchAll(/\/([^\s/]+)\s+([\d.]+)\s+Tf\b/gu)).at(
    -1,
  );
  const fill = Array.from(
    da.matchAll(/([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+rg\b|([\d.]+)\s+g\b/gu),
  ).at(-1);
  const size = font ? Number(font[2]) : defaultFormStyle.size;
  const width = widget.getBorderStyle()?.getWidth() ?? 0;
  const q = attributes.Q ?? acroform.lookup(key('Q'));
  return {
    font: /times|serif/iu.test(font?.[1] ?? '') ? 'serif' : 'sans',
    size:
      Number.isFinite(size) && size >= 0 && size <= 144
        ? size
        : defaultFormStyle.size,
    color:
      cssColor(
        fill
          ? fill[4]
            ? [Number(fill[4])]
            : fill.slice(1, 4).map(Number)
          : undefined,
      ) ?? defaultFormStyle.color,
    fill: cssColor(appearance?.getBackgroundColor()),
    border: cssColor(appearance?.getBorderColor()),
    borderWidth:
      Number.isFinite(width) && width >= 0 && width <= 20 ? width : 0,
    alignment:
      q instanceof PDFNumber && q.asNumber() === 1
        ? 'center'
        : q instanceof PDFNumber && q.asNumber() === 2
          ? 'right'
          : 'left',
  };
}

export function readFormGraph(pdf: PDFDocument): FormGraph {
  const root = pdf.catalog.lookup(key('AcroForm'));
  if (!root) return { status: 'ready', fields: [] };
  if (!(root instanceof PDFDict)) return busy();
  const acroform = root;
  if (root.has(key('XFA'))) return { status: 'xfa', fields: [] };
  const top = root.lookup(key('Fields'));
  if (!(top instanceof PDFArray) || top.size() > formPolicy.fields)
    return busy();
  if (!top.size() && !root.has(key('CO')))
    return { status: 'ready', fields: [] };
  const status = root.has(key('AA')) ? 'actions' : 'ready';
  const owners = new Map<PDFRef, number>();
  let annotationCount = 0;
  for (const [index, page] of pdf.getPages().entries()) {
    const annotations = page.node.lookup(key('Annots'));
    if (!annotations) continue;
    if (!(annotations instanceof PDFArray)) return busy();
    for (const raw of annotations.asArray()) {
      if (++annotationCount > 40_000) return busy();
      if (!(raw instanceof PDFRef)) continue;
      const entry = pdf.context.lookup(raw);
      if (
        !(entry instanceof PDFDict) ||
        nameOf(entry.lookup(key('Subtype'))) !== 'Widget'
      )
        continue;
      if (
        owners.has(raw) ||
        owners.size >= formPolicy.widgets ||
        (entry.has(key('P')) && entry.get(key('P')) !== page.ref)
      )
        return busy();
      owners.set(raw, index);
    }
  }
  const fields: FieldNode[] = [],
    named = new Set<string>(),
    seen = new Set<PDFDict>();
  const pages = pdf.getPages();
  const layerVisible = widgetLayerVisibility(pdf);
  function widget(
    raw: PDFObject,
    dict: PDFDict,
    radioValue?: string,
  ): FieldNode['widgets'][number] {
    if (!(raw instanceof PDFRef) || !owners.has(raw)) return busy();
    const index = owners.get(raw)!;
    const rect = dict.lookup(key('Rect'));
    if (!(rect instanceof PDFArray) || rect.size() !== 4) return busy();
    const coords = rect.asArray().map((part) => {
      const number = pdf.context.lookup(part);
      if (
        !(number instanceof PDFNumber) ||
        !Number.isFinite(number.asNumber()) ||
        Math.abs(number.asNumber()) > 200_000
      )
        return busy();
      return number.asNumber();
    });
    const [x, y, right, top] = coords as [number, number, number, number];
    const box: PageBox = [
      Math.min(x, right),
      Math.min(y, top),
      Math.max(x, right),
      Math.max(y, top),
    ];
    const annotation = PDFWidgetAnnotation.fromDict(dict);
    const state = annotation.getOnValue()?.decodeText();
    const angle = annotation.getAppearanceCharacteristics()?.getRotation();
    const rotation = angle !== undefined ? ((angle % 360) + 360) % 360 : 0;
    if (dict.has(key('P')) && dict.get(key('P')) !== pages[index]!.ref)
      return busy();
    return {
      ref: raw,
      dict,
      widget: {
        id: `${raw.objectNumber}R${raw.generationNumber || ''}`,
        pageIndex: index,
        box,
        ...(!layerVisible(dict) ? { layerHidden: true as const } : {}),
        ...(rotation ? { rotation } : {}),
        ...(state ? { onState: state, exportValue: radioValue ?? state } : {}),
      },
    };
  }
  function walk(
    raw: PDFObject,
    rootName: string,
    inherited: Attributes,
    depth: number,
    parent?: PDFRef,
  ): void {
    if (
      !(raw instanceof PDFRef) ||
      depth > formPolicy.depth ||
      seen.size >= formPolicy.fields + formPolicy.widgets
    )
      return busy();
    const dict = pdf.context.lookup(raw);
    if (
      !(dict instanceof PDFDict) ||
      seen.has(dict) ||
      (parent ? dict.get(key('Parent')) !== parent : dict.has(key('Parent')))
    )
      return busy();
    seen.add(dict);
    const part = readFormText(dict.lookup(key('T')), formPolicy.name);
    const name = part ? [rootName, part].filter(Boolean).join('.') : rootName;
    const attributes = { ...inherited };
    for (const field of allowedKeys) {
      const value = dict.lookup(key(field));
      if (value) attributes[field] = value;
    }
    const kids = dict.lookup(key('Kids'));
    if (
      kids &&
      (!(kids instanceof PDFArray) || kids.size() > formPolicy.widgets)
    )
      return busy();
    const entries = kids instanceof PDFArray ? kids.asArray() : [];
    const children = entries.map((entry) => {
      const value = pdf.context.lookup(entry);
      if (!(value instanceof PDFDict)) return busy();
      return value;
    });
    const bit = attributes.Ff;
    const flags = bit instanceof PDFNumber ? bit.asNumber() : 0;
    if (
      !Number.isInteger(flags) ||
      flags < 0 ||
      flags > 0x7fffffff ||
      (bit && !(bit instanceof PDFNumber))
    )
      return busy();
    const kind = kindOf(nameOf(attributes.FT), flags);
    const hasWidget = nameOf(dict.lookup(key('Subtype'))) === 'Widget';
    const widgetChildren = children.map(
      (child) =>
        nameOf(child.lookup(key('Subtype'))) === 'Widget' &&
        !child.has(key('T')) &&
        !child.has(key('Kids')),
    );
    if (children.length && !widgetChildren.every(Boolean)) {
      if (widgetChildren.some(Boolean) || hasWidget) return busy();
      entries.forEach((entry) => walk(entry, name, attributes, depth + 1, raw));
      return;
    }
    if (
      !part ||
      !validFormName(name) ||
      named.has(name) ||
      fields.length >= formPolicy.fields
    )
      return busy();
    named.add(name);
    let optionData: readonly FormOption[] = [];
    let validValues = true;
    if (kind === 'list' || kind === 'combo' || kind === 'radio') {
      try {
        optionData = optionsOf(pdf, attributes.Opt);
      } catch {
        validValues = false;
      }
    }
    const widgets = hasWidget
      ? [widget(raw, dict)]
      : children.map((child, index) => {
          if (child.get(key('Parent')) !== raw || seen.has(child))
            return busy();
          seen.add(child);
          return widget(
            entries[index]!,
            child,
            kind === 'radio' ? optionData[index]?.value : undefined,
          );
        });
    if (
      kind === 'checkbox' &&
      widgets.length === 1 &&
      !widgets[0]!.widget.onState
    ) {
      const entry = widgets[0]!;
      const states = [attributes.V, attributes.DV, entry.dict.lookup(key('AS'))]
        .filter((value): value is PDFName => value instanceof PDFName)
        .map((value) => value.decodeText())
        .filter((value) => value !== 'Off');
      // A sole widget with no button appearance can be repaired when its
      // declared state is consistent. A completely unset box uses the standard
      // new-field default and does not replace a declared export state.
      if (new Set(states).size <= 1) {
        const on = states[0] ?? 'Yes';
        widgets[0] = {
          ...entry,
          widget: { ...entry.widget, onState: on, exportValue: on },
        };
      }
    }
    const models = widgets.map((entry) => entry.widget);
    let value: FormValue = null,
      defaultValue: FormValue = null;
    try {
      value = valueOf(pdf, kind, attributes.V, models);
      defaultValue = valueOf(pdf, kind, attributes.DV, models);
    } catch {
      validValues = false;
    }
    const prohibited =
      !!(attributes.AA || attributes.A) ||
      widgets
        .map((entry) => entry.dict)
        .some((item) => item.has(key('AA')) || item.has(key('A')));
    const mutable =
      kind !== 'signature' &&
      kind !== 'unsupported' &&
      widgets.length > 0 &&
      validValues &&
      !prohibited &&
      status === 'ready';
    let field: PdfFormField = {
      id: raw.toString(),
      name,
      label: readFormText(attributes.TU, formPolicy.name) ?? name,
      kind,
      value,
      defaultValue,
      widgets: models,
      options: kind === 'radio' ? [] : optionData,
      ...(kind === 'list' && attributes.TI instanceof PDFNumber
        ? { topIndex: attributes.TI.asNumber() }
        : {}),
      required: !!(flags & flag.required),
      readOnly: !!(flags & flag.readOnly),
      editable: mutable && !(flags & flag.readOnly),
      configurable: mutable,
      multiple: kind === 'list' && !!(flags & flag.multi),
      custom: kind === 'combo' && !!(flags & flag.edit),
      ...(kind === 'text' && flags & flag.comb ? { comb: true } : {}),
      maxLength:
        attributes.MaxLen instanceof PDFNumber &&
        (kind === 'text' || kind === 'multiline')
          ? attributes.MaxLen.asNumber()
          : null,
      ...(widgets[0]
        ? { style: readStyle(widgets[0].dict, attributes, acroform) }
        : {}),
    };
    if (mutable)
      try {
        validateFormField(field, pages.length);
      } catch {
        field = { ...field, editable: false, configurable: false };
      }
    fields.push({ field, ref: raw, dict, attributes, widgets });
  }
  top.asArray().forEach((entry) => walk(entry, '', {}, 0));
  const calculationOrder = root.lookup(key('CO'));
  if (calculationOrder === undefined) return { status, fields };
  if (
    !(calculationOrder instanceof PDFArray) ||
    calculationOrder.size() > fields.length
  )
    return busy();
  const terminal = new Set(fields.map(({ ref }) => ref));
  const order: PDFRef[] = [];
  for (const ref of calculationOrder.asArray()) {
    if (!(ref instanceof PDFRef) || !terminal.delete(ref)) return busy();
    order.push(ref);
  }
  return { status, fields, calculationOrder: order };
}

export function inspectForms(
  pdf: PDFDocument,
  protectedDocument = false,
): PdfForms {
  try {
    const graph = readFormGraph(pdf);
    return {
      status:
        protectedDocument && graph.status === 'ready'
          ? 'protected'
          : graph.status,
      fields: graph.fields.map(({ field }) =>
        protectedDocument
          ? { ...field, editable: false, configurable: false }
          : field,
      ),
    };
  } catch {
    return { status: 'invalid', fields: [] };
  }
}
