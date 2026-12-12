import { useContext } from 'react';
import {
  validateGraphic,
  multiplyMatrices,
  type ShapeKind,
  type AddedGraphic,
} from '@pdf/pdf-core';
import { EditingContext } from './text-editing-context';
export function GraphicModeButtons() {
  const ctx = useContext(EditingContext);
  if (!ctx) return null;
  const disabled =
    !ctx.enabled || !!ctx.draft || !!ctx.graphicDraft || ctx.busy;
  return (
    <>
      <button
        type="button"
        data-control="object.add-image"
        disabled={disabled}
        onClick={() => void ctx.chooseImage()}
      >
        {ctx.text.image}
      </button>
      {ctx.imagePhase === 'preparing' && (
        <button type="button" onClick={ctx.cancel}>
          {ctx.text.cancelImport}
        </button>
      )}
      <label>
        <span className="sr-only">{ctx.text.shape}</span>
        <select
          data-control="object.choose-shape"
          value={ctx.mode && ctx.tool !== 'text' ? (ctx.tool ?? '') : ''}
          disabled={disabled}
          onChange={(event) => ctx.chooseTool(event.target.value as ShapeKind)}
        >
          <option value="" disabled>
            {ctx.text.shape}
          </option>
          {(
            ['rectangle', 'ellipse', 'line', 'arrow', 'double-arrow'] as const
          ).map((v) => (
            <option key={v} value={v}>
              {ctx.text[v]}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
export function ObjectOrderTools() {
  const ctx = useContext(EditingContext);
  if (!ctx?.selection || (!ctx.object && !ctx.graphic)) return null;
  return (
    <div className="text-tool-actions">
      {(['back', 'backward', 'forward', 'front'] as const).map((move) => (
        <button
          key={move}
          type="button"
          disabled={!!ctx.draft || !!ctx.graphicDraft || !ctx.enabled}
          onClick={() => ctx.reorder(move)}
        >
          {ctx.text[move]}
        </button>
      ))}
    </div>
  );
}
export function GraphicTools() {
  const ctx = useContext(EditingContext);
  if (!ctx) return null;
  const object = ctx.graphicDraft ?? ctx.graphic;
  if (!object) return null;
  let valid = true;
  try {
    validateGraphic(object);
  } catch {
    valid = false;
  }
  const change = (value: AddedGraphic) => ctx.changeGraphic(value);
  const ratioFrame =
    Number.isFinite(object.width) &&
    object.width > 0 &&
    Number.isFinite(object.height) &&
    object.height > 0
      ? object
      : ctx.graphic;
  const aspectRatio = ratioFrame
    ? ratioFrame.width / ratioFrame.height
    : object.kind === 'image'
      ? object.asset.orientation >= 5
        ? object.asset.height / object.asset.width
        : object.asset.width / object.asset.height
      : 1;
  const number = (
    label: string,
    value: number,
    apply: (n: number) => void,
    min = 0,
    max = 14400,
  ) => (
    <label>
      {label}
      <input
        type="number"
        value={Number.isFinite(value) ? value : ''}
        min={min}
        max={max}
        step="any"
        onChange={(event) => apply(event.target.valueAsNumber)}
      />
    </label>
  );
  return (
    <div className="text-tools" inert={ctx.imagePhase !== null}>
      <div className="text-tool-actions">
        <button
          type="button"
          disabled={!!ctx.graphicDraft}
          onClick={ctx.duplicate}
        >
          {ctx.text.duplicateObject}
        </button>
        <button
          type="button"
          disabled={!!ctx.graphicDraft}
          onClick={ctx.remove}
        >
          {ctx.text.removeObject}
        </button>
      </div>
      <form
        className="text-inspector"
        aria-label={ctx.text.graphicOptions}
        onSubmit={(event) => {
          event.preventDefault();
          ctx.apply();
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (!event.nativeEvent.isComposing && event.key === 'Escape') {
            event.preventDefault();
            ctx.cancel();
          }
        }}
      >
        {number(
          ctx.text.width,
          object.width,
          (n) =>
            change({
              ...object,
              width: n,
              ...(object.kind === 'image' && object.aspectLocked
                ? { height: n / aspectRatio }
                : {}),
            }),
          1,
        )}
        {number(
          ctx.text.height,
          object.height,
          (n) =>
            change({
              ...object,
              height: n,
              ...(object.kind === 'image' && object.aspectLocked
                ? { width: n * aspectRatio }
                : {}),
            }),
          1,
        )}
        {number(
          ctx.text.opacity,
          object.opacity,
          (n) => change({ ...object, opacity: n }),
          0,
          1,
        )}
        {object.kind === 'image' ? (
          <label>
            <input
              type="checkbox"
              checked={object.aspectLocked}
              onChange={(e) =>
                change({ ...object, aspectLocked: e.target.checked })
              }
            />
            {ctx.text.aspect}
          </label>
        ) : (
          <>
            <label>
              {ctx.text.stroke}
              <input
                type="color"
                value={object.stroke}
                onChange={(e) => change({ ...object, stroke: e.target.value })}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={object.fill === null}
                onChange={(e) =>
                  change({
                    ...object,
                    fill: e.target.checked ? null : '#306ed8',
                  })
                }
              />
              {ctx.text.noFill}
            </label>
            {object.fill !== null && (
              <label>
                {ctx.text.fill}
                <input
                  type="color"
                  value={object.fill}
                  onChange={(e) => change({ ...object, fill: e.target.value })}
                />
              </label>
            )}
            {number(
              ctx.text.strokeWidth,
              object.strokeWidth,
              (n) => change({ ...object, strokeWidth: n }),
              0.1,
              144,
            )}
            {!['rectangle', 'ellipse'].includes(object.shape) && (
              <>
                {number(
                  ctx.text.startX,
                  object.start[0],
                  (n) => change({ ...object, start: [n, object.start[1]] }),
                  -14400,
                )}
                {number(
                  ctx.text.startY,
                  object.start[1],
                  (n) => change({ ...object, start: [object.start[0], n] }),
                  -14400,
                )}
                {number(
                  ctx.text.endX,
                  object.end[0],
                  (n) => change({ ...object, end: [n, object.end[1]] }),
                  -14400,
                )}
                {number(
                  ctx.text.endY,
                  object.end[1],
                  (n) => change({ ...object, end: [object.end[0], n] }),
                  -14400,
                )}
              </>
            )}
          </>
        )}
        <button
          type="button"
          disabled={!valid}
          onClick={() => {
            const x = object.width / 2,
              y = object.height / 2;
            change({
              ...object,
              matrix: multiplyMatrices(object.matrix, [
                0,
                1,
                -1,
                0,
                x + y,
                y - x,
              ]),
            });
          }}
        >
          {ctx.text.rotateObject}
        </button>
        {ctx.graphicDraft && (
          <>
            <button type="submit" className="primary" disabled={!valid}>
              {ctx.text.applyObject}
            </button>
            <button type="button" onClick={ctx.cancel}>
              {ctx.text.cancelObject}
            </button>
          </>
        )}
      </form>
      <ObjectOrderTools />
      {(ctx.error || !valid) && (
        <p role="alert">{ctx.error || ctx.text.graphicInvalid}</p>
      )}
    </div>
  );
}
