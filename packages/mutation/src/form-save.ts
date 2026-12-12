import fontkit from '@pdf-lib/fontkit';
import {
  CompatibilityError,
  MutationError,
  defaultFormStyle,
  formValuesEqual,
  transformBox,
  validateFormPlan,
  type FormPlan,
  type FormValue,
  type PdfFormField,
  type FormWidget,
} from '@pdf/pdf-core';
import {
  PDFArray,
  PDFCheckBox,
  PDFDict,
  type PDFDocument,
  PDFDropdown,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFOptionList,
  PDFRadioGroup,
  PDFRef,
  PDFStream,
  PDFTextField,
  PDFWidgetAnnotation,
  StandardFonts,
  TextAlignment,
  degrees,
  type PDFField,
  type PDFFont,
} from 'pdf-lib';
import { key } from './compatibility';
import { countIndirectReferences } from './annotation-save';
import { readFormGraph } from './form-read';
import type { FontProvider } from './text-layout';

const flags = {
  readOnly: 1,
  required: 2,
  multiline: 1 << 12,
  edit: 1 << 18,
  multi: 1 << 21,
};
const stateName = (name: string) => PDFName.of(name);
const string = (value: string) => PDFHexString.fromText(value);
type Target = ReturnType<typeof readFormGraph>['fields'][number];
type WidgetTarget = Target['widgets'][number];

function createField(pdf: PDFDocument, field: PdfFormField): PDFField {
  const form = pdf.getForm();
  const create = {
    text: () => form.createTextField(field.name),
    multiline: () => form.createTextField(field.name),
    checkbox: () => form.createCheckBox(field.name),
    radio: () => form.createRadioGroup(field.name),
    combo: () => form.createDropdown(field.name),
    list: () => form.createOptionList(field.name),
  };
  if (field.kind === 'signature' || field.kind === 'unsupported')
    throw new MutationError('invalid-operation');
  return create[field.kind]();
}

function rectangle(widget: FormWidget) {
  const [x, y, right, top] = widget.box;
  return { x, y, width: right - x, height: top - y };
}

function addWidget(
  pdf: PDFDocument,
  field: PDFField,
  model: FormWidget,
  font: PDFFont | undefined,
): WidgetTarget {
  const page = pdf.getPage(model.pageIndex);
  const options = {
    ...rectangle(model),
    borderWidth: 0,
    rotate: degrees(model.rotation ?? 0),
    ...(font ? { font } : {}),
  };
  if (field instanceof PDFRadioGroup)
    field.addOptionToPage(model.exportValue!, page, options);
  else if (
    field instanceof PDFCheckBox ||
    field instanceof PDFTextField ||
    field instanceof PDFDropdown ||
    field instanceof PDFOptionList
  )
    field.addToPage(page, options);
  else throw new MutationError('invalid-operation');
  const ref = field.acroField.Kids()?.asArray().at(-1);
  if (!(ref instanceof PDFRef)) throw new MutationError('invalid-output');
  const dict = pdf.context.lookup(ref, PDFDict);
  const widget = PDFWidgetAnnotation.fromDict(dict);
  widget.setRectangle(rectangle(model));
  const state = widget.getOnValue()?.decodeText();
  return {
    ref,
    dict,
    widget: { ...model, ...(state ? { onState: state } : {}) },
  };
}

function removeWidget(
  pdf: PDFDocument,
  field: PDFField,
  original: WidgetTarget,
  detached: Set<PDFRef>,
): void {
  if (original.dict.has(key('StructParent')))
    throw new CompatibilityError('tagged');
  pdf.getPage(original.widget.pageIndex).node.removeAnnot(original.ref);
  const kids = field.acroField.Kids();
  const index = kids?.indexOf(original.ref);
  if (index !== undefined && kids) kids.remove(index);
  detached.add(original.ref);
}

function removeField(
  pdf: PDFDocument,
  field: PDFField,
  models: readonly WidgetTarget[],
  detached: Set<PDFRef>,
): void {
  for (const model of models) removeWidget(pdf, field, model, detached);
  const parent = field.acroField.dict.lookup(key('Parent'));
  const children =
    parent instanceof PDFDict
      ? parent.lookup(key('Kids'))
      : pdf.catalog
          .lookupMaybe(key('AcroForm'), PDFDict)
          ?.lookup(key('Fields'));
  if (!(children instanceof PDFArray))
    throw new MutationError('invalid-output');
  const index = children.indexOf(field.ref);
  if (index === undefined) throw new MutationError('invalid-output');
  children.remove(index);
  detached.add(field.ref);
  // Prune only empty ancestor entries from the active tree. Existing unrelated indirect
  // references remain valid and serialization verifies their original bytes.
  let current = parent;
  let childArray = children;
  let childRef = field.acroField.dict.get(key('Parent'));
  while (
    current instanceof PDFDict &&
    childRef instanceof PDFRef &&
    childArray.size() === 0
  ) {
    const ancestor = current.lookup(key('Parent'));
    const siblings =
      ancestor instanceof PDFDict
        ? ancestor.lookup(key('Kids'))
        : pdf.catalog
            .lookupMaybe(key('AcroForm'), PDFDict)
            ?.lookup(key('Fields'));
    if (!(siblings instanceof PDFArray))
      throw new MutationError('invalid-output');
    const at = siblings.indexOf(childRef);
    if (at === undefined) throw new MutationError('invalid-output');
    siblings.remove(at);
    detached.add(childRef);
    childRef = current.get(key('Parent'));
    current = ancestor;
    childArray = siblings;
  }
}

function syncWidgets(
  pdf: PDFDocument,
  field: PDFField,
  model: PdfFormField,
  previous: Target | undefined,
  font: PDFFont | undefined,
  detached: Set<PDFRef>,
): WidgetTarget[] {
  const original = new Map(
    previous?.widgets.map((widget) => [widget.widget.id, widget]),
  );
  const result = model.widgets.map((widget) => {
    const prior = original.get(widget.id);
    if (!prior) {
      if (previous?.widgets.some(({ ref }) => ref === field.ref))
        throw new MutationError('unsupported-feature');
      return addWidget(pdf, field, widget, font);
    }
    original.delete(widget.id);
    if (widget.pageIndex !== prior.widget.pageIndex) {
      if (prior.dict.has(key('StructParent')))
        throw new CompatibilityError('tagged');
      const destination = pdf.getPage(widget.pageIndex);
      pdf.getPage(prior.widget.pageIndex).node.removeAnnot(prior.ref);
      destination.node.addAnnot(prior.ref);
      PDFWidgetAnnotation.fromDict(prior.dict).setP(destination.ref);
    }
    const annotation = PDFWidgetAnnotation.fromDict(prior.dict);
    if (JSON.stringify(widget.box) !== JSON.stringify(prior.widget.box))
      annotation.setRectangle(rectangle(widget));
    if ((widget.rotation ?? 0) !== (prior.widget.rotation ?? 0))
      annotation
        .getOrCreateAppearanceCharacteristics()
        .setRotation(widget.rotation ?? 0);
    const state = prior.widget.onState;
    return {
      ...prior,
      widget: { ...widget, ...(state ? { onState: state } : {}) },
    };
  });
  for (const removed of original.values()) {
    if (removed.ref === field.ref)
      throw new MutationError('unsupported-feature');
    removeWidget(pdf, field, removed, detached);
  }
  if (!result.some(({ ref }) => ref === field.ref))
    field.acroField.dict.set(
      key('Kids'),
      pdf.context.obj(result.map(({ ref }) => ref)),
    );
  if (field instanceof PDFRadioGroup) {
    field.acroField.dict.set(
      key('Opt'),
      pdf.context.obj(result.map(({ widget }) => string(widget.exportValue!))),
    );
  }
  return result;
}

function syncCheckboxStates(field: PDFCheckBox, widgets: WidgetTarget[]): void {
  if (
    widgets.some(({ dict }) => !PDFWidgetAnnotation.fromDict(dict).getOnValue())
  )
    field.updateAppearances();
  for (const [index, target] of widgets.entries()) {
    const { exportValue } = target.widget;
    const annotation = PDFWidgetAnnotation.fromDict(target.dict);
    const state = annotation.getOnValue();
    if (!state || !exportValue) throw new MutationError('invalid-output');
    if (state.decodeText() !== exportValue) {
      const normal = annotation.getAppearances()?.normal;
      if (!(normal instanceof PDFDict))
        throw new MutationError('invalid-output');
      const appearance = normal.get(state);
      if (!appearance || normal.has(stateName(exportValue)))
        throw new MutationError('invalid-output');
      normal.delete(state);
      normal.set(stateName(exportValue), appearance);
    }
    widgets[index] = {
      ...target,
      widget: { ...target.widget, onState: exportValue },
    };
  }
}

export function verifyFormEdits(pdf: PDFDocument, plan: FormPlan): void {
  const graph = readFormGraph(pdf);
  if (graph.status !== 'ready') throw new MutationError('invalid-output');
  const byName = new Map(graph.fields.map((node) => [node.field.name, node]));
  for (const change of plan) {
    const field = change.field;
    if (!field || change.flatten) {
      if (
        graph.fields.some((node) => node.field.id === change.id) ||
        (field && byName.has(field.name))
      )
        throw new MutationError('invalid-output');
      continue;
    }
    const node = byName.get(field.name);
    const normalize = (value: FormValue): FormValue =>
      field.kind === 'list' && field.multiple
        ? typeof value === 'string'
          ? [value]
          : (value ?? [])
        : value === ''
          ? null
          : value;
    if (
      !node ||
      node.field.kind !== field.kind ||
      node.field.widgets.length !== field.widgets.length ||
      !formValuesEqual(normalize(node.field.value), normalize(field.value)) ||
      !formValuesEqual(
        normalize(node.field.defaultValue),
        normalize(field.defaultValue),
      ) ||
      node.field.required !== field.required ||
      node.field.readOnly !== field.readOnly ||
      (node.field.topIndex ?? 0) !== (field.topIndex ?? 0)
    )
      throw new MutationError('invalid-output');
    for (const [index, { widget, dict }] of node.widgets.entries()) {
      const expected = field.widgets[index]!;
      if (
        widget.pageIndex !== expected.pageIndex ||
        (widget.rotation ?? 0) !== (expected.rotation ?? 0) ||
        widget.exportValue !== expected.exportValue ||
        widget.box.some(
          (value, axis) => Math.abs(value - expected.box[axis]!) > 0.0001,
        )
      )
        throw new MutationError('invalid-output');
      const appearance = PDFWidgetAnnotation.fromDict(dict);
      const normal = appearance.getAppearances()?.normal;
      if (field.kind === 'checkbox' || field.kind === 'radio') {
        const active =
          field.value === widget.exportValue
            ? (widget.onState ?? 'Off')
            : 'Off';
        if (
          !(normal instanceof PDFDict) ||
          !normal.has(key(active)) ||
          appearance.getAppearanceState()?.decodeText() !== active
        )
          throw new MutationError('invalid-output');
      } else if (
        !(normal instanceof PDFStream) &&
        !(
          pdf.context.lookup(appearance.getNormalAppearance()) instanceof
          PDFStream
        )
      )
        throw new MutationError('invalid-output');
    }
  }
}

function writeValue(
  pdf: PDFDocument,
  field: PDFField,
  model: PdfFormField,
  widgets: WidgetTarget[],
  value: FormValue,
  target: 'V' | 'DV',
) {
  const dict = field.acroField.dict;
  if (field instanceof PDFCheckBox || field instanceof PDFRadioGroup) {
    const selected = widgets.find(
      ({ widget }) => value !== null && widget.exportValue === value,
    )?.widget.onState;
    dict.set(key(target), stateName(selected ?? 'Off'));
    if (target === 'V') {
      for (const { dict: widgetDict, widget } of widgets) {
        PDFWidgetAnnotation.fromDict(widgetDict).setAppearanceState(
          stateName(
            selected &&
              (field instanceof PDFCheckBox || widget.exportValue === value)
              ? (widget.onState ?? selected)
              : 'Off',
          ),
        );
      }
    }
    return;
  }
  const values = typeof value === 'string' ? [value] : (value ?? []);
  if (values.length > 1 || (model.kind === 'list' && model.multiple))
    dict.set(key(target), pdf.context.obj(values.map(string)));
  else dict.set(key(target), string(values[0] ?? ''));
  if (
    !values.length &&
    target === 'V' &&
    (field instanceof PDFDropdown || field instanceof PDFOptionList)
  )
    dict.delete(key('V'));
  if (value === null && target === 'DV') dict.delete(key('DV'));
  if (
    target === 'V' &&
    (field instanceof PDFDropdown || field instanceof PDFOptionList)
  ) {
    const indices = values
      .flatMap((entry) => {
        const index = model.options.findIndex(
          (option) => option.value === entry,
        );
        return index < 0 ? [] : [index];
      })
      .sort((left, right) => left - right);
    if (indices.length) dict.set(key('I'), pdf.context.obj(indices));
    else dict.delete(key('I'));
  }
}

function parseColor(hex: string): [number, number, number] {
  return [1, 3, 5].map(
    (offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255,
  ) as [number, number, number];
}

function styleWidget(dict: PDFDict, style: NonNullable<PdfFormField['style']>) {
  const widget = PDFWidgetAnnotation.fromDict(dict);
  const appearance = widget.getOrCreateAppearanceCharacteristics();
  if (style.fill) appearance.setBackgroundColor(parseColor(style.fill));
  else appearance.dict.delete(key('BG'));
  if (style.border) appearance.setBorderColor(parseColor(style.border));
  else appearance.dict.delete(key('BC'));
  widget.getOrCreateBorderStyle().setWidth(style.borderWidth);
  widget.setDefaultAppearance(
    `${parseColor(style.color).join(' ')} rg /Helv ${style.size} Tf`,
  );
}

function updateFlags(field: PDFField, model: PdfFormField) {
  const acro = field.acroField;
  acro.setFlagTo(flags.readOnly, model.readOnly);
  acro.setFlagTo(flags.required, model.required);
  if (field instanceof PDFTextField) {
    acro.setFlagTo(flags.multiline, model.kind === 'multiline');
    if (model.maxLength !== null)
      acro.dict.set(key('MaxLen'), PDFNumber.of(model.maxLength));
    else acro.dict.delete(key('MaxLen'));
  }
  if (field instanceof PDFDropdown) acro.setFlagTo(flags.edit, model.custom);
  if (field instanceof PDFOptionList) {
    acro.setFlagTo(flags.multi, model.multiple);
    if (model.topIndex !== undefined)
      acro.dict.set(key('TI'), PDFNumber.of(model.topIndex));
  }
  if (field instanceof PDFDropdown || field instanceof PDFOptionList)
    field.acroField.setOptions(
      model.options.map((option) => ({
        value: string(option.value),
        display: string(option.label),
      })),
    );
}

function updateAppearances(
  field: PDFField,
  model: PdfFormField,
  font: PDFFont,
  configuration: boolean,
) {
  if (field instanceof PDFTextField) {
    if (model.style && configuration)
      field.setAlignment(
        {
          left: TextAlignment.Left,
          center: TextAlignment.Center,
          right: TextAlignment.Right,
        }[model.style.alignment],
      );
    field.updateAppearances(font);
  } else if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
    // pdf-lib's appearance providers lay out display strings. Keep the persisted
    // value as the PDF export value even when it differs from the display label.
    const dict = field.acroField.dict,
      value = dict.get(key('V'));
    const selected = field
      .getSelected()
      .map((entry) =>
        string(
          model.options.find((option) => option.value === entry)?.label ??
            entry,
        ),
      );
    if (selected.length)
      dict.set(
        key('V'),
        selected.length === 1 ? selected[0]! : field.doc.context.obj(selected),
      );
    try {
      field.updateAppearances(font);
    } finally {
      if (value) dict.set(key('V'), value);
      else dict.delete(key('V'));
    }
  }
}

function flattenedAppearance(pdf: PDFDocument, target: WidgetTarget) {
  const widget = PDFWidgetAnnotation.fromDict(target.dict);
  const appearance = widget.getAppearances()?.normal;
  const stream =
    appearance instanceof PDFDict
      ? appearance.get(widget.getAppearanceState() ?? key('Off'))
      : widget.getNormalAppearance();
  const resolved = pdf.context.lookup(stream);
  if (!(resolved instanceof PDFStream))
    throw new MutationError('invalid-output');
  const numbers = (label: string, length: number) => {
    const array = resolved.dict.lookup(key(label));
    if (!array && label === 'Matrix') return [1, 0, 0, 1, 0, 0];
    if (!(array instanceof PDFArray) || array.size() !== length)
      throw new MutationError('invalid-output');
    const parts = array
      .asArray()
      .map((raw) => pdf.context.lookup(raw, PDFNumber).asNumber());
    if (parts.some((part) => !Number.isFinite(part)))
      throw new MutationError('invalid-output');
    return parts;
  };
  const bounds = transformBox(
    numbers('Matrix', 6) as [number, number, number, number, number, number],
    numbers('BBox', 4) as [number, number, number, number],
  );
  const w = bounds[2] - bounds[0],
    h = bounds[3] - bounds[1];
  if (w <= 0 || h <= 0) throw new MutationError('invalid-output');
  const rect = rectangle(target.widget),
    x = rect.width / w,
    y = rect.height / h;
  if (!Number.isFinite(x) || !Number.isFinite(y))
    throw new MutationError('invalid-output');
  const ref =
    stream instanceof PDFRef ? stream : pdf.context.register(resolved);
  const matrix = [x, 0, 0, y, rect.x - x * bounds[0], rect.y - y * bounds[1]]
    .map((part) => PDFNumber.of(part).toString())
    .join(' ');
  return { ref, matrix };
}

function appendFlattenedPage(
  pdf: PDFDocument,
  pageIndex: number,
  appearances: readonly ReturnType<typeof flattenedAppearance>[],
) {
  const page = pdf.getPage(pageIndex);
  const context = pdf.context;
  const resources = page.node.Resources()?.clone(context) ?? context.obj({});
  const xObjects =
    resources.lookupMaybe(key('XObject'), PDFDict)?.clone(context) ??
    context.obj({});
  let n = 0;
  const operators = appearances.map(({ ref, matrix }) => {
    let resource: PDFName;
    do {
      resource = key(`PDFNekoWidget${n++}`);
    } while (xObjects.has(resource));
    xObjects.set(resource, ref);
    return `q\n${matrix} cm\n${resource} Do\nQ\n`;
  });
  resources.set(key('XObject'), xObjects);
  page.node.set(key('Resources'), resources);
  const original = page.node.get(key('Contents'));
  const resolvedContents = context.lookup(original);
  const contents =
    resolvedContents instanceof PDFArray
      ? resolvedContents.asArray()
      : original
        ? [original]
        : [];
  page.node.set(
    key('Contents'),
    context.obj([
      context.register(context.stream('q\n')),
      ...contents,
      context.register(context.flateStream('\nQ\n' + operators.join(''))),
    ]),
  );
}

export async function applyFormEdits(
  pdf: PDFDocument,
  plan: FormPlan,
  provideFont?: FontProvider,
): Promise<void> {
  const graph = readFormGraph(pdf);
  if (graph.status !== 'ready') throw new MutationError('unsupported-feature');
  validateFormPlan(
    graph.fields.map(({ field }) => field),
    plan,
    pdf.getPageCount(),
  );
  const original = new Map(
    graph.fields.map((entry) => [entry.field.id, entry]),
  );
  const existing = new Map(
    pdf
      .getForm()
      .getFields()
      .map((field) => [field.ref.toString(), field]),
  );
  const fonts = new Map<string, Promise<PDFFont>>();
  const glyphCache = new Map<PDFFont, Set<number>>();
  const detached = new Set<PDFRef>();
  const flattened = new Map<number, ReturnType<typeof flattenedAppearance>[]>();
  function fontFor(model: PdfFormField): Promise<PDFFont> {
    const kind = model.style?.font ?? 'sans';
    const texts = [
      model.value,
      model.defaultValue,
      ...model.options.map((option) => option.label),
    ].flatMap((entry) => (typeof entry === 'string' ? [entry] : (entry ?? [])));
    const unicode = texts.some((text) =>
      Array.from(text).some((char) => char.charCodeAt(0) > 127),
    );
    const id = unicode ? 'unicode' : kind;
    let expected = fonts.get(id);
    if (!expected) {
      expected = unicode
        ? (async () => {
            if (!provideFont) throw new MutationError('unsupported-feature');
            pdf.registerFontkit(fontkit);
            return pdf.embedFont(
              await provideFont('NotoSansCJKjp-Regular.ttf'),
              { subset: true },
            );
          })()
        : pdf.embedFont(
            kind === 'serif'
              ? StandardFonts.TimesRoman
              : StandardFonts.Helvetica,
          );
      fonts.set(id, expected);
    }
    return expected.then((font) => {
      let glyphs = glyphCache.get(font);
      if (!glyphs)
        glyphCache.set(font, (glyphs = new Set(font.getCharacterSet())));
      for (const text of texts)
        for (const char of text)
          if (
            char !== '\n' &&
            char !== '\t' &&
            !glyphs.has(char.codePointAt(0)!)
          )
            throw new MutationError('unsupported-feature');
      return font;
    });
  }
  for (const change of plan) {
    const before = original.get(change.id);
    const old = existing.get(change.id);
    if (before && !old) throw new MutationError('unsupported-feature');
    if (!change.field) {
      removeField(pdf, old!, before!.widgets, detached);
      continue;
    }
    const model = change.field;
    if (before && model.name !== before.field.name) {
      const parentPath = (name: string) =>
        name.split('.').slice(0, -1).join('.');
      if (parentPath(model.name) !== parentPath(before.field.name))
        throw new MutationError('unsupported-feature');
      old!.acroField.dict.set(key('T'), string(model.name.split('.').at(-1)!));
    }
    const field = old ?? createField(pdf, model);
    const font =
      field instanceof PDFCheckBox || field instanceof PDFRadioGroup
        ? undefined
        : await fontFor(model);
    const configuration =
      !before ||
      JSON.stringify({ ...before.field, value: null }) !==
        JSON.stringify({ ...model, value: null });
    if (
      before?.field.readOnly &&
      model.readOnly &&
      !formValuesEqual(before.field.value, model.value)
    )
      throw new MutationError('invalid-operation');
    if (configuration) {
      updateFlags(field, model);
      field.acroField.dict.set(key('TU'), string(model.label || model.name));
    }
    const widgets = configuration
      ? syncWidgets(pdf, field, model, before, font, detached)
      : [...before!.widgets];
    const style = model.style ?? (!before ? defaultFormStyle : undefined);
    if (style && configuration) {
      for (const target of widgets) styleWidget(target.dict, style);
    }
    if (field instanceof PDFCheckBox) syncCheckboxStates(field, widgets);
    if (configuration)
      writeValue(pdf, field, model, widgets, model.defaultValue, 'DV');
    writeValue(pdf, field, model, widgets, model.value, 'V');
    if (field instanceof PDFCheckBox || field instanceof PDFRadioGroup) {
      if (style && configuration) {
        if (field instanceof PDFCheckBox) field.updateAppearances();
        else field.updateAppearances();
        writeValue(pdf, field, model, widgets, model.value, 'V');
      }
      if (
        widgets.some(
          ({ dict }) =>
            !(
              PDFWidgetAnnotation.fromDict(dict).getAppearances()
                ?.normal instanceof PDFDict
            ),
        )
      )
        throw new MutationError('invalid-output');
    } else if (font) {
      updateAppearances(field, model, font, configuration);
      const acroform = pdf.catalog.lookupMaybe(key('AcroForm'), PDFDict)!;
      const resources =
        acroform.lookupMaybe(key('DR'), PDFDict) ?? pdf.context.obj({});
      const fonts =
        resources.lookupMaybe(key('Font'), PDFDict) ?? pdf.context.obj({});
      // The regenerated DA uses the embedded font name. Preserve existing resource
      // entries and allocate an alias if the source already owns that name.
      let resource = font.name;
      for (
        let i = 1;
        fonts.has(key(resource)) && fonts.get(key(resource)) !== font.ref;
        i++
      )
        resource = `PDFNekoField${i}`;
      fonts.set(key(resource), font.ref);
      resources.set(key('Font'), fonts);
      acroform.set(key('DR'), resources);
      const previousDa = field.acroField.getDefaultAppearance() ?? '';
      const appearance = previousDa.replace(
        /\/[^\s]+(\s+[0-9.]+\s+Tf)/u,
        `/${resource}$1`,
      );
      field.acroField.setDefaultAppearance(
        appearance.includes(' Tf') ? appearance : `0 g /${resource} 12 Tf`,
      );
      for (const { dict } of widgets) {
        const widget = PDFWidgetAnnotation.fromDict(dict);
        const da = widget.getDefaultAppearance();
        if (da)
          widget.setDefaultAppearance(
            da.replace(/\/[^\s]+(\s+[0-9.]+\s+Tf)/u, `/${resource}$1`),
          );
        if (
          !(widget.getAppearances()?.normal instanceof PDFStream) &&
          !(
            pdf.context.lookup(widget.getNormalAppearance()) instanceof
            PDFStream
          )
        )
          throw new MutationError('invalid-output');
      }
    }
    if (change.flatten) {
      for (const target of widgets) {
        const index = target.widget.pageIndex;
        const appearance = flattenedAppearance(pdf, target);
        const page = flattened.get(index);
        if (page) page.push(appearance);
        else flattened.set(index, [appearance]);
      }
      removeField(pdf, field, widgets, detached);
    }
  }
  if (detached.size) {
    const refs = countIndirectReferences(pdf, detached, detached);
    // Some writers leave inactive ancestors in the file that still reference
    // detached fields. Keep the entire detached group if removing it could
    // invalidate any indirect reference.
    if (!refs.size) for (const ref of detached) pdf.context.delete(ref);
  }
  for (const [page, appearances] of flattened)
    appendFlattenedPage(pdf, page, appearances);
}
