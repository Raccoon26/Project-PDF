import type { PageBox } from './geometry';
import { MutationError } from './mutation';

export const destinationModes = {
  XYZ: 3,
  Fit: 0,
  FitH: 1,
  FitV: 1,
  FitR: 4,
  FitB: 0,
  FitBH: 1,
  FitBV: 1,
} as const;
export type DestinationMode = keyof typeof destinationModes;
export interface PageDestination {
  readonly kind: 'page';
  readonly pageId: string;
  readonly mode: DestinationMode;
  readonly values: readonly (number | null)[];
}
export type NavigationTarget =
  | PageDestination
  | { readonly kind: 'named'; readonly name: string }
  | { readonly kind: 'url'; readonly url: string };
export interface PdfLink {
  readonly id: string;
  readonly slot?: number;
  readonly rect: PageBox;
  readonly quads?: readonly number[];
  readonly target?: NavigationTarget;
  readonly width: number;
  readonly color: readonly [number, number, number];
  readonly highlight: 'N' | 'I' | 'O' | 'P';
  readonly modified?: boolean;
}
export interface PdfBookmark {
  readonly id: string;
  readonly parent: string | null;
  readonly title: string;
  readonly target?: NavigationTarget;
  readonly expanded: boolean;
  readonly color?: readonly [number, number, number];
  readonly flags?: number;
}
export interface NamedDestination {
  readonly name: string;
  readonly target: PageDestination;
}
export const labelStyles = ['D', 'R', 'r', 'A', 'a', ''] as const;
export type LabelStyle = (typeof labelStyles)[number];
export interface PageLabelRule {
  readonly pageId: string;
  readonly style: LabelStyle;
  readonly prefix: string;
  readonly start: number;
}
export interface PdfNavigation {
  readonly links: readonly (readonly PdfLink[])[];
  readonly bookmarks: readonly PdfBookmark[];
  readonly names: readonly NamedDestination[];
  readonly labels: readonly PageLabelRule[];
  readonly openName?: string;
}
/** An absent section leaves its original PDF objects under the existing preservation policy. */
export interface NavigationEdits {
  readonly links?: Readonly<Record<string, readonly PdfLink[]>>;
  readonly bookmarks?: readonly PdfBookmark[];
  readonly names?: readonly NamedDestination[];
  readonly labels?: readonly PageLabelRule[];
  readonly originalNames?: Readonly<Record<string, string>>;
}
export const navigationPolicy = Object.freeze({
  maxEntries: 20_000,
  maxDepth: 32,
  maxText: 512,
  maxUrl: 4096,
  maxNumber: 20_000,
});
const unsafeDirection = /[\u202a-\u202e\u2066-\u2069]/u;
function unsafeText(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 32 || (code >= 127 && code <= 159)) return true;
  }
  return unsafeDirection.test(value);
}

/** Parse locally. Only an explicit user action may use the returned address. */
export function httpLink(value: string): string | undefined {
  if (
    value.length > navigationPolicy.maxUrl ||
    /[\s\\]/u.test(value) ||
    unsafeText(value) ||
    !/^https?:\/\//i.test(value)
  )
    return undefined;
  try {
    const url = new URL(value);
    return url.hostname &&
      !url.username &&
      !url.password &&
      url.href.length <= navigationPolicy.maxUrl
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}

export function validNavigationText(value: string, empty = false): boolean {
  return (
    (empty || value.trim().length > 0) &&
    value.length <= navigationPolicy.maxText &&
    !unsafeText(value)
  );
}

const romanDigits = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
] as const;

export function pageLabel(
  rule: Pick<PageLabelRule, 'style' | 'prefix' | 'start'>,
  offset = 0,
): string {
  const number = rule.start + offset;
  if (
    !Number.isSafeInteger(number) ||
    number < 1 ||
    number > navigationPolicy.maxNumber
  )
    throw new MutationError('invalid-operation');
  if (!rule.style) return rule.prefix;
  if (rule.style === 'D') return rule.prefix + number;
  let suffix = '';
  if (rule.style === 'r' || rule.style === 'R') {
    let remainder = number;
    for (const [base, digit] of romanDigits) {
      suffix += digit.repeat(Math.floor(remainder / base));
      remainder %= base;
    }
  } else {
    suffix = String.fromCharCode(65 + ((number - 1) % 26)).repeat(
      Math.floor((number - 1) / 26) + 1,
    );
  }
  return (
    rule.prefix +
    (rule.style === rule.style.toLowerCase() ? suffix.toLowerCase() : suffix)
  );
}

export function effectiveLabelRules(
  pages: readonly { readonly id: string }[],
  rules: readonly PageLabelRule[],
): readonly PageLabelRule[] {
  if (!rules.length) return [];
  const byPage = new Map(rules.map((rule) => [rule.pageId, rule]));
  let active: PageLabelRule | undefined;
  let start = 0;
  return pages.map((page, index) => {
    const rule = byPage.get(page.id);
    if (rule) {
      active = rule;
      start = index;
    }
    return active
      ? { ...active, pageId: page.id, start: active.start + index - start }
      : { pageId: page.id, style: 'D', prefix: '', start: index + 1 };
  });
}

export function displayPageLabels(
  pages: readonly { readonly id: string }[],
  rules: readonly PageLabelRule[],
): readonly string[] {
  return effectiveLabelRules(pages, rules).map((rule) => pageLabel(rule));
}

export function validateNavigation(edits: NavigationEdits): void {
  const links = Object.values(edits.links ?? {}).flat();
  const bookmarks = edits.bookmarks ?? [];
  const names = edits.names ?? [];
  const labels = edits.labels ?? [];
  const distinct = (values: readonly string[]) =>
    new Set(values).size === values.length;
  const validRgb = (values: readonly number[]) =>
    values.length === 3 &&
    values.every((v) => Number.isFinite(v) && v >= 0 && v <= 1);
  const validTarget = (target: NavigationTarget | undefined) =>
    !target ||
    (target.kind === 'url' && !!httpLink(target.url)) ||
    (target.kind === 'named' && validNavigationText(target.name)) ||
    (target.kind === 'page' &&
      validNavigationText(target.pageId) &&
      Object.hasOwn(destinationModes, target.mode) &&
      target.values.length === destinationModes[target.mode] &&
      target.values.every(
        (v) => v === null || (Number.isFinite(v) && Math.abs(v) <= 1e7),
      ) &&
      (target.mode !== 'XYZ' ||
        target.values[2] === null ||
        target.values[2]! >= 0));
  if (
    [links, bookmarks, names, labels].some(
      (items) => items.length > navigationPolicy.maxEntries,
    ) ||
    links.some(
      (link) =>
        link.modified &&
        (!link.target ||
          !validTarget(link.target) ||
          !validRgb(link.color) ||
          !Number.isFinite(link.width) ||
          link.width < 0 ||
          link.width > 20 ||
          !['N', 'I', 'O', 'P'].includes(link.highlight) ||
          link.rect.length !== 4 ||
          link.rect.some((v) => !Number.isFinite(v) || Math.abs(v) > 1e7) ||
          link.rect[0] >= link.rect[2] ||
          link.rect[1] >= link.rect[3] ||
          (link.quads &&
            (link.quads.length % 8 !== 0 ||
              link.quads.length > 2048 ||
              link.quads.some(
                (v) => !Number.isFinite(v) || Math.abs(v) > 1e7,
              )))),
    ) ||
    !distinct(bookmarks.map((item) => item.id)) ||
    bookmarks.some(
      (item) =>
        !validNavigationText(item.title) ||
        item.target?.kind === 'url' ||
        !validTarget(item.target) ||
        (item.color && !validRgb(item.color)) ||
        (item.flags !== undefined &&
          (!Number.isInteger(item.flags) || item.flags < 0 || item.flags > 3)),
    ) ||
    !distinct(names.map((item) => item.name)) ||
    names.some(
      (item) => !validNavigationText(item.name) || !validTarget(item.target),
    ) ||
    !distinct(labels.map((item) => item.pageId)) ||
    labels.some(
      (rule) =>
        !labelStyles.includes(rule.style) ||
        !validNavigationText(rule.prefix, true) ||
        !Number.isSafeInteger(rule.start) ||
        rule.start < 1 ||
        rule.start > navigationPolicy.maxNumber,
    )
  )
    throw new MutationError('invalid-operation');
  const depths = new Map<string, number>();
  for (const bookmark of bookmarks) {
    const depth =
      bookmark.parent === null
        ? 0
        : (depths.get(bookmark.parent) ?? Infinity) + 1;
    if (depth >= navigationPolicy.maxDepth)
      throw new MutationError('invalid-operation');
    depths.set(bookmark.id, depth);
  }
}
