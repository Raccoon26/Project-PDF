import {
  MutationError,
  CompatibilityError,
  annotationBounds,
  validateGraphicPlan,
  validateAnnotationPlan,
  mergeAnnotations,
  annotationWeight,
  type AnnotationChange,
  type PdfAnnotation,
  orderedPageObjects,
  type AddedGraphic,
  type ImageAsset,
  graphicPolicy,
  type PageObjects,
  validateAddedText,
  validateTextPlan,
  textEditorPolicy,
  type AddedText,
  type PageBox,
  invertMatrix,
  transformBox,
  visibleBox,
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
const ownedAssets = new WeakMap<ImageAsset, ImageAsset>();
function ownAsset(value: ImageAsset): ImageAsset {
  let owned = ownedAssets.get(value);
  if (!owned) {
    owned = Object.freeze({ ...value });
    ownedAssets.set(value, owned);
    ownedAssets.set(owned, owned);
  }
  return owned;
}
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
const noAnnotations: readonly PdfAnnotation[] = [];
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
  private textSizes = new WeakMap<readonly AddedText[], number>();
  private geometries: readonly PdfPageGeometry[] = [];
  private annotationSources: readonly (readonly PdfAnnotation[])[] = [];
  private listeners = new Set<() => void>();
  getSnapshot = (): EditorState => this.state;
  /** Assets owned by the live document, saved checkpoint and undo/redo history. */
  imageAssets(): readonly ImageAsset[] {
    const assets = new Map<string, ImageAsset>();
    for (const pages of [
      this.state.pages,
      this.saved,
      ...this.past.map((v) => v.pages),
      ...this.future.map((v) => v.pages),
    ])
      for (const page of pages)
        for (const graphic of page.graphics ?? [])
          if (graphic.kind === 'image')
            assets.set(graphic.asset.id, graphic.asset);
    return [...assets.values()];
  }
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  reset(count: number): void {
    this.serial = 0;
    this.geometries = [];
    this.annotationSources = [];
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
  setAnnotationSources(value: readonly (readonly PdfAnnotation[])[]): void {
    if (value.length !== this.state.pages.length || this.state.dirty)
      throw new MutationError('invalid-operation');
    this.annotationSources = value;
  }
  annotations(page: LogicalPage): readonly PdfAnnotation[] {
    return mergeAnnotations(
      page.kind === 'source'
        ? (this.annotationSources[page.sourceIndex] ?? noAnnotations)
        : noAnnotations,
      page.annotations ?? [],
    );
  }
  suppressedAnnotationIds(page: LogicalPage): readonly string[] {
    if (page.kind !== 'source' || !page.annotations?.length) return [];
    const changed = new Set(page.annotations.map((a) => a.slot));
    return (this.annotationSources[page.sourceIndex] ?? []).flatMap((a) =>
      a.source?.renderId && changed.has(a.source.slot)
        ? [a.source.renderId]
        : [],
    );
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
          JSON.stringify(page.graphics) !== JSON.stringify(other.graphics) ||
          JSON.stringify(page.objectOrder) !==
            JSON.stringify(other.objectOrder) ||
          page.kind !== other.kind ||
          (page.kind === 'source' &&
            other.kind === 'source' &&
            page.sourceIndex !== other.sourceIndex) ||
          page.rotation !== other.rotation ||
          (page.annotations !== other.annotations &&
            JSON.stringify(page.annotations ?? []) !==
              JSON.stringify(other.annotations ?? [])) ||
          JSON.stringify(page.edit) !== JSON.stringify(other.edit) ||
          (page.addedText !== other.addedText &&
            JSON.stringify(page.addedText) !== JSON.stringify(other.addedText))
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
          if (command.kind === 'resize' && page.annotations?.length) {
            const [left, bottom, right, top] = transformBox(
              invertMatrix(current.transform),
              visibleBox(current.geometry),
            );
            for (const change of page.annotations) {
              if (change.slot !== undefined || !change.value) continue;
              const [x0, y0, x1, y1] = annotationBounds(
                change.value,
                change.value.kind === 'Highlight' ? 0 : undefined,
              );
              if (
                x0 < left - 1e-7 ||
                y0 < bottom - 1e-7 ||
                x1 > right + 1e-7 ||
                y1 > top + 1e-7
              )
                throw new CompatibilityError(
                  'annotation-geometry',
                  'cropped-appearance',
                );
            }
          }
          const edit =
            command.kind === 'crop'
              ? cropMargins(current, command.margins)
              : resizePage(
                  current,
                  command.width,
                  command.height,
                  command.mode,
                );
          if (
            command.kind === 'resize' &&
            (page.addedText?.length || page.graphics?.length)
          ) {
            const clip = transformBox(
              invertMatrix(current.transform),
              visibleBox(current.geometry),
            );
            const clipped = <T extends { readonly clip?: PageBox }>(
              object: T,
            ): T => {
              const old = object.clip;
              const x0 = Math.max(old?.[0] ?? clip[0], clip[0]),
                y0 = Math.max(old?.[1] ?? clip[1], clip[1]);
              const bounded: PageBox = [
                x0,
                y0,
                Math.max(x0, Math.min(old?.[2] ?? clip[2], clip[2])),
                Math.max(y0, Math.min(old?.[3] ?? clip[3], clip[3])),
              ];
              return { ...object, clip: bounded };
            };
            return {
              ...page,
              rotation: 0,
              edit,
              ...(page.addedText
                ? { addedText: page.addedText.map(clipped) }
                : {}),
              ...(page.graphics
                ? { graphics: page.graphics.map(clipped) }
                : {}),
            };
          }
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
    validateTextPlan(next);
    validateGraphicPlan(next);
    validateAnnotationPlan(next);
    this.past.push({ pages, selected });
    this.future = [];
    this.trimHistory();
    this.publish(next, selection);
    return true;
  }
  /** One committed object transaction shares page Undo/Redo; drafts never enter history. */
  changeAnnotation(
    pageId: string,
    id: string,
    value: PdfAnnotation | null,
  ): boolean {
    const { pages, selected } = this.state;
    const index = pages.findIndex((p) => p.id === pageId);
    if (index < 0) throw new MutationError('invalid-operation');
    const page = pages[index]!;
    const old = this.annotations(page).find((a) => a.id === id);
    if (
      old?.source?.locked ||
      (old && value && old.kind !== value.kind) ||
      (value && (value.id !== id || value.source?.slot !== old?.source?.slot))
    )
      throw new MutationError('invalid-operation');
    if (
      (!old && !value) ||
      (old && value && JSON.stringify(old) === JSON.stringify(value))
    )
      return false;
    const slot = old?.source?.slot;
    const now = Date.now();
    const changes: AnnotationChange[] = (page.annotations ?? []).filter(
      (a) => a.id !== id,
    );
    if (value || slot !== undefined)
      changes.push(
        Object.freeze({
          id,
          ...(slot !== undefined ? { slot } : {}),
          value: value
            ? Object.freeze(
                structuredClone({
                  ...value,
                  date: Math.max(now, old?.created ?? now),
                  ...(slot === undefined
                    ? { created: old?.created ?? now }
                    : {}),
                }),
              )
            : null,
        }),
      );
    const next = pages.map((p, i) =>
      i === index ? { ...page, annotations: Object.freeze(changes) } : p,
    );
    validateAnnotationPlan(next);
    this.past.push({ pages, selected });
    this.future = [];
    this.trimHistory();
    this.publish(next, selected);
    return true;
  }

  setText(pageId: string, values: readonly AddedText[]): boolean {
    const { pages } = this.state;
    const index = pages.findIndex((page) => page.id === pageId);
    if (index < 0) throw new MutationError('invalid-operation');
    if (
      values.length > textEditorPolicy.maxPageObjects ||
      new Set(values.map((v) => v.id)).size !== values.length
    )
      throw new MutationError('invalid-operation');
    values.forEach(validateAddedText);
    if (
      JSON.stringify(pages[index]!.addedText ?? []) === JSON.stringify(values)
    )
      return false;
    // Own nested values so a caller cannot mutate a committed/history snapshot.
    const owned = values.map((v) =>
      Object.freeze({
        ...v,
        style: Object.freeze({ ...v.style }),
        ...(v.clip ? { clip: Object.freeze([...v.clip]) as PageBox } : {}),
        matrix: Object.freeze([...v.matrix]) as AddedText['matrix'],
      }),
    );
    return this.setPageObjects(pageId, { addedText: Object.freeze(owned) });
  }
  setGraphics(pageId: string, values: readonly AddedGraphic[]): boolean {
    const owned = values.map((v) =>
      Object.freeze({
        ...v,
        matrix: Object.freeze([...v.matrix]) as AddedGraphic['matrix'],
        ...(v.clip ? { clip: Object.freeze([...v.clip]) as PageBox } : {}),
        ...(v.kind === 'shape'
          ? {
              start: Object.freeze([...v.start]) as readonly [number, number],
              end: Object.freeze([...v.end]) as readonly [number, number],
            }
          : { asset: ownAsset(v.asset) }),
      }),
    );
    return this.setPageObjects(pageId, { graphics: Object.freeze(owned) });
  }
  reorderObject(
    pageId: string,
    id: string,
    move: 'forward' | 'backward' | 'front' | 'back',
  ): boolean {
    const page = this.state.pages.find((p) => p.id === pageId);
    if (!page) throw new MutationError('invalid-operation');
    const order = orderedPageObjects(page).map((v) => v.id),
      index = order.indexOf(id);
    if (index < 0) throw new MutationError('invalid-operation');
    const target =
      move === 'front'
        ? order.length - 1
        : move === 'back'
          ? 0
          : Math.max(
              0,
              Math.min(order.length - 1, index + (move === 'forward' ? 1 : -1)),
            );
    order.splice(index, 1);
    order.splice(target, 0, id);
    return this.setPageObjects(pageId, { objectOrder: order });
  }
  private setPageObjects(pageId: string, patch: Partial<PageObjects>): boolean {
    const { pages, selected } = this.state;
    const index = pages.findIndex((p) => p.id === pageId);
    if (index < 0) throw new MutationError('invalid-operation');
    const old = pages[index]!,
      value = { ...old, ...patch };
    const ids = [...(value.addedText ?? []), ...(value.graphics ?? [])].map(
      (v) => v.id,
    );
    const prior = patch.objectOrder ?? orderedPageObjects(old).map((v) => v.id);
    const objectOrder = [
      ...prior.filter((id) => ids.includes(id)),
      ...ids.filter((id) => !prior.includes(id)),
    ];
    const next = pages.map((p, i) =>
      i === index ? { ...value, objectOrder: Object.freeze(objectOrder) } : p,
    );
    validateTextPlan(next);
    validateGraphicPlan(next);
    if (JSON.stringify(old) === JSON.stringify(next[index])) return false;
    this.past.push({ pages, selected });
    this.future = [];
    this.trimHistory();
    this.publish(next, selected);
    return true;
  }
  private trimHistory(): void {
    const historyBytes = () => {
      const seen = new Set<readonly AddedText[]>();
      let bytes = 0,
        assetBytes = 0;
      const assets = new Set<Blob>();
      const graphics = new Set<readonly AddedGraphic[]>();
      const annotations = new Set<PdfAnnotation>();
      for (const entry of [...this.past, ...this.future])
        for (const page of entry.pages) {
          for (const change of page.annotations ?? []) {
            bytes += 48;
            const a = change.value;
            if (!a || annotations.has(a)) continue;
            annotations.add(a);
            bytes +=
              128 +
              40 * annotationWeight(a) +
              (a.kind === 'Text' ? 2 * a.contents.length : 0);
          }
          if (page.graphics && !graphics.has(page.graphics)) {
            graphics.add(page.graphics);
            bytes += JSON.stringify(page.graphics).length * 2;
            for (const v of page.graphics)
              if (v.kind === 'image' && !assets.has(v.asset.blob)) {
                assets.add(v.asset.blob);
                assetBytes += v.asset.blob.size;
              }
          }
          if (page.addedText && !seen.has(page.addedText)) {
            seen.add(page.addedText);
            let size = this.textSizes.get(page.addedText);
            if (size === undefined) {
              size = JSON.stringify(page.addedText).length * 2;
              this.textSizes.set(page.addedText, size);
            }
            bytes += size;
          }
        }
      return { metadata: bytes, assets: assetBytes };
    };
    while (
      historyBytes().metadata > textEditorPolicy.maxHistoryBytes ||
      historyBytes().assets > graphicPolicy.maxDocumentBytes ||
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
