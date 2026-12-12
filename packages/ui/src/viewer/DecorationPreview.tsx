import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import {
  decorationBoxes,
  decorationMatrices,
  decorationTextBox,
  identityMatrix,
  signatureCropFrame,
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
import { InkStrokes } from './InkStrokes';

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
      box.text === undefined ? [] : [{ ...decorationTextBox(group, box), key }],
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
  const held = useRef<{
    x: number;
    y: number;
    pointer: number;
    nodes: () => readonly SVGElement[];
  } | null>(null);
  const resize = useRef<{
    x: number;
    pointer: number;
    transform: DOMMatrix;
    boxWidth: number;
    painting: SVGElement;
  } | null>(null);
  const previewFrame = useRef(0);
  const previews = useRef<readonly SVGElement[]>([]);
  const nextPreview = useRef<{
    nodes: () => readonly SVGElement[];
    transform: string;
  } | null>(null);
  function clearGesture() {
    cancelAnimationFrame(previewFrame.current);
    previewFrame.current = 0;
    nextPreview.current = null;
    for (const node of previews.current) node.removeAttribute('transform');
    previews.current = [];
  }
  useEffect(() => () => cancelAnimationFrame(previewFrame.current), []);
  function previewGesture(
    nodes: () => readonly SVGElement[],
    transform: string,
  ) {
    nextPreview.current = { nodes, transform };
    if (previewFrame.current) return;
    previewFrame.current = requestAnimationFrame(() => {
      previewFrame.current = 0;
      const next = nextPreview.current;
      if (next) {
        previews.current = next.nodes();
        for (const node of previews.current)
          node.setAttribute('transform', next.transform);
      }
    });
  }
  if (!ctx || !geometry || (!boxResult.values.length && !boxResult.error))
    return null;
  const [width, height] = visibleSize(geometry);
  const places = boxResult.values.flatMap(({ box, group, key }) => {
    const layout =
      prepared.key === input ? prepared.values.get(key) : undefined;
    if (box.text !== undefined && !layout) return [];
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
    clearGesture();
    if (dx === 0 && dy === 0) return;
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
  function adjustWidth(factor: number) {
    const draft = ctx?.draft;
    if (!ctx || !draft?.signature || !('width' in draft)) return;
    const width = Math.max(1, Math.min(100, draft.width * factor));
    ctx.setDraft(
      draft.kind === 'text'
        ? {
            ...draft,
            width,
            style: {
              ...draft.style,
              size: Math.max(
                4,
                Math.min(288, (draft.style.size * width) / draft.width),
              ),
            },
          }
        : { ...draft, width },
    );
  }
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
                <g className="decoration-paint">
                  <Painting group={group} box={box} layout={layout} />
                  {group.signature &&
                    ctx.open &&
                    ctx.signatures &&
                    ctx.ready &&
                    !ctx.draft &&
                    i === 0 &&
                    !box.companionOf && (
                      <rect
                        className="signature-select"
                        width={box.width}
                        height={box.height}
                        tabIndex={0}
                        role="button"
                        aria-label={ctx.text.edit}
                        onClick={() => ctx.editGroup(group)}
                        onKeyDown={(event) => {
                          if (event.key !== 'Enter' && event.key !== ' ')
                            return;
                          event.preventDefault();
                          event.stopPropagation();
                          ctx.editGroup(group);
                        }}
                      />
                    )}
                  {ctx.draft?.id === group.id &&
                    i === 0 &&
                    !box.companionOf && (
                      <rect
                        className="decoration-drag"
                        width={box.width}
                        height={box.height}
                        {...(group.signature
                          ? {
                              tabIndex: 0,
                              role: 'button',
                              'aria-label': ctx.signatureText.place,
                            }
                          : {})}
                        onKeyDown={(event) => {
                          if (event.nativeEvent.isComposing) return;
                          const arrows: Record<string, [number, number]> = {
                            ArrowLeft: [-1, 0],
                            ArrowRight: [1, 0],
                            ArrowUp: [0, -1],
                            ArrowDown: [0, 1],
                          };
                          const step = arrows[event.key];
                          if (!ctx.draft?.signature || !step) return;
                          event.preventDefault();
                          event.stopPropagation();
                          const p = ctx.draft.position;
                          const n = event.shiftKey ? 10 : 1;
                          ctx.setDraft({
                            ...ctx.draft,
                            position: {
                              ...p,
                              x:
                                p.x +
                                step[0] *
                                  n *
                                  (p.units === 'percent' ? 100 / width : 1),
                              y:
                                p.y +
                                step[1] *
                                  n *
                                  (p.units === 'percent' ? 100 / height : 1),
                            },
                          });
                        }}
                        onPointerDown={(event) => {
                          if (event.button !== 0 || !event.isPrimary) return;
                          const rect = event.currentTarget;
                          const svg = rect.ownerSVGElement;
                          if (!svg) return;
                          rect.setPointerCapture(event.pointerId);
                          held.current = {
                            x: event.clientX,
                            y: event.clientY,
                            pointer: event.pointerId,
                            nodes: () =>
                              Array.from(
                                svg.querySelectorAll<SVGElement>(
                                  'g[data-decoration-group]',
                                ),
                              ).filter(
                                (element) =>
                                  element.dataset.decorationGroup === group.id,
                              ),
                          };
                        }}
                        onPointerMove={(event) => {
                          const active = held.current;
                          if (active?.pointer !== event.pointerId) return;
                          const x = (event.clientX - active.x) / scale;
                          const y = (event.clientY - active.y) / scale;
                          previewGesture(active.nodes, `translate(${x} ${y})`);
                        }}
                        onPointerUp={drag}
                        onLostPointerCapture={() => {
                          held.current = null;
                          clearGesture();
                        }}
                      />
                    )}
                  {ctx.draft?.id === group.id &&
                    group.signature &&
                    !box.companionOf &&
                    i === 0 && (
                      <rect
                        role="button"
                        tabIndex={0}
                        aria-label={ctx.signatureText.sizeHandle}
                        className="signature-resize"
                        x={Math.max(0, box.width - 8)}
                        y={Math.max(0, box.height - 8)}
                        width={10}
                        height={10}
                        onPointerDown={(event) => {
                          if (event.button !== 0 || !event.isPrimary) return;
                          const painting =
                            event.currentTarget.closest<SVGElement>(
                              '.decoration-paint',
                            );
                          const screen = event.currentTarget
                            .getScreenCTM()
                            ?.inverse();
                          if (!screen || !painting) return;
                          event.currentTarget.setPointerCapture(
                            event.pointerId,
                          );
                          resize.current = {
                            pointer: event.pointerId,
                            transform: screen,
                            x: new DOMPoint(
                              event.clientX,
                              event.clientY,
                            ).matrixTransform(screen).x,
                            boxWidth: box.width,
                            painting,
                          };
                        }}
                        onPointerMove={(event) => {
                          const active = resize.current;
                          if (
                            active?.pointer !== event.pointerId ||
                            !('width' in group)
                          )
                            return;
                          const next = new DOMPoint(
                            event.clientX,
                            event.clientY,
                          ).matrixTransform(active.transform).x;
                          const desired =
                            group.width *
                            (1 + (next - active.x) / active.boxWidth);
                          const scaled =
                            Math.min(100, Math.max(1, desired)) / group.width;
                          const x = box.width / 2;
                          const y = box.height / 2;
                          previewGesture(
                            () => [active.painting],
                            `translate(${x} ${y}) scale(${scaled}) translate(${-x} ${-y})`,
                          );
                        }}
                        onPointerUp={(event) => {
                          const handle = resize.current;
                          if (handle?.pointer !== event.pointerId) return;
                          resize.current = null;
                          clearGesture();
                          const next = new DOMPoint(
                            event.clientX,
                            event.clientY,
                          ).matrixTransform(handle.transform).x;
                          adjustWidth(1 + (next - handle.x) / handle.boxWidth);
                        }}
                        onLostPointerCapture={() => {
                          resize.current = null;
                          clearGesture();
                        }}
                        onKeyDown={(event) => {
                          if (event.nativeEvent.isComposing) return;
                          if (
                            event.key !== 'ArrowLeft' &&
                            event.key !== 'ArrowRight'
                          )
                            return;
                          event.preventDefault();
                          event.stopPropagation();
                          adjustWidth(event.key === 'ArrowLeft' ? 0.95 : 1.05);
                        }}
                      />
                    )}
                </g>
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
  if (group.kind === 'image' && box.text === undefined) {
    const frame = group.crop
      ? signatureCropFrame(box.width, box.height, group.crop)
      : { width: box.width, height: box.height, left: 0, top: 0 };
    return (
      <svg width={box.width} height={box.height} style={{ overflow: 'hidden' }}>
        <g transform={`translate(${-frame.left} ${-frame.top})`}>
          <GraphicPreview
            object={{
              kind: 'image',
              id: group.id,
              asset: group.asset,
              opacity: group.opacity,
              width: frame.width,
              height: frame.height,
              matrix: identityMatrix,
              aspectLocked: true,
            }}
          />
        </g>
      </svg>
    );
  }
  if (group.kind === 'ink' && box.text === undefined)
    return (
      <g
        opacity={group.opacity}
        transform={`scale(${box.width / group.ink.width} ${box.height / group.ink.height})`}
      >
        <InkStrokes
          strokes={group.ink.strokes}
          color={group.ink.color}
          width={group.ink.penWidth}
        />
      </g>
    );
  return (
    <g opacity={group.opacity} aria-label={box.text}>
      {layout && (
        <path
          d={layout.path}
          fill={decorationTextBox(group, box).style.color}
        />
      )}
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

export function SignaturePlacement({ page }: { page: LogicalPage }) {
  const ctx = useDecorations();
  if (!ctx?.placing) return null;
  const [width, height] = visibleSize(
    ctx.controller.editor.geometry(page).geometry,
  );
  return (
    <button
      type="button"
      className="signature-place-layer"
      aria-label={ctx.signatureText.place}
      onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const x =
          event.detail && rect.width
            ? (width * (event.clientX - rect.left)) / rect.width - width / 2
            : 0;
        const y =
          event.detail && rect.height
            ? (height * (event.clientY - rect.top)) / rect.height - height / 2
            : 0;
        ctx.place(page.id, x, y);
      }}
    />
  );
}
