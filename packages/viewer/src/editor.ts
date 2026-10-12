import {
  MutationError,
  mutationPolicy,
  cropMargins,
  resizePage,
  blankGeometry,
  identityMatrix,
  normalizePageRotation,
  geometryPolicy,
  type LogicalPage,
  type PdfPageGeometry,
  type PageGeometryEdit,
  type PageMargins,
} from '@pdf/pdf-core';
export const normalizeRotation = (degrees: number): number =>
  ((degrees % 360) + 360) % 360;
export type PageCommand =
  | { readonly kind: 'rotate'; readonly degrees: -90 | 90 }
  | { readonly kind: 'delete' }
  | { readonly kind: 'duplicate' }
  | { readonly kind: 'reorder'; readonly before: number }
  | {
      readonly kind: 'crop';
      readonly margins: PageMargins;
      readonly all?: boolean;
    }
  | {
      readonly kind: 'resize';
      readonly width: number;
      readonly height: number;
      readonly mode: 'fit' | 'canvas';
      readonly all?: boolean;
    }
  | {
      readonly kind: 'insertBlank';
      readonly before: number;
      readonly width: number;
      readonly height: number;
      readonly count: number;
    };
export interface EditorState {
  readonly pages: readonly LogicalPage[];
  readonly selected: ReadonlySet<string>;
  readonly dirty: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}
interface Checkpoint {
  pages: readonly LogicalPage[];
  selected: ReadonlySet<string>;
}
/** Only small immutable page references enter history. No bytes, renderer or UI lifecycle. */
export class PageEditor {
  private state: EditorState = {
    pages: [],
    selected: new Set(),
    dirty: false,
    canUndo: false,
    canRedo: false,
  };
  private past: Checkpoint[] = [];
  private future: Checkpoint[] = [];
  private saved: readonly LogicalPage[] = [];
  private anchor: string | undefined;
  private serial = 0;
  private geometries: readonly PdfPageGeometry[] = [];
  private listeners = new Set<() => void>();
  getSnapshot = (): EditorState => this.state;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  reset(count: number): void {
    this.serial = 0;
    this.geometries = [];
    this.past = [];
    this.future = [];
    this.anchor = undefined;
    this.saved = Array.from({ length: count }, (_, sourceIndex) => ({
      kind: 'source' as const,
      id: String(++this.serial),
      sourceIndex,
      rotation: 0,
    }));
    this.publish(this.saved, new Set());
  }
  setGeometries(geometries: readonly PdfPageGeometry[]): void {
    if (geometries.length !== this.state.pages.length || this.state.dirty)
      throw new MutationError('invalid-operation');
    this.geometries = geometries;
  }
  geometry(page: LogicalPage): PageGeometryEdit {
    const original =
      page.kind === 'source' ? this.geometries[page.sourceIndex] : undefined;
    const edit =
      page.edit ??
      (original
        ? { geometry: original, transform: identityMatrix }
        : undefined);
    if (!edit) throw new MutationError('invalid-operation');
    return {
      ...edit,
      geometry: {
        ...edit.geometry,
        rotation: normalizePageRotation(edit.geometry.rotation + page.rotation),
      },
    };
  }
  private publish(
    pages: readonly LogicalPage[],
    selected: ReadonlySet<string>,
  ): void {
    const dirty =
      pages.length !== this.saved.length ||
      pages.some((page, index) => {
        const other = this.saved[index];
        return (
          !other ||
          page.kind !== other.kind ||
          (page.kind === 'source' &&
            other.kind === 'source' &&
            page.sourceIndex !== other.sourceIndex) ||
          page.rotation !== other.rotation ||
          JSON.stringify(page.edit) !== JSON.stringify(other.edit)
        );
      });
    this.state = {
      pages,
      selected,
      dirty,
      canUndo: this.past.length > 0,
      canRedo: this.future.length > 0,
    };
    for (const listener of this.listeners) listener();
  }
  select(
    index: number,
    modifiers: { range?: boolean; toggle?: boolean } = {},
  ): void {
    const page = this.state.pages[index];
    if (!page) return;
    const selected = new Set(modifiers.toggle ? this.state.selected : []);
    const anchorIndex = this.state.pages.findIndex(
      (entry) => entry.id === this.anchor,
    );
    if (modifiers.range && anchorIndex >= 0) {
      for (
        let i = Math.min(index, anchorIndex);
        i <= Math.max(index, anchorIndex);
        i++
      )
        selected.add(this.state.pages[i]!.id);
    } else {
      if (selected.has(page.id)) selected.delete(page.id);
      else selected.add(page.id);
      this.anchor = page.id;
    }
    this.publish(this.state.pages, selected);
  }
  selectAll(): void {
    this.publish(
      this.state.pages,
      new Set(this.state.pages.map((page) => page.id)),
    );
  }
  clearSelection(): void {
    this.anchor = undefined;
    this.publish(this.state.pages, new Set());
  }
  selectedPages(): readonly LogicalPage[] {
    return this.state.pages.filter((page) => this.state.selected.has(page.id));
  }
  apply(command: PageCommand): boolean {
    const { pages } = this.state;
    const selected =
      (command.kind === 'crop' || command.kind === 'resize') && command.all
        ? new Set(pages.map((p) => p.id))
        : this.state.selected;
    if (!selected.size && command.kind !== 'insertBlank') return false;
    let next: readonly LogicalPage[];
    let selection = selected;
    switch (command.kind) {
      case 'crop':
      case 'resize':
        // Build the complete plan before publishing: one invalid page changes nothing.
        next = pages.map((page) => {
          if (!selected.has(page.id)) return page;
          if (
            command.kind === 'crop' &&
            Object.values(command.margins).every((n) => n === 0)
          )
            return page;
          const current = this.geometry(page);
          const edit =
            command.kind === 'crop'
              ? cropMargins(current, command.margins)
              : resizePage(
                  current,
                  command.width,
                  command.height,
                  command.mode,
                );
          return { ...page, rotation: 0, edit };
        });
        break;
      case 'insertBlank': {
        if (
          !Number.isInteger(command.before) ||
          command.before < 0 ||
          command.before > pages.length ||
          !Number.isInteger(command.count) ||
          command.count < 1 ||
          command.count > geometryPolicy.maxBlankInsert
        )
          throw new MutationError('invalid-operation');
        if (pages.length + command.count > mutationPolicy.maxPages)
          throw new MutationError('memory-pressure');
        const geometry = blankGeometry(command.width, command.height);
        const inserted: LogicalPage[] = Array.from(
          { length: command.count },
          () => ({
            kind: 'generatedBlank',
            id: String(++this.serial),
            rotation: 0,
            edit: { geometry, transform: identityMatrix },
          }),
        );
        next = [
          ...pages.slice(0, command.before),
          ...inserted,
          ...pages.slice(command.before),
        ];
        selection = new Set(inserted.map((page) => page.id));
        break;
      }
      case 'delete':
        if (selected.size >= pages.length) throw new MutationError('last-page');
        next = pages.filter((page) => !selected.has(page.id));
        selection = new Set();
        break;
      case 'rotate':
        next = pages.map((page) =>
          selected.has(page.id)
            ? {
                ...page,
                rotation: normalizeRotation(page.rotation + command.degrees),
              }
            : page,
        );
        break;
      case 'duplicate': {
        if (pages.length + selected.size > mutationPolicy.maxPages)
          throw new MutationError('memory-pressure');
        // Each copy immediately follows its original, in document order. Copies become selected.
        const copies = new Set<string>();
        next = pages.flatMap((page) => {
          if (!selected.has(page.id)) return [page];
          const copy = { ...page, id: String(++this.serial) };
          copies.add(copy.id);
          return [page, copy];
        });
        selection = copies;
        break;
      }
      case 'reorder': {
        if (
          !Number.isInteger(command.before) ||
          command.before < 0 ||
          command.before > pages.length
        )
          throw new MutationError('invalid-operation');
        const moving = this.selectedPages();
        const remaining = pages.filter((page) => !selected.has(page.id));
        const insertion = pages
          .slice(0, command.before)
          .filter((page) => !selected.has(page.id)).length;
        next = [
          ...remaining.slice(0, insertion),
          ...moving,
          ...remaining.slice(insertion),
        ];
        break;
      }
    }
    if (
      next.length === pages.length &&
      next.every((page, index) => page === pages[index])
    )
      return false;
    this.past.push({ pages, selected });
    this.future = [];
    this.trimHistory();
    this.publish(next, selection);
    return true;
  }
  private trimHistory(): void {
    while (
      this.past.length + this.future.length > mutationPolicy.maxHistory ||
      [...this.past, ...this.future].reduce(
        (sum, entry) => sum + entry.pages.length,
        0,
      ) > mutationPolicy.maxHistoryReferences
    ) {
      // Oldest undo checkpoint first; retain the immediate redo after reversing a large duplicate.
      if (this.past.length) this.past.shift();
      else this.future.shift();
    }
  }
  undo(): boolean {
    return this.travel(this.past, this.future);
  }
  redo(): boolean {
    return this.travel(this.future, this.past);
  }
  private travel(from: Checkpoint[], to: Checkpoint[]): boolean {
    const checkpoint = from.pop();
    if (!checkpoint) return false;
    to.push({ pages: this.state.pages, selected: this.state.selected });
    this.trimHistory();
    this.publish(checkpoint.pages, checkpoint.selected);
    return true;
  }
  markSaved(pages: readonly LogicalPage[]): void {
    this.saved = pages;
    this.publish(this.state.pages, this.state.selected);
  }
}
/** Strip path separators, controls, bidi overrides and reserved Windows names; keep Unicode. */
export function exportFilename(
  name: string,
  indices?: readonly number[],
): string {
  const safeName = Array.from(name, (character) =>
    character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127
      ? '_'
      : character,
  ).join('');
  let stem = safeName
    .replace(/\.pdf$/i, '')
    .replace(/[<>:"/\\|?*\u202a-\u202e\u2066-\u2069]/g, '_')
    .replace(/[. ]+$/g, '');
  stem = Array.from(stem).slice(0, 80).join('');
  const encoder = new TextEncoder();
  while (encoder.encode(stem).length > 140)
    stem = Array.from(stem).slice(0, -1).join('');
  if (!stem || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem))
    stem = 'document';
  const detail =
    indices && indices.length <= 8
      ? `pages-${indices.map((index) => index + 1).join('-')}`
      : indices
        ? 'extracted'
        : 'edited';
  return `${stem}-${detail}.pdf`;
}
