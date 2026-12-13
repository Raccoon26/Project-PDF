import {
  CompatibilityError,
  transformBox,
  withFormWidgets,
  type CompatibilityWarning,
  type FormChange,
  type FormPlan,
  type FormWidget,
  type LogicalPage,
} from '@pdf/pdf-core';
import type { PDFDocument, PDFRef } from 'pdf-lib';
import type { FormRemapper } from './form-remap';
import type { FormGraph } from './form-read';

/** Bind session widget locations only after the output page tree exists. */
export function bindOutputForms(
  pdf: PDFDocument,
  pages: readonly LogicalPage[],
  changes: FormPlan,
  graph: FormGraph,
  remapper: FormRemapper,
  warnings: Set<CompatibilityWarning>,
): FormPlan {
  const byId = new Map(pages.map((page, index) => [page.id, index]));
  const bySource = new Map(
    pages.flatMap((page, index) =>
      page.kind === 'source' && page.formReplica === undefined
        ? [[page.sourceIndex, index] as const]
        : [],
    ),
  );
  const outputIds = new Set(graph.fields.map(({ field }) => field.id));
  const changeIds = new Set(changes.map(({ id }) => id));
  const widgetIds = new Set(
    graph.fields.flatMap(({ widgets }) =>
      widgets.map(({ widget }) => widget.id),
    ),
  );
  const originalWidgets = new Map<string, string>();
  for (const [sourceIndex, index] of bySource)
    for (const [before, after] of remapper.pageWidgets(pdf.getPage(index).ref))
      originalWidgets.set(
        `${sourceIndex}:${widgetId(before)}`,
        widgetId(after),
      );
  let serial = 0;

  return changes.flatMap((change): FormChange[] => {
    const id = remapper.originalField(change.id) ?? change.id;
    const field = change.field;
    if (!field) return outputIds.has(id) ? [{ id, field: null }] : [];
    const widgets = field.widgets.flatMap(
      ({
        pageId,
        sourceAppearance: _sourceAppearance,
        ...widget
      }): FormWidget[] => {
        const index = pageId
          ? byId.get(pageId)
          : bySource.get(widget.pageIndex);
        if (index === undefined) return [];
        const { transform, clip } = pages[index]!.edit ?? {};
        const [x0, y0, x1, y1] = widget.box;
        if (
          clip &&
          (x0 < clip[0] - 1e-7 ||
            y0 < clip[1] - 1e-7 ||
            x1 > clip[2] + 1e-7 ||
            y1 > clip[3] + 1e-7)
        )
          throw new CompatibilityError('annotation-geometry', 'clipped-widget');
        const offset = transform
          ? Math.round((Math.atan2(transform[1], transform[0]) * 180) / Math.PI)
          : 0;
        const mapped = originalWidgets.get(`${widget.pageIndex}:${widget.id}`);
        const seeded = remapper.sessionWidget(widget.id);
        return [
          {
            ...widget,
            id: seeded
              ? widgetId(seeded)
              : (mapped ??
                (widgetIds.has(widget.id)
                  ? `session-${widget.id}`
                  : widget.id)),
            pageIndex: index,
            box: transform ? transformBox(transform, widget.box) : widget.box,
            rotation: ((((widget.rotation ?? 0) + offset) % 360) + 360) % 360,
          },
        ];
      },
    );
    if (!widgets.length) return outputIds.has(id) ? [{ id, field: null }] : [];
    let boundId = id;
    if (!outputIds.has(id) && !/^(?:new|copy)-/u.test(id)) {
      do boundId = `new-${++serial}`;
      while (changeIds.has(boundId));
    }
    const bound = withFormWidgets({ ...field, id: boundId }, widgets);
    if (
      change.omittedSelection ||
      field.value !== bound.value ||
      field.defaultValue !== bound.defaultValue
    )
      warnings.add('form-selection-omitted');
    if (change.id.startsWith('copy-')) warnings.add('form-field-renamed');
    return [{ ...change, id: bound.id, field: bound }];
  });
}

function widgetId(ref: PDFRef): string {
  return `${ref.objectNumber}R${ref.generationNumber || ''}`;
}
