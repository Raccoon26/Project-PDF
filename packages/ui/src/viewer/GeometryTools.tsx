import { useId, useMemo, useState } from 'react';
import {
  blankGeometry,
  cropMargins,
  fromPoints,
  geometryPolicy,
  pageSizes,
  resizePage,
  toPoints,
  visibleSize,
  type PageGeometryEdit,
  type PageMargins,
  type PhysicalUnit,
} from '@pdf/pdf-core';
import type { Messages } from '@pdf/i18n';
import type {
  PageEditor,
  PageManagementController,
  ViewerController,
} from '@pdf/viewer';
import { Modal } from './Modal';
import { CropHandles } from './CropHandles';
import { CanvasPage } from './CanvasPage';
type Operation = 'crop' | 'resize' | 'insertBlank';
const emptyMargins: PageMargins = { top: 0, bottom: 0, left: 0, right: 0 };
export function GeometryTools({
  editor,
  manager,
  controller,
  text,
  ready,
}: {
  editor: PageEditor;
  manager: PageManagementController;
  controller: ViewerController;
  text: Messages['viewer'];
  ready: boolean;
}) {
  const [operation, setOperation] = useState<Operation | null>(null);
  const t = text.management.geometry;
  return (
    <>
      {(['crop', 'resize', 'insertBlank'] as const).map((kind) => (
        <button
          type="button"
          disabled={!ready}
          key={kind}
          onClick={() => {
            if (!editor.getSnapshot().selected.size)
              editor.select(controller.getSnapshot().currentPage - 1);
            setOperation(kind);
          }}
        >
          {t[kind]}
        </button>
      ))}
      {operation && (
        <GeometryDialog
          key={operation}
          operation={operation}
          editor={editor}
          manager={manager}
          controller={controller}
          text={text}
          close={() => setOperation(null)}
        />
      )}
    </>
  );
}
function GeometryDialog({
  operation,
  editor,
  manager,
  controller,
  text,
  close,
}: {
  operation: Operation;
  editor: PageEditor;
  manager: PageManagementController;
  controller: ViewerController;
  text: Messages['viewer'];
  close: () => void;
}) {
  const t = text.management.geometry;
  const snapshot = editor.getSnapshot();
  const selectedIndices = snapshot.pages.flatMap((p, i) =>
    snapshot.selected.has(p.id) ? [i] : [],
  );
  const index = selectedIndices[0] ?? controller.getSnapshot().currentPage - 1;
  const page = snapshot.pages[index]!;
  const original = useMemo(() => editor.geometry(page), [editor, page]);
  const [sourceWidth, sourceHeight] = visibleSize(original.geometry);
  const [unit, setUnit] = useState<PhysicalUnit>('mm');
  const [margins, setMargins] = useState<PageMargins>(emptyMargins);
  const [width, setWidth] = useState(sourceWidth),
    [height, setHeight] = useState(sourceHeight);
  const [preset, setPreset] = useState('current');
  const [mode, setMode] = useState<'fit' | 'canvas'>('fit');
  const [position, setPosition] = useState<
    'before' | 'after' | 'start' | 'end'
  >('after');
  const [count, setCount] = useState(1),
    [all, setAll] = useState(false);
  const errorId = useId();
  const targets = all ? snapshot.pages : editor.selectedPages();
  const plan = useMemo((): { edit?: PageGeometryEdit; valid: boolean } => {
    try {
      if (operation === 'insertBlank') {
        blankGeometry(width, height);
        return {
          valid:
            Number.isInteger(count) &&
            count >= 1 &&
            count <= geometryPolicy.maxBlankInsert,
        };
      }
      let preview: PageGeometryEdit | undefined;
      for (const target of targets) {
        const current = editor.geometry(target);
        const edit =
          operation === 'crop'
            ? cropMargins(current, margins)
            : resizePage(current, width, height, mode);
        if (target.id === page.id) preview = edit;
      }
      return { valid: !!preview, ...(preview ? { edit: preview } : {}) };
    } catch {
      return { valid: false };
    }
  }, [
    operation,
    width,
    height,
    count,
    targets,
    editor,
    margins,
    mode,
    page.id,
  ]);
  const preview = operation === 'crop' ? original : plan.edit;
  const previewSize =
    operation === 'insertBlank' && plan.valid
      ? [width, height]
      : visibleSize((preview ?? original).geometry);
  const scale = Math.min(260 / previewSize[0]!, 300 / previewSize[1]!);
  function sizeFields() {
    return (
      <>
        <label>
          {t.size}
          <select
            value={preset}
            onChange={(event) => {
              const value = event.target.value;
              setPreset(value);
              if (value === 'custom') return;
              const size =
                value === 'current'
                  ? [sourceWidth, sourceHeight]
                  : pageSizes[value as keyof typeof pageSizes];
              setWidth(size[0]!);
              setHeight(size[1]!);
            }}
          >
            <option value="current">{t.current}</option>
            {Object.keys(pageSizes).map((name) => (
              <option key={name}>{name}</option>
            ))}
            <option value="custom">{t.custom}</option>
          </select>
        </label>
        <LengthInput
          label={t.width}
          value={width}
          unit={unit}
          errorId={errorId}
          invalid={!plan.valid}
          change={(value) => {
            setWidth(value);
            setPreset('custom');
          }}
        />
        <LengthInput
          label={t.height}
          value={height}
          unit={unit}
          errorId={errorId}
          invalid={!plan.valid}
          change={(value) => {
            setHeight(value);
            setPreset('custom');
          }}
        />
        <label>
          {t.orientation}
          <select
            value={width > height ? 'landscape' : 'portrait'}
            onChange={(event) => {
              const landscape = event.target.value === 'landscape';
              setWidth(
                landscape ? Math.max(width, height) : Math.min(width, height),
              );
              setHeight(
                landscape ? Math.min(width, height) : Math.max(width, height),
              );
            }}
          >
            <option value="portrait">{t.portrait}</option>
            <option value="landscape">{t.landscape}</option>
          </select>
        </label>
      </>
    );
  }
  return (
    <Modal label={t[operation]} cancel={close}>
      <form
        className="geometry-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!plan.valid) return;
          if (operation === 'crop')
            manager.apply({ kind: 'crop', margins, all });
          else if (operation === 'resize')
            manager.apply({ kind: 'resize', width, height, mode, all });
          else
            manager.apply({
              kind: 'insertBlank',
              width,
              height,
              count,
              before:
                position === 'start'
                  ? 0
                  : position === 'end'
                    ? snapshot.pages.length
                    : position === 'before'
                      ? index
                      : (selectedIndices.at(-1) ?? index) + 1,
            });
          close();
        }}
      >
        <h2>{t[operation]}</h2>
        <label>
          {t.unit}
          <select
            autoFocus
            value={unit}
            onChange={(event) => setUnit(event.target.value as PhysicalUnit)}
          >
            <option value="mm">{t.mm}</option>
            <option value="in">{t.inch}</option>
            <option value="pt">{t.pt}</option>
          </select>
        </label>
        <div className="geometry-settings">
          {operation === 'crop' ? (
            <fieldset>
              <legend>{t.margins}</legend>
              {(['top', 'bottom', 'left', 'right'] as const).map((side) => (
                <LengthInput
                  key={side}
                  label={t[side]}
                  value={margins[side]}
                  unit={unit}
                  invalid={!plan.valid}
                  errorId={errorId}
                  change={(value) => setMargins({ ...margins, [side]: value })}
                />
              ))}
              <button type="button" onClick={() => setMargins(emptyMargins)}>
                {t.reset}
              </button>
            </fieldset>
          ) : (
            sizeFields()
          )}
          {operation === 'resize' && (
            <label>
              {t.mode}
              <select
                value={mode}
                onChange={(event) =>
                  setMode(event.target.value as 'fit' | 'canvas')
                }
              >
                <option value="fit">{t.fit}</option>
                <option value="canvas">{t.canvas}</option>
              </select>
            </label>
          )}
          {operation === 'insertBlank' ? (
            <>
              <label>
                {t.position}
                <select
                  value={position}
                  onChange={(event) =>
                    setPosition(event.target.value as typeof position)
                  }
                >
                  {(['before', 'after', 'start', 'end'] as const).map(
                    (value) => (
                      <option value={value} key={value}>
                        {t[value]}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <label>
                {t.count}
                <input
                  type="number"
                  min={1}
                  max={geometryPolicy.maxBlankInsert}
                  required
                  value={Number.isFinite(count) ? count : ''}
                  aria-invalid={!plan.valid}
                  aria-describedby={!plan.valid ? errorId : undefined}
                  onChange={(event) => setCount(event.target.valueAsNumber)}
                />
              </label>
            </>
          ) : (
            <label>
              <input
                type="checkbox"
                checked={all}
                onChange={(event) => setAll(event.target.checked)}
              />
              {t.all}
            </label>
          )}
        </div>
        <div
          className="geometry-preview"
          role="group"
          aria-label={t.preview}
          style={{
            width: previewSize[0]! * scale,
            height: previewSize[1]! * scale,
          }}
        >
          {operation === 'insertBlank' ? (
            <div className="blank-preview" />
          ) : (
            <CanvasPage
              key={JSON.stringify(preview)}
              controller={controller}
              index={index}
              scale={scale}
              width={previewSize[0]! * scale}
              height={previewSize[1]! * scale}
              kind="page"
              priority={0}
              text={text}
              {...(preview ? { preview } : {})}
            />
          )}
          {operation === 'crop' && (
            <CropHandles
              width={sourceWidth}
              height={sourceHeight}
              margins={margins}
              change={setMargins}
              text={t}
              step={toPoints(1, unit)}
            />
          )}
        </div>
        {operation === 'crop' && (
          <>
            <p>{t.drag}</p>
            <p>{t.notice}</p>
          </>
        )}
        {!plan.valid && (
          <p id={errorId} role="alert">
            {t.invalid}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" onClick={close}>
            {t.cancel}
          </button>
          <button type="submit" disabled={!plan.valid}>
            {t.apply}
          </button>
        </div>
      </form>
    </Modal>
  );
}
function LengthInput({
  label,
  value,
  unit,
  change,
  errorId,
  invalid,
}: {
  label: string;
  value: number;
  unit: PhysicalUnit;
  change: (n: number) => void;
  errorId: string;
  invalid: boolean;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        step="any"
        required
        value={
          Number.isFinite(value)
            ? Number(fromPoints(value, unit).toPrecision(12))
            : ''
        }
        aria-invalid={invalid}
        aria-describedby={invalid ? errorId : undefined}
        onChange={(event) =>
          change(
            Number.isFinite(event.target.valueAsNumber)
              ? toPoints(event.target.valueAsNumber, unit)
              : NaN,
          )
        }
      />
    </label>
  );
}
