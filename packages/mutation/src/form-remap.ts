import {
  CompatibilityError,
  MutationError,
  formPolicy,
  validFormName,
  type CompatibilityWarning,
  type CompositionPage,
  type FormPlan,
  type LogicalPage,
} from '@pdf/pdf-core';
import {
  PDFArray,
  PDFBool,
  PDFDict,
  PDFHexString,
  PDFString,
  type PDFDocument,
  type PDFObjectCopier,
  type PDFPage,
  type PDFRef,
} from 'pdf-lib';
import { key, nameOf } from './compatibility';
import { readFormText, type FieldNode } from './form-read';
import {
  fieldProperties,
  widgetProperties,
  type FormStructure,
} from './form-structure';
import { transformWidget } from './geometry-output';

interface Placement {
  readonly logical: LogicalPage;
  readonly page: PDFPage;
  readonly replica: number;
  readonly widgets: Map<PDFRef, PDFRef>;
}
interface Source {
  readonly form: FormStructure;
  readonly copier: PDFObjectCopier;
  readonly index: number;
  readonly placements: Map<number, Placement[]>;
  readonly repeats: Map<number, number>;
}
interface TreeNode {
  readonly ref: PDFRef;
  readonly children: PDFArray;
}
interface WidgetCopy {
  readonly original: FieldNode['widgets'][number];
  readonly placement: Placement;
  readonly index: number;
}

/** Rebuilds form ownership while reusing immutable appearance and font resources. */
export class FormRemapper {
  private readonly sources = new Map<string, Source>();
  private readonly pages = new Map<PDFRef, Placement>();
  private readonly fields = new Map<PDFRef, string>();
  private readonly originals = new Map<string, PDFRef>();
  private readonly copyWidgets = new Map<string, PDFRef>();
  private readonly copyPages = new Map<PDFRef, PDFRef[]>();
  private readonly branches = new Map<string, TreeNode>();
  private readonly names = new Set<string>();
  private readonly resources: PDFDict;
  private readonly roots: PDFArray;
  private widgetCount = 0;
  private fontSerial = 0;

  constructor(private readonly output: PDFDocument) {
    this.resources = output.context.obj({});
    this.roots = output.context.obj([]);
  }

  addSource(
    id: string,
    form: FormStructure,
    copier: PDFObjectCopier,
    index: number,
  ) {
    this.sources.set(id, {
      form,
      copier,
      index,
      placements: new Map(),
      repeats: new Map(),
    });
  }

  addPage(logical: CompositionPage, page: PDFPage) {
    if (logical.ownFormWidgets) return;
    const source = this.sources.get(logical.sourceId);
    if (!source) return;
    const placements = source.placements.get(logical.sourceIndex) ?? [];
    const occurrence = source.repeats.get(logical.sourceIndex) ?? 0;
    if (logical.formReplica === undefined)
      source.repeats.set(logical.sourceIndex, occurrence + 1);
    const placement = {
      logical,
      page,
      // Viewer copies have a stable replica ID. Composition outputs can also
      // repeat the same underlying source page without going through the viewer.
      replica: logical.formReplica ?? -occurrence,
      widgets: new Map<PDFRef, PDFRef>(),
    };
    placements.push(placement);
    source.placements.set(logical.sourceIndex, placements);
    this.pages.set(page.ref, placement);
  }

  widget(page: PDFRef, original: PDFRef): PDFRef {
    const ref = this.pages.get(page)?.widgets.get(original);
    if (!ref) throw new MutationError('invalid-output');
    return ref;
  }

  originalField(id: string): string | undefined {
    return this.originals.get(id)?.toString();
  }

  pageWidgets(page: PDFRef): Iterable<readonly [PDFRef, PDFRef]> {
    return this.pages.get(page)?.widgets ?? [];
  }

  sessionWidget(id: string): PDFRef | undefined {
    return this.copyWidgets.get(id);
  }

  sessionPageWidgets(page: PDFRef): readonly PDFRef[] {
    return this.copyPages.get(page) ?? [];
  }

  build(
    warnings: Set<CompatibilityWarning>,
    pages: readonly LogicalPage[],
    changes?: FormPlan,
  ) {
    let needAppearances = false;
    const calculationOrder: PDFRef[] = [];
    const copies =
      changes?.filter(
        ({ id, field }) =>
          id.startsWith('copy-') &&
          field?.widgets.some(({ sourceAppearance }) => sourceAppearance),
      ) ?? [];
    const logicalPages = new Map(
      copies.length
        ? pages.map((page, index) => [
            page.id,
            { logical: page, page: this.output.getPage(index) },
          ])
        : [],
    );
    for (const source of this.sources.values()) {
      const groups = source.form.fields.flatMap((field) => {
        const replicas = new Map<number, WidgetCopy[]>();
        field.widgets.forEach((original, index) => {
          for (const placement of source.placements.get(
            original.widget.pageIndex,
          ) ?? []) {
            const copies = replicas.get(placement.replica) ?? [];
            copies.push({ original, placement, index });
            replicas.set(placement.replica, copies);
            if (++this.widgetCount > formPolicy.widgets)
              throw new CompatibilityError('structure-limit', 'form-widgets');
          }
        });
        return [...replicas].map(([replica, widgets]) => ({
          field,
          replica,
          widgets,
        }));
      });
      const originals = new Map(
        copies.length
          ? source.form.fields.flatMap((field) =>
              field.widgets.map(
                (original, index) =>
                  [original.widget.id, { field, original, index }] as const,
              ),
            )
          : [],
      );
      const explicit = copies.flatMap(({ id, field }) => {
        if (!field) return [];
        const replica = Number(id.split('-')[1]);
        const seeds = field.widgets.flatMap((widget) => {
          const before = widget.sourceAppearance
            ? originals.get(widget.sourceAppearance)
            : undefined;
          const destination = widget.pageId
            ? logicalPages.get(widget.pageId)
            : undefined;
          if (!before || !destination || before.field.field.kind !== field.kind)
            return [];
          const placement = {
            ...destination,
            replica,
            widgets: new Map<PDFRef, PDFRef>(),
          };
          return [{ ...before, placement, id: widget.id }];
        });
        const first = seeds[0]?.field;
        return first && seeds.every((seed) => seed.field === first)
          ? [{ field, first, seeds, replica }]
          : [];
      });
      if (!groups.length && !explicit.length) continue;
      const fontNames = this.copyResources(source);
      const calculated = source.form.calculationOrder;
      const byReplica = new Map<number, Map<PDFRef, PDFRef>>();
      needAppearances ||=
        source.form.root.lookup(key('NeedAppearances')) === PDFBool.True;
      // Allocate the original names before allocating names for replicas.
      groups.sort(
        (left, right) =>
          Number(right.replica === 0) - Number(left.replica === 0),
      );
      for (const { field, replica, widgets } of groups) {
        if (this.fields.size >= formPolicy.fields)
          throw new CompatibilityError('structure-limit', 'form-fields');
        const name = this.allocateName(field.field.name, replica, source.index);
        if (name !== field.field.name) warnings.add('form-field-renamed');
        const ref = this.writeField(
          source,
          field,
          name,
          widgets,
          fontNames,
          warnings,
        );
        if (replica === 0) this.originals.set(field.field.id, ref);
        if (calculated?.length) {
          const targets = byReplica.get(replica) ?? new Map<PDFRef, PDFRef>();
          targets.set(field.ref, ref);
          byReplica.set(replica, targets);
        }
      }
      for (const { field, first, seeds, replica } of explicit) {
        if (
          !this.available(field.name) ||
          this.fields.size >= formPolicy.fields
        )
          throw new CompatibilityError('forms-complex', 'form-name');
        this.names.add(field.name);
        this.widgetCount += seeds.length;
        if (this.widgetCount > formPolicy.widgets)
          throw new CompatibilityError('structure-limit', 'form-widgets');
        const ref = this.writeField(
          source,
          first,
          field.name,
          seeds,
          fontNames,
          warnings,
        );
        this.originals.set(field.id, ref);
        for (const seed of seeds) {
          const page = seed.placement.page.ref;
          const mapped = seed.placement.widgets.get(seed.original.ref)!;
          this.copyWidgets.set(seed.id, mapped);
          const refs = this.copyPages.get(page) ?? [];
          refs.push(mapped);
          this.copyPages.set(page, refs);
        }
        if (calculated?.length) {
          const targets = byReplica.get(replica) ?? new Map<PDFRef, PDFRef>();
          targets.set(first.ref, ref);
          byReplica.set(replica, targets);
        }
      }
      if (calculated)
        for (const targets of byReplica.values())
          for (const original of calculated) {
            const target = targets.get(original);
            if (target) calculationOrder.push(target);
          }
    }
    if (!this.roots.size()) return;
    const form = this.output.context.obj({ Fields: this.roots });
    if (this.resources.keys().length) form.set(key('DR'), this.resources);
    if (needAppearances) form.set(key('NeedAppearances'), PDFBool.True);
    if (calculationOrder.length)
      form.set(key('CO'), this.output.context.obj(calculationOrder));
    this.output.catalog.set(
      key('AcroForm'),
      this.output.context.register(form),
    );
  }

  verify(
    reopened: PDFDocument,
    form: FormStructure | undefined,
    changed: ReadonlySet<string>,
  ) {
    if (
      !changed.size &&
      ((form?.fields.length ?? 0) !== this.fields.size ||
        (form?.widgets.size ?? 0) !== this.widgetCount)
    )
      throw new MutationError('invalid-output');
    const reopenedNames = new Map(
      (form?.fields ?? []).map(({ ref, field }) => [ref, field.name]),
    );
    for (const [ref, name] of this.fields) {
      if (changed.has(ref.toString())) continue;
      if (
        reopenedNames.get(ref) !== name ||
        this.output.context.lookup(ref)?.toString() !==
          reopened.context.lookup(ref)?.toString()
      )
        throw new MutationError('invalid-output');
    }
  }

  private available(name: string) {
    if (this.names.has(name) || this.branches.has(name)) return false;
    for (
      let dot = name.indexOf('.');
      dot !== -1;
      dot = name.indexOf('.', dot + 1)
    ) {
      if (this.names.has(name.slice(0, dot))) return false;
    }
    return true;
  }

  private allocateName(original: string, replica: number, sourceIndex: number) {
    let name = original;
    if (replica !== 0 || !this.available(name)) {
      const prefix =
        replica === 0
          ? `PDFNekoSource${sourceIndex + 1}`
          : `PDFNekoCopy${Math.abs(replica)}`;
      name = `${prefix}.${original}`;
      for (let i = 2; !this.available(name); i++)
        name = `${prefix}_${i}.${original}`;
    }
    if (!validFormName(name) || name.split('.').length > formPolicy.depth + 1)
      throw new CompatibilityError('structure-limit', 'form-name');
    this.names.add(name);
    return name;
  }

  private copyResources({ form, copier }: Source) {
    const fonts = new Map<string, string>();
    const resources = form.root.lookupMaybe(key('DR'), PDFDict);
    for (const [category, value] of resources?.entries() ?? []) {
      const copied = copier.copy(value);
      const entries = this.output.context.lookup(copied);
      const existing = this.resources.get(category);
      if (!(entries instanceof PDFDict)) {
        if (existing && existing.toString() !== copied.toString())
          throw new CompatibilityError('catalog-conflict', 'form-resources');
        if (!existing) this.resources.set(category, copied);
        continue;
      }
      const merged =
        this.resources.lookupMaybe(category, PDFDict) ??
        this.output.context.obj({});
      for (const [name, resource] of entries.entries()) {
        let alias = name;
        if (merged.has(name) && merged.get(name) !== resource) {
          if (category !== key('Font'))
            throw new CompatibilityError('catalog-conflict', 'form-resources');
          do alias = key(`PDFNekoFont${++this.fontSerial}`);
          while (merged.has(alias) || entries.has(alias));
          fonts.set(name.decodeText(), alias.toString());
        }
        merged.set(alias, resource);
      }
      this.resources.set(category, merged);
    }
    return fonts;
  }

  private writeField(
    { form, copier }: Source,
    node: FieldNode,
    name: string,
    widgets: readonly WidgetCopy[],
    fonts: ReadonlyMap<string, string>,
    warnings: Set<CompatibilityWarning>,
  ) {
    const context = this.output.context;
    const parts = name.split('.');
    let path = '',
      parent: PDFRef | undefined,
      siblings = this.roots;
    for (const part of parts.slice(0, -1)) {
      path = path ? `${path}.${part}` : part;
      let branch = this.branches.get(path);
      if (!branch) {
        const children = context.obj([]);
        const dict = context.obj({
          T: PDFHexString.fromText(part),
          Kids: children,
        });
        if (parent) dict.set(key('Parent'), parent);
        branch = { ref: context.register(dict), children };
        siblings.push(branch.ref);
        this.branches.set(path, branch);
      }
      parent = branch.ref;
      siblings = branch.children;
    }
    const kids = context.obj([]);
    const field = context.obj({
      T: PDFHexString.fromText(parts.at(-1)!),
      Kids: kids,
    });
    const ref = context.register(field);
    siblings.push(ref);
    this.fields.set(ref, name);
    if (parent) field.set(key('Parent'), parent);
    for (const property of fieldProperties) {
      if (property === 'T') continue;
      const value =
        node.dict.get(key(property)) ??
        node.attributes[property as keyof FieldNode['attributes']] ??
        (property === 'DA' || property === 'Q'
          ? form.root.get(key(property))
          : undefined);
      if (value) field.set(key(property), copier.copy(value));
    }
    this.renameFonts(field, fonts);
    if (node.field.kind === 'radio') {
      if (node.attributes.Opt instanceof PDFArray) {
        const options = node.attributes.Opt;
        field.set(
          key('Opt'),
          context.obj(
            widgets.map(({ index }) => copier.copy(options.get(index))),
          ),
        );
      }
      for (const property of ['V', 'DV']) {
        const choice = nameOf(field.lookup(key(property)));
        if (
          choice &&
          choice !== 'Off' &&
          !widgets.some(({ original }) => original.widget.onState === choice)
        ) {
          field.set(key(property), key('Off'));
          warnings.add('form-selection-omitted');
        }
      }
    }
    for (const { original, placement } of widgets) {
      const dict = context.obj({
        Subtype: 'Widget',
        P: placement.page.ref,
        Parent: ref,
      });
      for (const property of widgetProperties) {
        if (property === 'P' || property === 'Parent') continue;
        const value = original.dict.get(key(property));
        if (value) dict.set(key(property), copier.copy(value));
      }
      this.renameFonts(dict, fonts);
      if (placement.logical.edit) {
        const { transform, clip } = placement.logical.edit;
        transformWidget(this.output, dict, transform, clip);
      }
      const widgetRef = context.register(dict);
      kids.push(widgetRef);
      placement.widgets.set(original.ref, widgetRef);
    }
    return ref;
  }

  private renameFonts(dict: PDFDict, fonts: ReadonlyMap<string, string>) {
    if (!fonts.size || !dict.has(key('DA'))) return;
    const appearance = readFormText(dict.lookup(key('DA')), 8192);
    if (appearance === undefined)
      throw new CompatibilityError('forms-complex', 'form-da');
    const updated = appearance.replace(
      /(\/[^\s/<>()[\]{}%]+)([\s]+[+-]?(?:\d+\.?\d*|\.\d+)[\s]+Tf\b)/gu,
      (match: string, name: string, tail: string) => {
        const decoded = name
          .slice(1)
          .replace(/#([\dA-Fa-f]{2})/gu, (_, code: string) =>
            String.fromCharCode(Number.parseInt(code, 16)),
          );
        const alias = fonts.get(decoded);
        return alias ? `${alias}${tail}` : match;
      },
    );
    if (updated !== appearance) dict.set(key('DA'), PDFString.of(updated));
  }
}
