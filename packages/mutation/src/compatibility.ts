import {
  PDFArray,
  PDFBool,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRef,
  PDFStream,
  PDFString,
  type PDFDocument,
  type PDFObject,
} from 'pdf-lib';
import {
  CompatibilityError,
  labelStyles,
  pageLabel,
  type CompatibilitySummary,
  type LabelStyle,
  type PageLabelRule,
} from '@pdf/pdf-core';
import { inspectOptionalContent } from './optional-content';

export const key = PDFName.of;
export const nameOf = (object: PDFObject | undefined): string | undefined =>
  object instanceof PDFName ? object.decodeText() : undefined;
export function textOf(object: PDFObject | undefined): string | undefined {
  return object instanceof PDFString || object instanceof PDFHexString
    ? object.decodeText()
    : nameOf(object);
}
export interface Destination {
  readonly index: number;
  readonly tail: readonly PDFObject[];
}
export interface Outline {
  readonly title: PDFString | PDFHexString;
  readonly destination?: Destination;
  readonly children: readonly Outline[];
  readonly color?: PDFArray;
  readonly flags?: PDFNumber;
  readonly expanded: boolean;
  readonly named?: string;
}
export interface Compatibility {
  readonly summary: CompatibilitySummary;
  readonly named: ReadonlyMap<string, PDFObject>;
  readonly outlines: readonly Outline[];
  readonly labels: readonly string[] | undefined;
  readonly labelRules: readonly (PageLabelRule & { index: number })[];
  readonly optionalContent?: PDFObject;
  destination(object: PDFObject | undefined): Destination;
}
const unsafeActions = new Set([
  'JavaScript',
  'Launch',
  'GoToR',
  'GoToE',
  'SubmitForm',
  'ResetForm',
  'ImportData',
  'Rendition',
  'Movie',
  'Sound',
  'Hide',
  'SetOCGState',
]);
const limit = 100_000;

/** Bounded object walk before copying: never execute/decompress an action or trust circular links. */
export function scanObjects(
  pdf: Pick<PDFDocument, 'context' | 'catalog'>,
  options?: { retainAttachments: boolean; fontSubsetTags?: Set<string> },
): void {
  const visited = new Set<PDFObject>();
  const indirect = pdf.context.enumerateIndirectObjects();
  if (indirect.length > limit) throw new CompatibilityError('structure-limit');
  if (pdf.catalog.has(key('Perms')))
    throw new CompatibilityError('signature-certified');
  const stack = indirect.map(([, object]) => ({ object, depth: 0 }));
  while (stack.length) {
    const { object, depth } = stack.pop()!;
    if (visited.has(object)) continue;
    if (depth > 64 || visited.size >= limit || stack.length > limit)
      throw new CompatibilityError('structure-limit');
    visited.add(object);
    const push = (value: PDFObject | undefined, nested = depth + 1) => {
      if (value && !visited.has(value))
        stack.push({ object: value, depth: nested });
    };
    if (object instanceof PDFRef) {
      push(pdf.context.lookup(object), 0);
      continue;
    }
    if (object instanceof PDFStream) {
      push(object.dict);
      continue;
    }
    if (object instanceof PDFArray) {
      for (const item of object.asArray()) push(item);
      continue;
    }
    if (!(object instanceof PDFDict)) continue;
    if (options?.fontSubsetTags) {
      for (const field of ['BaseFont', 'FontName']) {
        const value = nameOf(pdf.context.lookup(object.get(key(field))));
        const tag = value?.match(/^([A-Z]{6})\+/u)?.[1];
        if (tag) options.fontSubsetTags.add(tag);
      }
    }
    if (
      object.has(key('ByteRange')) ||
      nameOf(object.get(key('Type'))) === 'Sig'
    )
      throw new CompatibilityError('signature-signed');
    if (nameOf(object.get(key('FT'))) === 'Sig')
      throw new CompatibilityError(
        object.get(key('V')) ? 'signature-signed' : 'signature-field',
      );
    const action = nameOf(object.get(key('S')));
    if (action && unsafeActions.has(action))
      throw new CompatibilityError('action-unsafe', action);
    if (
      !options?.retainAttachments &&
      (object.has(key('EF')) ||
        nameOf(object.get(key('Type'))) === 'EmbeddedFile')
    )
      throw new CompatibilityError('attachment');
    for (const [, value] of object.entries()) push(value);
  }
}

/** Name/number trees are bounded, acyclic, uniquely keyed. Limits entries are hints, not trusted bounds. */
export function treeEntries(
  pdf: PDFDocument,
  root: PDFObject | undefined,
  leaf: 'Names' | 'Nums',
): readonly [PDFObject, PDFObject][] {
  const seen = new Set<PDFObject>(),
    entries: [PDFObject, PDFObject][] = [];
  function walk(value: PDFObject | undefined, depth: number): void {
    if (!value || depth > 32 || seen.has(value) || seen.size >= 20_000)
      throw new CompatibilityError('structure-limit');
    seen.add(value);
    const dict = pdf.context.lookup(value);
    if (!(dict instanceof PDFDict))
      throw new CompatibilityError('destination-invalid');
    const values = dict.lookupMaybe(key(leaf), PDFArray),
      kids = dict.lookupMaybe(key('Kids'), PDFArray);
    if (values && kids) throw new CompatibilityError('destination-invalid');
    if (values) {
      if (values.size() % 2)
        throw new CompatibilityError('destination-invalid');
      for (let i = 0; i < values.size(); i += 2) {
        if (entries.length >= 20_000)
          throw new CompatibilityError('structure-limit');
        entries.push([values.get(i), values.get(i + 1)]);
      }
    }
    if (kids) for (const child of kids.asArray()) walk(child, depth + 1);
  }
  if (root) walk(root, 0);
  return entries;
}

function readNamed(
  pdf: PDFDocument,
  preserveForeign: boolean,
): Map<string, PDFObject> {
  const result = new Map<string, PDFObject>();
  function add(name: string | undefined, value: PDFObject): void {
    if (name === undefined || result.has(name))
      throw new CompatibilityError('destination-invalid');
    result.set(name, value);
  }
  const old = pdf.catalog.lookupMaybe(key('Dests'), PDFDict);
  if (old)
    for (const [name, value] of old.entries()) add(name.decodeText(), value);
  const names = pdf.catalog.lookupMaybe(key('Names'), PDFDict);
  if (names) {
    for (const item of names.keys())
      if (!preserveForeign && item.decodeText() !== 'Dests')
        throw new CompatibilityError(
          item.decodeText() === 'EmbeddedFiles'
            ? 'attachment'
            : 'catalog-unknown',
          'Names',
        );
    for (const [name, value] of treeEntries(
      pdf,
      names.get(key('Dests')),
      'Names',
    ))
      add(textOf(name), value);
  }
  return result;
}

function reader(
  pdf: PDFDocument,
  named: ReadonlyMap<string, PDFObject>,
): (value: PDFObject | undefined) => Destination {
  const pages = new Map(pdf.getPages().map((p, i) => [p.ref.toString(), i]));
  return (value) => {
    let object = value;
    const seen = new Set<PDFObject>();
    for (let depth = 0; depth < 32; depth++) {
      if (!object || seen.has(object)) break;
      seen.add(object);
      object = pdf.context.lookup(object);
      const name = textOf(object);
      if (name !== undefined) {
        object = named.get(name);
        continue;
      }
      if (object instanceof PDFDict) {
        object = object.get(key('D'));
        continue;
      }
      if (!(object instanceof PDFArray)) break;
      const page = object.get(0),
        index = page instanceof PDFRef ? pages.get(page.toString()) : undefined;
      const kind = nameOf(object.get(1));
      const sizes: Record<string, number> = {
        XYZ: 5,
        Fit: 2,
        FitH: 3,
        FitV: 3,
        FitR: 6,
        FitB: 2,
        FitBH: 3,
        FitBV: 3,
      };
      if (index === undefined || !kind || sizes[kind] !== object.size()) break;
      const tail = object.asArray().slice(1);
      if (
        tail
          .slice(1)
          .some((v) => !(v instanceof PDFNumber) && v.toString() !== 'null')
      )
        break;
      return { index, tail };
    }
    throw new CompatibilityError('destination-invalid');
  };
}

export function actionDestination(
  pdf: PDFDocument,
  dict: PDFDict,
  destination: Compatibility['destination'],
): Destination | undefined {
  const direct = dict.get(key('Dest')),
    action = dict.lookupMaybe(key('A'), PDFDict);
  if (direct && action) throw new CompatibilityError('destination-invalid');
  if (direct) return destination(direct);
  if (!action) return undefined;
  if (action.has(key('Next')))
    throw new CompatibilityError('action-unsafe', 'Next');
  const kind = nameOf(action.get(key('S')));
  if (kind === 'GoTo') return destination(action.get(key('D')));
  if (kind === 'URI') {
    const uri = textOf(pdf.context.lookup(action.get(key('URI'))));
    if (
      !uri ||
      !/^(https?:\/\/|mailto:)/i.test(uri) ||
      Array.from(uri).some((character) => character.charCodeAt(0) <= 32)
    )
      throw new CompatibilityError('uri-unsafe');
    for (const field of action.keys())
      if (!['Type', 'S', 'URI', 'IsMap'].includes(field.decodeText()))
        throw new CompatibilityError('action-unsafe', 'URI');
    return undefined;
  }
  throw new CompatibilityError('action-unsafe', kind ?? 'unknown');
}

export function destinationName(
  pdf: PDFDocument,
  dict: PDFDict,
): string | undefined {
  const action = dict.lookupMaybe(key('A'), PDFDict);
  return textOf(
    pdf.context.lookup(
      dict.get(key('Dest')) ??
        (nameOf(action?.get(key('S'))) === 'GoTo'
          ? action?.get(key('D'))
          : undefined),
    ),
  );
}

function outlines(
  pdf: PDFDocument,
  destination: Compatibility['destination'],
): Outline[] {
  const root = pdf.catalog.lookupMaybe(key('Outlines'), PDFDict);
  if (!root) return [];
  const visited = new Set<PDFObject>();
  function siblings(first: PDFObject | undefined, depth: number): Outline[] {
    const values: Outline[] = [];
    let current = first;
    while (current) {
      if (depth > 32 || visited.has(current) || visited.size > 20_000)
        throw new CompatibilityError('outline-invalid');
      visited.add(current);
      const node = pdf.context.lookup(current);
      if (!(node instanceof PDFDict))
        throw new CompatibilityError('outline-invalid');
      const title = node.lookup(key('Title'));
      if (!(title instanceof PDFString || title instanceof PDFHexString))
        throw new CompatibilityError('outline-invalid');
      const action = node.lookupMaybe(key('A'), PDFDict);
      if (action && nameOf(action.get(key('S'))) !== 'GoTo')
        throw new CompatibilityError('action-unsafe', 'outline');
      const dest = actionDestination(pdf, node, destination);
      const children = siblings(node.get(key('First')), depth + 1);
      const color = node.lookupMaybe(key('C'), PDFArray),
        flags = node.lookupMaybe(key('F'), PDFNumber);
      const named = destinationName(pdf, node);
      if (!dest && !children.length)
        throw new CompatibilityError('outline-invalid');
      values.push({
        title,
        ...(dest ? { destination: dest } : {}),
        children,
        expanded:
          (node.lookupMaybe(key('Count'), PDFNumber)?.asNumber() ?? 0) >= 0,
        ...(named === undefined ? {} : { named }),
        ...(color ? { color } : {}),
        ...(flags ? { flags } : {}),
      });
      current = node.get(key('Next'));
    }
    return values;
  }
  return siblings(root.get(key('First')), 0);
}

function readLabelRules(pdf: PDFDocument): Compatibility['labelRules'] {
  if (!pdf.catalog.has(key('PageLabels'))) return [];
  const entries = treeEntries(pdf, pdf.catalog.get(key('PageLabels')), 'Nums')
    .map(([index, value]) => {
      const i = pdf.context.lookup(index),
        dict = pdf.context.lookup(value);
      if (
        !(i instanceof PDFNumber) ||
        !(dict instanceof PDFDict) ||
        !Number.isInteger(i.asNumber()) ||
        i.asNumber() < 0 ||
        i.asNumber() >= pdf.getPageCount()
      )
        throw new CompatibilityError('page-label-invalid');
      return { index: i.asNumber(), dict };
    })
    .sort((a, b) => a.index - b.index);
  if (
    !entries.length ||
    entries[0]!.index !== 0 ||
    new Set(entries.map((e) => e.index)).size !== entries.length
  )
    throw new CompatibilityError('page-label-invalid');
  return entries.map((entry, i) => {
    const prefix = textOf(entry.dict.lookup(key('P'))) ?? '';
    const style = nameOf(entry.dict.get(key('S'))) ?? '',
      start = entry.dict.lookupMaybe(key('St'), PDFNumber)?.asNumber() ?? 1;
    const end = entries[i + 1]?.index ?? pdf.getPageCount();
    if (
      !Number.isSafeInteger(start) ||
      start < 1 ||
      start + end - entry.index - 1 > 20_000 ||
      prefix.length > 512 ||
      !labelStyles.includes(style as LabelStyle)
    )
      throw new CompatibilityError('page-label-invalid');
    return {
      index: entry.index,
      pageId: String(entry.index + 1),
      prefix,
      style: style as LabelStyle,
      start,
    };
  });
}

export function inspectCompatibility(
  pdf: PDFDocument,
  inspectWidgets?: (layered: boolean) => ReadonlySet<PDFRef>,
): Compatibility {
  scanObjects(pdf);
  const optionalContent =
    inspectWidgets && pdf.catalog.has(key('OCProperties'))
      ? inspectOptionalContent(pdf)
      : undefined;
  const form = pdf.catalog.lookupMaybe(key('AcroForm'), PDFDict);
  const widgets =
    form && inspectWidgets ? inspectWidgets(!!optionalContent) : undefined;
  if (form && !widgets) {
    if (form.has(key('XFA'))) throw new CompatibilityError('forms-xfa');
    const fields = form.lookupMaybe(key('Fields'), PDFArray);
    const simple =
      fields &&
      fields.size() > 0 &&
      fields.asArray().every((ref) => {
        const field = pdf.context.lookup(ref);
        const appearance =
          field instanceof PDFDict
            ? field.lookupMaybe(key('AP'), PDFDict)?.lookup(key('N'))
            : undefined;
        return (
          field instanceof PDFDict &&
          ['Tx', 'Btn', 'Ch'].includes(nameOf(field.get(key('FT'))) ?? '') &&
          !field.has(key('Kids')) &&
          appearance instanceof PDFStream
        );
      }) &&
      form.get(key('NeedAppearances'))?.toString() !== 'true';
    throw new CompatibilityError(simple ? 'forms-simple' : 'forms-complex');
  }
  const allowed = new Set([
    'Type',
    'Pages',
    'Metadata',
    'Lang',
    'Version',
    'ViewerPreferences',
    'PageLayout',
    'PageMode',
    'Names',
    'Dests',
    'Outlines',
    'PageLabels',
    'OutputIntents',
    'MarkInfo',
    'OpenAction',
  ]);
  if (widgets) allowed.add('AcroForm');
  if (optionalContent) allowed.add('OCProperties');
  for (const field of pdf.catalog.keys()) {
    const name = field.decodeText();
    if (!allowed.has(name))
      throw new CompatibilityError(
        name === 'StructTreeRoot'
          ? 'tagged'
          : name === 'OCProperties'
            ? 'layered'
            : name === 'AF'
              ? 'attachment'
              : 'catalog-unknown',
        name,
      );
  }
  const mark = pdf.catalog.lookupMaybe(key('MarkInfo'), PDFDict);
  for (const field of ['PageLayout', 'PageMode', 'Version']) {
    const value = pdf.catalog.lookup(key(field));
    if (value && !(value instanceof PDFName))
      throw new CompatibilityError('catalog-unknown', field);
  }
  const metadata = pdf.catalog.lookup(key('Metadata'));
  if (metadata && !(metadata instanceof PDFStream))
    throw new CompatibilityError('catalog-unknown', 'Metadata');
  const intents = pdf.catalog.lookupMaybe(key('OutputIntents'), PDFArray);
  if (intents) {
    if (intents.size() > 4) throw new CompatibilityError('structure-limit');
    for (const value of intents.asArray()) {
      const intent = pdf.context.lookup(value);
      if (!(intent instanceof PDFDict))
        throw new CompatibilityError('catalog-unknown', 'OutputIntents');
      for (const [field, object] of intent.entries()) {
        const resolved = pdf.context.lookup(object);
        const name = field.decodeText();
        const valid =
          name === 'DestOutputProfile'
            ? resolved instanceof PDFStream
            : ['Type', 'S'].includes(name)
              ? resolved instanceof PDFName
              : [
                  'OutputCondition',
                  'OutputConditionIdentifier',
                  'RegistryName',
                  'Info',
                ].includes(name) &&
                (resolved instanceof PDFString ||
                  resolved instanceof PDFHexString);
        if (!valid)
          throw new CompatibilityError('catalog-unknown', 'OutputIntents');
      }
    }
  }
  if (mark?.get(key('Marked'))?.toString() === 'true')
    throw new CompatibilityError('tagged');
  if (
    mark &&
    mark
      .entries()
      .some(
        ([k, v]) =>
          !['Marked', 'Suspects', 'UserProperties'].includes(k.decodeText()) ||
          !(v instanceof PDFBool),
      )
  )
    throw new CompatibilityError('catalog-unknown', 'MarkInfo');
  const preferences = pdf.catalog.lookupMaybe(
    key('ViewerPreferences'),
    PDFDict,
  );
  const preferenceKeys = new Set([
    'HideToolbar',
    'HideMenubar',
    'HideWindowUI',
    'FitWindow',
    'CenterWindow',
    'DisplayDocTitle',
    'NonFullScreenPageMode',
    'Direction',
    'ViewArea',
    'ViewClip',
    'PrintArea',
    'PrintClip',
    'PrintScaling',
    'Duplex',
    'PickTrayByPDFSize',
    'NumCopies',
  ]);
  if (
    preferences &&
    preferences
      .entries()
      .some(
        ([k, v]) =>
          !preferenceKeys.has(k.decodeText()) ||
          !(
            v instanceof PDFBool ||
            v instanceof PDFName ||
            v instanceof PDFNumber
          ),
      )
  )
    throw new CompatibilityError('catalog-unknown', 'ViewerPreferences');
  const navigation = inspectNavigationCompatibility(pdf, false);
  const { destination } = navigation;
  const open = pdf.catalog.get(key('OpenAction'));
  if (open) {
    const action = pdf.context.lookup(open);
    if (action instanceof PDFDict) {
      if (nameOf(action.get(key('S'))) !== 'GoTo' || action.has(key('Next')))
        throw new CompatibilityError('action-unsafe', 'OpenAction');
      destination(action.get(key('D')));
    } else destination(open);
  }
  let annotations = 0,
    internalLinks = 0;
  for (const page of pdf.getPages()) {
    if (
      !Number.isFinite(page.getRotation().angle) ||
      page.getRotation().angle % 90
    )
      throw new CompatibilityError('catalog-unknown', 'Rotate');
    for (const entry of [
      'AA',
      'B',
      'StructParents',
      'PieceInfo',
      'PresSteps',
      'SeparationInfo',
    ])
      if (page.node.has(key(entry)))
        throw new CompatibilityError(
          entry === 'StructParents' ? 'tagged' : 'catalog-unknown',
          entry,
        );
    const annots = page.node.lookupMaybe(key('Annots'), PDFArray);
    if (!annots) continue;
    const local = new Set(annots.asArray().map((v) => pdf.context.lookup(v)));
    for (const value of annots.asArray()) {
      if (++annotations > 20_000)
        throw new CompatibilityError('structure-limit');
      const annotation = pdf.context.lookup(value);
      if (!(annotation instanceof PDFDict))
        throw new CompatibilityError('annotation-unsupported');
      const type = nameOf(annotation.get(key('Subtype')));
      if (type === 'Widget' && value instanceof PDFRef && widgets?.has(value))
        continue;
      if (
        !type ||
        ![
          'Link',
          'Text',
          'Highlight',
          'Underline',
          'StrikeOut',
          'Ink',
          'FreeText',
          'Popup',
        ].includes(type)
      )
        throw new CompatibilityError(
          'annotation-unsupported',
          type ?? 'unknown',
        );
      for (const field of ['AA', 'IRT', 'OC', 'AF'])
        if (annotation.has(key(field)) && (field !== 'OC' || !optionalContent))
          throw new CompatibilityError('annotation-relationship', field);
      const owner = annotation.get(key('P'));
      if (owner && owner.toString() !== page.ref.toString())
        throw new CompatibilityError('annotation-relationship', 'P');
      for (const field of ['Parent', 'Popup'])
        if (
          annotation.has(key(field)) &&
          !local.has(pdf.context.lookup(annotation.get(key(field))))
        )
          throw new CompatibilityError('annotation-relationship', field);
      const rect = annotation.lookupMaybe(key('Rect'), PDFArray);
      if (
        !rect ||
        rect.size() !== 4 ||
        rect
          .asArray()
          .some(
            (v) => !(v instanceof PDFNumber) || !Number.isFinite(v.asNumber()),
          )
      )
        throw new CompatibilityError('annotation-unsupported', 'Rect');
      if (actionDestination(pdf, annotation, destination)) internalLinks++;
    }
  }
  const count = (items: readonly Outline[]): number =>
    items.reduce((n, item) => n + 1 + count(item.children), 0);
  return {
    ...navigation,
    ...(optionalContent ? { optionalContent } : {}),
    summary: {
      annotations,
      internalLinks,
      outlines: count(navigation.outlines),
      pageLabels: !!navigation.labels,
    },
  };
}

export function inspectNavigationCompatibility(
  pdf: PDFDocument,
  preserveForeign: boolean,
): Omit<Compatibility, 'summary'> {
  const named = readNamed(pdf, preserveForeign);
  const destination = reader(pdf, named);
  for (const value of named.values()) destination(value);
  const outline = outlines(pdf, destination);
  const labelRules = readLabelRules(pdf);
  let section = 0;
  const labels = labelRules.length
    ? pdf.getPages().map((_, index) => {
        if (labelRules[section + 1]?.index === index) section++;
        const rule = labelRules[section]!;
        return pageLabel(rule, index - rule.index);
      })
    : undefined;
  return {
    named,
    outlines: outline,
    labels,
    labelRules,
    destination,
  };
}
