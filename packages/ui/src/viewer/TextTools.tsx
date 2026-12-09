import { GraphicTools, ObjectOrderTools } from './GraphicTools';
import { useContext, useEffect, useRef } from 'react';
import type { TextStyle } from '@pdf/pdf-core';
import { EditingContext } from './text-editing-context';
export function TextModeButton() {
  const ctx = useContext(EditingContext);
  if (!ctx) return null;
  const { text, mode, setMode, draft } = ctx;
  return (
    <button
      type="button"
      aria-pressed={mode}
      disabled={!ctx.enabled || !!draft || !!ctx.graphicDraft || ctx.busy}
      onClick={() => {
        if (!mode) ctx.chooseTool('text');
        else setMode(false);
        ctx.select(null);
      }}
    >
      {mode ? text.read : text.add}
    </button>
  );
}
export function TextPlacementStatus() {
  const ctx = useContext(EditingContext);
  if (ctx?.imageError)
    return (
      <p className="placement-status" role="alert">
        {ctx.imageError}
      </p>
    );
  if (ctx?.imagePhase)
    return (
      <p className="placement-status" role="status">
        {ctx.text.imagePreparing}
      </p>
    );
  if (
    !ctx?.enabled ||
    ctx.draft ||
    ctx.graphicDraft ||
    ctx.object ||
    ctx.graphic
  )
    return null;
  if (ctx.error)
    return (
      <p className="placement-status" role="alert">
        {ctx.error}
      </p>
    );
  if (ctx.busy)
    return (
      <p className="placement-status" role="status">
        {ctx.text.preparing}
      </p>
    );
  if (ctx.mode && ctx.placing)
    return (
      <p className="placement-status" role="status">
        {ctx.tool === 'text' ? ctx.text.hint : ctx.text.graphicHint}
      </p>
    );
  return null;
}
export function ObjectPropertiesButton() {
  const ctx = useContext(EditingContext);
  if (!ctx?.mode || !ctx.enabled || (!ctx.object && !ctx.graphic)) return null;
  return (
    <button
      type="button"
      aria-expanded={ctx.showProperties || !!ctx.draft || !!ctx.graphicDraft}
      disabled={!!ctx.draft || !!ctx.graphicDraft}
      onClick={() => ctx.setShowProperties(!ctx.showProperties)}
    >
      {ctx.text.graphicOptions}
    </button>
  );
}
export function TextTools() {
  const ctx = useContext(EditingContext);
  const content = useRef<HTMLTextAreaElement>(null);
  const draftId = ctx?.draft?.id;
  useEffect(() => {
    if (draftId && !content.current?.form?.contains(document.activeElement))
      content.current?.focus();
  }, [draftId]);
  if (!ctx) return null;
  const { text, mode, draft, object, change, layout, busy, error } = ctx;
  if (
    !mode ||
    !ctx.enabled ||
    (!ctx.showProperties && !draft && !ctx.graphicDraft)
  )
    return null;
  if (ctx.graphic || ctx.graphicDraft) return <GraphicTools />;
  const value = draft ?? object;
  if (!value) return null;
  const field = (patch: Partial<TextStyle>) => {
    if (value) change({ style: { ...value.style, ...patch } });
  };
  return (
    <div
      className="text-tools"
      data-text-editing={mode}
      inert={ctx.imagePhase !== null}
    >
      <div className="text-tool-actions" role="group" aria-label={text.tools}>
        {object && !draft && (
          <>
            <button
              type="button"
              onClick={() => ctx.begin(ctx.selection!.pageId, object)}
            >
              {text.edit}
            </button>
            <button type="button" onClick={ctx.duplicate}>
              {text.duplicate}
            </button>
            <button type="button" onClick={ctx.remove}>
              {text.remove}
            </button>
          </>
        )}
      </div>
      {value && mode && (
        <form
          className="text-inspector"
          aria-label={text.options}
          onSubmit={(event) => {
            event.preventDefault();
            ctx.apply();
          }}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'Escape') {
              event.preventDefault();
              ctx.cancel();
            }
          }}
        >
          <label className="text-content-label">
            {text.content}
            <textarea
              ref={content}
              value={value.text}
              onChange={(event) => change({ text: event.target.value })}
              rows={3}
              maxLength={10000}
            />
          </label>
          <label>
            {text.font}
            <select
              value={value.style.font}
              onChange={(event) =>
                field({ font: event.target.value as TextStyle['font'] })
              }
            >
              <option value="noto-sans">{text.sans}</option>
              <option value="liberation-serif">{text.serif}</option>
            </select>
          </label>
          <label>
            {text.size}
            <input
              type="number"
              min={4}
              max={288}
              value={value.style.size}
              onChange={(event) => field({ size: event.target.valueAsNumber })}
            />
          </label>
          <label>
            {text.color}
            <input
              type="color"
              value={value.style.color}
              onChange={(event) => field({ color: event.target.value })}
            />
          </label>
          <button
            type="button"
            aria-pressed={value.style.bold}
            onClick={() => field({ bold: !value.style.bold })}
          >
            {text.bold}
          </button>
          <button
            type="button"
            aria-pressed={value.style.italic}
            onClick={() => field({ italic: !value.style.italic })}
          >
            {text.italic}
          </button>
          <label>
            {text.align}
            <select
              value={value.style.align}
              onChange={(event) =>
                field({ align: event.target.value as TextStyle['align'] })
              }
            >
              <option value="left">{text.left}</option>
              <option value="center">{text.center}</option>
              <option value="right">{text.right}</option>
            </select>
          </label>
          <label>
            {text.spacing}
            <input
              type="number"
              min={1}
              max={3}
              step={0.1}
              value={value.style.lineHeight}
              onChange={(event) =>
                field({ lineHeight: event.target.valueAsNumber })
              }
            />
          </label>
          <label>
            {text.width}
            <input
              type="number"
              min={20}
              max={14400}
              value={Math.round(value.width)}
              onChange={(event) =>
                change({ width: event.target.valueAsNumber })
              }
            />
          </label>
          <label>
            {text.height}
            <input
              type="number"
              min={1}
              max={14400}
              value={Math.round(value.height)}
              onChange={(event) =>
                change({ height: event.target.valueAsNumber })
              }
            />
          </label>
          {draft && (
            <>
              <button
                type="submit"
                className="primary"
                disabled={busy || !layout || !value.text.trim()}
              >
                {text.apply}
              </button>
              <button type="button" onClick={ctx.cancel}>
                {text.cancel}
              </button>
              <span>{text.draft}</span>
            </>
          )}
        </form>
      )}
      <ObjectOrderTools />
      {busy && !ctx.imagePhase && <span role="status">{text.preparing}</span>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
