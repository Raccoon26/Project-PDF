import {
  PDFArray,
  PDFBool,
  PDFDict,
  PDFRef,
  PDFStream,
  type PDFDocument,
  type PDFObject,
} from 'pdf-lib';
import { CompatibilityError } from '@pdf/pdf-core';
import {
  inspectCompatibility,
  key,
  nameOf,
  type Compatibility,
} from './compatibility';
import { readFormGraph, readFormText, type FormGraph } from './form-read';

export const fieldProperties = new Set([
  'FT',
  'Ff',
  'T',
  'TU',
  'TM',
  'V',
  'DV',
  'DA',
  'Q',
  'MaxLen',
  'Opt',
  'I',
  'TI',
]);
export const widgetProperties = new Set([
  'Type',
  'Subtype',
  'Rect',
  'P',
  'Parent',
  'AP',
  'AS',
  'MK',
  'BS',
  'Border',
  'F',
  'H',
  'M',
  'NM',
  'Contents',
  'C',
  'Lang',
  'DA',
  'Q',
  'OC',
]);
const formProperties = new Set([
  'Fields',
  'DR',
  'DA',
  'Q',
  'NeedAppearances',
  'CO',
]);

export interface FormStructure {
  readonly root: PDFDict;
  readonly fields: FormGraph['fields'];
  readonly widgets: ReadonlySet<PDFRef>;
  readonly calculationOrder?: readonly PDFRef[];
}
export type StructuralCompatibility = Compatibility & {
  readonly form?: FormStructure;
};
const reject = (detail: string): never => {
  throw new CompatibilityError('forms-complex', detail);
};

export function readFormStructure(
  pdf: PDFDocument,
  layered = false,
): FormStructure {
  const root = pdf.catalog.lookupMaybe(key('AcroForm'), PDFDict);
  if (!root) return reject('form-root');
  if (root.has(key('XFA'))) throw new CompatibilityError('forms-xfa');
  if (root.keys().some((name) => !formProperties.has(name.decodeText())))
    return reject('form-policy');
  if (
    (root.has(key('DR')) && !(root.lookup(key('DR')) instanceof PDFDict)) ||
    (root.has(key('NeedAppearances')) &&
      !(root.lookup(key('NeedAppearances')) instanceof PDFBool))
  )
    return reject('form-defaults');
  let graph: FormGraph;
  try {
    graph = readFormGraph(pdf);
  } catch {
    return reject('field-graph');
  }
  if (
    graph.status !== 'ready' ||
    graph.fields.some(({ field }) => !field.configurable)
  )
    return reject('field-policy');

  const widgets = new Set<PDFRef>();
  const checked = new Set<PDFDict>();
  const detached: PDFObject[] = [];
  function inspectDictionary(
    dict: PDFDict,
    allowed: ReadonlySet<string>,
    isField: boolean,
    merged = false,
  ) {
    if (checked.has(dict)) return;
    checked.add(dict);
    if (
      isField &&
      (readFormText(dict.lookup(key('T')))?.includes('.') ||
        (dict.has(key('T')) && !readFormText(dict.lookup(key('T')))))
    )
      return reject('field-path');
    for (const [name, value] of dict.entries()) {
      const attribute = name.decodeText();
      if (attribute === 'OC' && !layered) return reject('widget-layer');
      if (
        attribute === 'Parent' ||
        (isField && attribute === 'Kids') ||
        ((!isField || merged) && attribute === 'P')
      )
        continue;
      if (
        !allowed.has(attribute) &&
        !(merged && widgetProperties.has(attribute))
      )
        return reject('field-attribute');
      detached.push(value);
    }
  }
  for (const field of graph.fields) {
    const button =
      field.field.kind === 'checkbox' || field.field.kind === 'radio';
    const radioOptions =
      field.field.kind === 'radio' ? field.attributes.Opt : undefined;
    if (
      radioOptions instanceof PDFArray &&
      radioOptions.size() !== field.widgets.length
    )
      return reject('radio-options');
    inspectDictionary(
      field.dict,
      fieldProperties,
      true,
      field.widgets.some(({ ref }) => ref === field.ref),
    );
    let parent = field.dict.lookup(key('Parent'));
    while (parent instanceof PDFDict && !checked.has(parent)) {
      inspectDictionary(parent, fieldProperties, true);
      parent = parent.lookup(key('Parent'));
    }
    for (const { ref, dict, widget } of field.widgets) {
      if (widgets.has(ref)) return reject('shared-widget');
      widgets.add(ref);
      inspectDictionary(dict, widgetProperties, false);
      if (!dict.has(key('AP'))) continue;
      const ap = dict.lookup(key('AP'));
      if (!(ap instanceof PDFDict)) return reject('widget-appearance');
      for (const [mode, value] of ap.entries()) {
        const appearance = pdf.context.lookup(value);
        if (
          !['N', 'R', 'D'].includes(mode.decodeText()) ||
          (button
            ? !(
                appearance instanceof PDFDict &&
                appearance
                  .entries()
                  .every(
                    ([, state]) =>
                      pdf.context.lookup(state) instanceof PDFStream,
                  )
              )
            : !(appearance instanceof PDFStream))
        )
          return reject('widget-appearance');
      }
      if (button) {
        const normal = ap.lookup(key('N'));
        const state = nameOf(dict.lookup(key('AS')));
        const expected =
          field.field.value !== null && widget.exportValue === field.field.value
            ? widget.onState
            : 'Off';
        if (
          !(normal instanceof PDFDict) ||
          state !== expected ||
          !normal.has(key('Off')) ||
          (widget.onState && !normal.has(key(widget.onState)))
        )
          return reject('widget-state');
      }
    }
  }
  for (const [name, value] of root.entries())
    if (name !== key('Fields') && name !== key('CO')) detached.push(value);
  // Copied field resources must not retain a page tree, annotation, field or action
  // reference outside the explicitly remapped graph.
  const seen = new Set<PDFObject>();
  while (detached.length) {
    const next = detached.pop()!;
    if (seen.has(next)) continue;
    if (seen.size >= 100_000 || detached.length > 100_000)
      return reject('resource-budget');
    seen.add(next);
    if (next instanceof PDFRef) {
      const target = pdf.context.lookup(next);
      if (!target) return reject('resource-reference');
      detached.push(target);
    } else if (next instanceof PDFArray) {
      for (const child of next.asArray()) detached.push(child);
    } else if (next instanceof PDFStream) detached.push(next.dict);
    else if (next instanceof PDFDict) {
      const type = nameOf(next.lookup(key('Type')));
      if (
        checked.has(next) ||
        ['Catalog', 'Page', 'Pages', 'Annot', 'Action'].includes(type ?? '') ||
        next.has(key('FT')) ||
        next.has(key('AA'))
      )
        return reject('resource-ownership');
      for (const [, value] of next.entries()) detached.push(value);
    }
  }
  return {
    root,
    fields: graph.fields,
    widgets,
    ...(graph.calculationOrder
      ? { calculationOrder: graph.calculationOrder }
      : {}),
  };
}

export function inspectStructuralCompatibility(
  pdf: PDFDocument,
): StructuralCompatibility {
  let form: FormStructure | undefined;
  const compatibility = inspectCompatibility(pdf, (layered) => {
    form = readFormStructure(pdf, layered);
    return form.widgets;
  });
  return form ? { ...compatibility, form } : compatibility;
}
