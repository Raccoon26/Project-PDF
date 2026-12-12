import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import {
  decorationBoxes,
  decorationMatrices,
  decorationTextBox,
  identityMatrix,
  visibleSize,
  textEditorPolicy,
  type Decoration,
  type DecorationBox,
  type DecorationFields,
  type LogicalPage,
  type PageMatrix,
  type TextBox,
  type TextLayout,
} from '@pdf/pdf-core';
import { GraphicPreview } from './GraphicPreview';
import { useDecorations } from './decoration-context';

type Item = { group: Decoration; fields: DecorationFields };
const empty: readonly Item[] = [];
export function useDecorationCanvas(): boolean {
  const ctx = useDecorations();
  return (
    !!ctx &&
    (ctx.edit.decorations.length > 0 ||
      ctx.controller.editor.originalDecorations().length > 0 ||
      !!ctx.draft)
  );
}

export function DecorationPreview({
  page,
  scale,
  layer,
}: {
  page: LogicalPage;
  scale: number;
  layer: Decoration['layer'];
}) {
  const ctx = useDecorations();
  const items = ctx?.pageItems.get(page.id) ?? empty;
  const geometry = items.length
    ? ctx?.controller.editor.geometry(page).geometry
    : undefined;
  const boxResult = useMemo(() => {
    if (!geometry) return { values: [], error: false };
    try {
      return {
        values: items
          .filter(({ group }) => group.layer === layer)
          .flatMap(({ group, fields }) =>
            decorationBoxes(group, geometry, fields).map((box, slot) => ({
              group,
              box,
              key: `${group.id}:${slot}`,
            })),
          ),
        error: false,
      };
    } catch {
      return { values: [], error: true };
    }
  }, [items, layer, geometry]);
  const [prepared, setPrepared] = useState<{
    key: string;
    values: ReadonlyMap<string, TextLayout>;
    error: boolean;
  }>({
    key: '',
    values: new Map(),
    error: false,
  });
  const input = JSON.stringify(
    boxResult.values.flatMap(({ group, box, key }) =>
      group.kind === 'image' ? [] : [{ ...decorationTextBox(group, box), key }],
    ),
  );
  const controller = ctx?.controller;
  useEffect(() => {
    const requested = JSON.parse(input) as (TextBox & { key: string })[];
    if (!controller || !requested.length) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      void (async () => {
        const values = new Map<string, TextLayout>();
        let bytes = 0;
        for (const item of requested) {
          const layout = await controller.layoutText(item, abort.signal);
          bytes += layout.path.length * 2;
          if (
            layout.height + 1 > item.height ||
            bytes > textEditorPolicy.maxPreviewBytes
          )
            throw new Error('decoration-layout');
          values.set(item.key, layout);
        }
        if (!abort.signal.aborted)
          setPrepared({ key: input, values, error: false });
      })().catch(() => {
        if (!abort.signal.aborted)
          setPrepared({ key: input, values: new Map(), error: true });
      });
    }, 90);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [controller, input]);
  const held = useRef<{ x: number; y: number; pointer: number } | null>(null);
  if (!ctx || !geometry || (!boxResult.values.length && !boxResult.error))
    return null;
  const [width, height] = visibleSize(geometry);
  const places = boxResult.values.flatMap(({ box, group, key }) => {
    const layout =
      prepared.key === input ? prepared.values.get(key) : undefined;
    if (group.kind !== 'image' && !layout) return [];
    const measured = layout
      ? Math.ceil(layout.height + (box.rule ? 3 : 0) + 0.5)
      : box.height;
    try {
      return [
        {
          key,
          group,
          box: { ...box, height: measured },
          layout,
          matrices: decorationMatrices(group, geometry, {
            ...box,
            height: measured,
          }),
        },
      ];
    } catch {
      return [];
    }
  });
  const drag = (event: PointerEvent<SVGRectElement>) => {
    if (!ctx.draft || !held.current || held.current.pointer !== event.pointerId)
      return;
    const position = ctx.draft.position;
    const dx = (event.clientX - held.current.x) / scale;
    const dy = (event.clientY - held.current.y) / scale;
    held.current = null;
    ctx.setDraft({
      ...ctx.draft,
      position: {
        ...position,
        x:
          position.x + (position.units === 'percent' ? (100 * dx) / width : dx),
        y:
          position.y +
          (position.units === 'percent' ? (100 * dy) / height : dy),
      },
    });
  };
  return (
    <div
      className="decoration-preview"
      data-layer={layer}
      data-decoration-count={places.length}
    >
      {(boxResult.error || (prepared.key === input && prepared.error)) && (
        <p role="status">{ctx.text.previewError}</p>
      )}
      <svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}>
        {places.map(({ key, group, box, layout, matrices }) => (
          <g key={key} data-decoration-group={group.id}>
            {matrices.map((matrix, i) => (
              <g key={i} transform={svgMatrix(matrix)}>
                <Painting group={group} box={box} layout={layout} />
                {ctx.draft?.id === group.id && i === 0 && (
                  <rect
                    className="decoration-drag"
                    width={box.width}
                    height={box.height}
                    onPointerDown={(event) => {
                      if (event.button !== 0 || !event.isPrimary) return;
                      event.currentTarget.setPointerCapture(event.pointerId);
                      held.current = {
                        x: event.clientX,
                        y: event.clientY,
                        pointer: event.pointerId,
                      };
                    }}
                    onPointerUp={drag}
                    onPointerCancel={() => {
                      held.current = null;
                    }}
                  />
                )}
              </g>
            ))}
          </g>
        ))}
      </svg>
    </div>
  );
}
const svgMatrix = (matrix: PageMatrix) => `matrix(${matrix.join(' ')})`;
function Painting({
  group,
  box,
  layout,
}: {
  group: Decoration;
  box: DecorationBox;
  layout: TextLayout | undefined;
}) {
  if (group.kind === 'image')
    return (
      <GraphicPreview
        object={{
          kind: 'image',
          id: group.id,
          asset: group.asset,
          opacity: group.opacity,
          width: box.width,
          height: box.height,
          matrix: identityMatrix,
          aspectLocked: true,
        }}
      />
    );
  return (
    <g opacity={group.opacity} aria-label={box.text}>
      {layout && <path d={layout.path} fill={group.style.color} />}
      {box.rule && (
        <path
          d={`M 0 ${box.height - 1} H ${box.width}`}
          stroke="black"
          strokeWidth={0.5}
        />
      )}
    </g>
  );
}
