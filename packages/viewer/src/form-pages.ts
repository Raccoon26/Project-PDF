import {
  withFormWidgets,
  type FormPlan,
  type LogicalPage,
  type PdfFormField,
} from '@pdf/pdf-core';

export function copyPageFields(
  fields: readonly PdfFormField[],
  pages: readonly LogicalPage[],
  copies: ReadonlyMap<string, string>,
  replica: number,
): FormPlan {
  const originals = new Map(
    pages.flatMap((page) =>
      page.kind === 'source' && page.formReplica === undefined
        ? [[page.sourceIndex, page.id] as const]
        : [],
    ),
  );
  const names = new Set(fields.map(({ name }) => name));
  const parents = new Set<string>();
  const ancestors = (name: string) =>
    name
      .split('.')
      .slice(0, -1)
      .map((_, index, parts) => parts.slice(0, index + 1).join('.'));
  for (const name of names)
    for (const parent of ancestors(name)) parents.add(parent);
  return fields.flatMap((field, index) => {
    if (!field.configurable) return [];
    const id = `copy-${replica}-${index + 1}`;
    const widgets = field.widgets.flatMap((widget, ordinal) => {
      const page = widget.pageId ?? originals.get(widget.pageIndex);
      const pageId = page && copies.get(page);
      const sourceAppearance =
        widget.sourceAppearance ??
        (/^[1-9][0-9]*R[0-9]*$/u.test(widget.id) ? widget.id : undefined);
      return pageId
        ? [
            {
              ...widget,
              id: `${id}-${ordinal + 1}`,
              pageId,
              ...(sourceAppearance ? { sourceAppearance } : {}),
            },
          ]
        : [];
    });
    if (!widgets.length) return [];
    const base = field.id.startsWith('copy-')
      ? field.name.replace(/^PDFNekoCopy\d+(?:_\d+)?\./u, '')
      : field.name;
    const prefix = `PDFNekoCopy${replica}`;
    let name = `${prefix}.${base}`;
    for (
      let suffix = 2;
      names.has(name) ||
      parents.has(name) ||
      ancestors(name).some((part) => names.has(part));
      suffix++
    )
      name = `${prefix}_${suffix}.${base}`;
    names.add(name);
    for (const parent of ancestors(name)) parents.add(parent);
    const copy = withFormWidgets(
      {
        ...field,
        id,
        name,
        label: field.label === field.name ? name : field.label,
      },
      widgets,
    );
    return [
      {
        id,
        field: copy,
        ...(copy.value !== field.value ||
        copy.defaultValue !== field.defaultValue
          ? { omittedSelection: true as const }
          : {}),
      },
    ];
  });
}

export function removePageFields(
  plan: FormPlan,
  removed: ReadonlySet<string>,
): FormPlan {
  const kept = plan.flatMap((change) => {
    const field = change.field;
    if (!field) return [change];
    const widgets = field.widgets.filter(
      ({ pageId }) => !pageId || !removed.has(pageId),
    );
    if (widgets.length === field.widgets.length) return [change];
    if (!widgets.length)
      return /^(?:new|copy)-/u.test(change.id)
        ? []
        : [{ id: change.id, field: null }];
    const next = withFormWidgets(field, widgets);
    return [
      {
        ...change,
        field: next,
        ...(next.value !== field.value ||
        next.defaultValue !== field.defaultValue
          ? { omittedSelection: true as const }
          : {}),
      },
    ];
  });
  return kept.length === plan.length &&
    kept.every((entry, index) => entry === plan[index])
    ? plan
    : kept;
}
