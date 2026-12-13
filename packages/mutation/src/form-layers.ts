import {
  PDFArray,
  PDFDict,
  PDFRef,
  PDFStream,
  type PDFDocument,
  type PDFObject,
} from 'pdf-lib';
import { key, nameOf } from './compatibility';

/** Read the passive default; keep an unresolved layer out of the editing overlay. */
export function widgetLayerVisibility(
  pdf: PDFDocument,
): (widget: PDFDict) => boolean {
  const root = pdf.catalog.lookup(key('OCProperties'));
  const defaults = root instanceof PDFDict ? root.lookup(key('D')) : undefined;
  const groups = root instanceof PDFDict ? root.lookup(key('OCGs')) : undefined;
  const listed = new Set(
    groups instanceof PDFArray && groups.size() <= 2048 ? groups.asArray() : [],
  );
  const groupStates = new Map<PDFObject, boolean>();
  let supported = defaults instanceof PDFDict && !defaults.has(key('AS'));
  if (defaults instanceof PDFDict) {
    const base = nameOf(defaults.lookup(key('BaseState'))) ?? 'ON';
    supported &&= ['ON', 'OFF', 'Unchanged'].includes(base);
    for (const ref of listed) groupStates.set(ref, base !== 'OFF');
    for (const option of ['ON', 'OFF']) {
      const states = defaults.lookup(key(option));
      if (!states) continue;
      if (!(states instanceof PDFArray) || states.size() > 2048)
        supported = false;
      else
        for (const ref of states.asArray()) {
          if (!listed.has(ref)) supported = false;
          else groupStates.set(ref, option === 'ON');
        }
    }
  }
  function visible(raw: PDFObject | undefined) {
    if (!raw) return true;
    if (!supported) return false;
    if (raw instanceof PDFRef && groupStates.has(raw))
      return groupStates.get(raw) === true;
    const member = pdf.context.lookup(raw);
    if (
      !(member instanceof PDFDict) ||
      nameOf(member.lookup(key('Type'))) !== 'OCMD' ||
      member.has(key('VE'))
    )
      return false;
    const value = member.get(key('OCGs'));
    const set = pdf.context.lookup(value);
    const refs =
      set instanceof PDFArray && set.size() <= 2048
        ? set.asArray()
        : value
          ? [value]
          : [];
    if (!refs.length || refs.some((ref) => !groupStates.has(ref))) return false;
    const states = refs.map((ref) => groupStates.get(ref) === true);
    switch (nameOf(member.lookup(key('P'))) ?? 'AnyOn') {
      case 'AnyOn':
        return states.some(Boolean);
      case 'AllOn':
        return states.every(Boolean);
      case 'AnyOff':
        return states.some((state) => !state);
      case 'AllOff':
        return states.every((state) => !state);
      default:
        return false;
    }
  }
  const knownAppearances = new Map<PDFStream, boolean>();
  function visibleAppearance(appearance: PDFStream, depth = 0): boolean {
    if (knownAppearances.has(appearance))
      return knownAppearances.get(appearance)!;
    if (depth > 8 || knownAppearances.size >= 4096) return false;
    knownAppearances.set(appearance, false);
    if (!visible(appearance.dict.get(key('OC')))) return false;
    const resources = appearance.dict.lookup(key('Resources'));
    if (resources instanceof PDFDict) {
      const properties = resources.lookup(key('Properties'));
      if (
        properties instanceof PDFDict &&
        properties.entries().some(([, value]) => {
          const property = pdf.context.lookup(value);
          return (
            property instanceof PDFDict &&
            ['OCG', 'OCMD'].includes(
              nameOf(property.lookup(key('Type'))) ?? '',
            ) &&
            !visible(value)
          );
        })
      )
        return false;
      const xObjects = resources.lookup(key('XObject'));
      if (
        xObjects instanceof PDFDict &&
        xObjects.entries().some(([, ref]) => {
          const child = pdf.context.lookup(ref);
          return (
            child instanceof PDFStream && !visibleAppearance(child, depth + 1)
          );
        })
      )
        return false;
    }
    knownAppearances.set(appearance, true);
    return true;
  }
  return (widget) => {
    if (!visible(widget.get(key('OC')))) return false;
    if (!root) return true;
    const ap = widget.lookup(key('AP'));
    const normal = ap instanceof PDFDict ? ap.lookup(key('N')) : undefined;
    const state = nameOf(widget.lookup(key('AS')));
    const appearance =
      normal instanceof PDFDict && state ? normal.lookup(key(state)) : normal;
    return !(appearance instanceof PDFStream) || visibleAppearance(appearance);
  };
}
