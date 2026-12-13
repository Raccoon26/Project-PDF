import { CompatibilityError } from '@pdf/pdf-core';
import {
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFRef,
  PDFStream,
  PDFString,
  type PDFDocument,
  type PDFObject,
} from 'pdf-lib';

const key = PDFName.of;
const fail = (): never => {
  throw new CompatibilityError('layered', 'OCProperties');
};
const name = (value: PDFObject | undefined) =>
  value instanceof PDFName ? value.decodeText() : undefined;
const text = (value: PDFObject | undefined) =>
  (value instanceof PDFString || value instanceof PDFHexString) &&
  value.asString().length <= 8192;
const only = (dict: PDFDict, allowed: readonly string[]) =>
  dict.keys().every((entry) => allowed.includes(entry.decodeText()));

/** Retain a single standard default configuration and its passive visibility rules. */
export function inspectOptionalContent(
  pdf: PDFDocument,
): PDFObject | undefined {
  const reference = pdf.catalog.get(key('OCProperties'));
  const root = pdf.context.lookup(reference);
  const groups = new Set<PDFRef>();
  const group = (value: PDFObject | undefined) =>
    value instanceof PDFRef && groups.has(value);
  const groupList = (value: PDFObject | undefined) => {
    const array = pdf.context.lookup(value);
    if (!(array instanceof PDFArray) || array.size() > 2048) return false;
    const items = array.asArray();
    return new Set(items).size === items.length && items.every(group);
  };
  if (reference) {
    if (!(root instanceof PDFDict) || !only(root, ['OCGs', 'D'])) return fail();
    const listed = root.lookup(key('OCGs'));
    const defaults = root.lookup(key('D'));
    if (
      !(listed instanceof PDFArray) ||
      listed.size() > 2048 ||
      !(defaults instanceof PDFDict) ||
      !only(defaults, [
        'Name',
        'Creator',
        'BaseState',
        'ON',
        'OFF',
        'Order',
        'Locked',
        'RBGroups',
        'Intent',
        'ListMode',
      ])
    )
      return fail();
    const intent = (value: PDFObject | undefined) =>
      ['View', 'Design', 'All'].includes(name(value) ?? '') ||
      (value instanceof PDFArray &&
        value.size() <= 3 &&
        value
          .asArray()
          .every((entry) =>
            ['View', 'Design', 'All'].includes(name(entry) ?? ''),
          ));
    for (const ref of listed.asArray()) {
      const dict = pdf.context.lookup(ref);
      if (
        !(ref instanceof PDFRef) ||
        groups.has(ref) ||
        !(dict instanceof PDFDict) ||
        !only(dict, ['Type', 'Name', 'Intent']) ||
        name(dict.lookup(key('Type'))) !== 'OCG' ||
        !text(dict.lookup(key('Name'))) ||
        (dict.has(key('Intent')) && !intent(dict.lookup(key('Intent'))))
      )
        return fail();
      groups.add(ref);
    }
    for (const attr of ['Name', 'Creator'])
      if (defaults.has(key(attr)) && !text(defaults.lookup(key(attr))))
        return fail();
    for (const attr of ['ON', 'OFF', 'Locked'])
      if (defaults.has(key(attr)) && !groupList(defaults.get(key(attr))))
        return fail();
    const on = defaults.lookupMaybe(key('ON'), PDFArray)?.asArray() ?? [];
    const off = new Set(defaults.lookupMaybe(key('OFF'), PDFArray)?.asArray());
    if (on.some((ref) => off.has(ref))) return fail();
    const base = defaults.lookup(key('BaseState'));
    const mode = defaults.lookup(key('ListMode'));
    if (
      (base && !['ON', 'OFF', 'Unchanged'].includes(name(base) ?? '')) ||
      (mode && !['AllPages', 'VisiblePages'].includes(name(mode) ?? '')) ||
      (defaults.has(key('Intent')) && !intent(defaults.lookup(key('Intent'))))
    )
      return fail();
    const radio = defaults.lookup(key('RBGroups'));
    if (
      radio &&
      (!(radio instanceof PDFArray) ||
        radio.size() > groups.size ||
        !radio.asArray().every(groupList))
    )
      return fail();
    let orderNodes = 0;
    const order = (value: PDFObject | undefined, depth: number): boolean => {
      const array = pdf.context.lookup(value);
      return (
        array instanceof PDFArray &&
        depth < 16 &&
        array.size() <= 2048 &&
        (orderNodes += array.size()) <= 8192 &&
        array
          .asArray()
          .every(
            (item, index) =>
              group(item) ||
              (index === 0 && depth > 0 && text(pdf.context.lookup(item))) ||
              order(item, depth + 1),
          )
      );
    };
    if (defaults.has(key('Order')) && !order(defaults.get(key('Order')), 0))
      return fail();
  }
  const member = (dict: PDFDict) => {
    const memberships = dict.get(key('OCGs'));
    const policy = dict.lookup(key('P'));
    return (
      only(dict, ['Type', 'OCGs', 'P']) &&
      (group(memberships) || groupList(memberships)) &&
      (!policy ||
        ['AnyOn', 'AllOn', 'AnyOff', 'AllOff'].includes(name(policy) ?? ''))
    );
  };
  const visited = new Set<PDFObject>();
  const todo = pdf.context.enumerateIndirectObjects().map(([, value]) => value);
  if (root) todo.push(root);
  while (todo.length) {
    const value = todo.pop()!;
    if (visited.has(value)) continue;
    if (visited.size >= 100_000 || todo.length > 100_000) return fail();
    visited.add(value);
    if (value instanceof PDFArray) {
      for (const child of value.asArray())
        if (!(child instanceof PDFRef)) todo.push(child);
    } else if (value instanceof PDFStream) todo.push(value.dict);
    else if (value instanceof PDFDict) {
      const type = name(value.lookup(key('Type')));
      if (type === 'OCMD' && (!reference || !member(value))) return fail();
      if (value.has(key('OC'))) {
        const oc = value.get(key('OC'));
        const target = pdf.context.lookup(oc);
        if (
          !group(oc) &&
          !(
            target instanceof PDFDict &&
            name(target.lookup(key('Type'))) === 'OCMD' &&
            reference &&
            member(target)
          )
        )
          return fail();
      }
      for (const [, child] of value.entries())
        if (!(child instanceof PDFRef)) todo.push(child);
    }
  }
  return reference;
}
