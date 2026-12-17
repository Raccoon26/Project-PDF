import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { Messages } from '@pdf/i18n';
import type {
  OcrAdjustments,
  OcrPreparedRaster,
  OcrPreprocessMode,
  OcrQuarterTurn,
  OcrRasterInput,
  PageBox,
  PagePoint,
} from '@pdf/pdf-core';

type Text = Messages['viewer']['ocr']['preparation'];
const filters = [
  'grayscale',
  'denoise',
  'sharpen',
  'flatten',
  'binary',
  'invert',
  'deskew',
  'trim',
  'upscale',
] as const;
const edges = ['left', 'top', 'right', 'bottom'] as const;
const defaultRegion = [0.1, 0.1, 0.9, 0.9] as const;

function area(a: PagePoint, b: PagePoint): PageBox {
  return [
    Math.min(a[0], b[0]),
    Math.min(a[1], b[1]),
    Math.max(a[0], b[0]),
    Math.max(a[1], b[1]),
  ];
}
const clamp = (value: number) => Math.max(0, Math.min(1, value));
function position(event: PointerEvent<SVGSVGElement>): PagePoint {
  const bounds = event.currentTarget.getBoundingClientRect();
  return [
    clamp((event.clientX - bounds.left) / bounds.width),
    clamp((event.clientY - bounds.top) / bounds.height),
  ];
}

function PreparationPreview({
  text,
  source,
  processed,
  region,
  disabled,
  onRegion,
}: {
  text: Text;
  source: OcrRasterInput;
  processed: OcrPreparedRaster | undefined;
  region: PageBox | undefined;
  disabled: boolean;
  onRegion: (value: PageBox | undefined) => void;
}) {
  const [showProcessed, setShowProcessed] = useState(false);
  const [draft, setDraft] = useState<PageBox>();
  const image = useRef<HTMLImageElement>(null);
  const anchor = useRef<PagePoint | undefined>(undefined);
  const frame = useRef<number | undefined>(undefined);
  const showOriginal = !processed || !showProcessed;
  const raster = showOriginal ? source : processed;
  const drawn = draft ?? region;
  useEffect(() => {
    const element = image.current!;
    const url = URL.createObjectURL(raster.pixels);
    element.src = url;
    return () => {
      element.removeAttribute('src');
      URL.revokeObjectURL(url);
    };
  }, [raster.pixels]);
  useEffect(
    () => () => {
      if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    },
    [],
  );
  function cancelDrag() {
    if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    frame.current = undefined;
    anchor.current = undefined;
    setDraft(undefined);
  }
  return (
    <>
      <div className="ocr-controls">
        <button
          type="button"
          data-control="ocr.preview-original"
          aria-pressed={showOriginal}
          onClick={() => setShowProcessed(false)}
        >
          {text.before}
        </button>
        <button
          type="button"
          data-control="ocr.preview-processed"
          aria-pressed={!showOriginal}
          disabled={!processed}
          onClick={() => setShowProcessed(true)}
        >
          {text.after}
        </button>
      </div>
      <div className="ocr-image-preview ocr-region-preview">
        <img
          ref={image}
          alt={showOriginal ? text.before : text.after}
          width={raster.width}
          height={raster.height}
        />
        {showOriginal && (
          <svg
            className="ocr-area-layer"
            data-control="ocr.region-drag"
            aria-hidden="true"
            viewBox="0 0 1 1"
            preserveAspectRatio="none"
            onPointerDown={(event) => {
              if (disabled || event.button !== 0 || !event.isPrimary) return;
              anchor.current = position(event);
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              const start = anchor.current;
              if (!start || disabled) return;
              if (frame.current !== undefined)
                cancelAnimationFrame(frame.current);
              const box = area(start, position(event));
              frame.current = requestAnimationFrame(() => {
                frame.current = undefined;
                setDraft(box);
              });
            }}
            onPointerUp={(event) => {
              const start = anchor.current;
              cancelDrag();
              if (start && !disabled) {
                const box = area(start, position(event));
                if (box[2] - box[0] >= 0.01 && box[3] - box[1] >= 0.01)
                  onRegion(box);
              }
            }}
            onPointerCancel={cancelDrag}
            onLostPointerCapture={cancelDrag}
          >
            {drawn && (
              <rect
                data-ocr-region-preview=""
                x={drawn[0]}
                y={drawn[1]}
                width={drawn[2] - drawn[0]}
                height={drawn[3] - drawn[1]}
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>
        )}
      </div>
      <fieldset disabled={disabled} className="ocr-controls ocr-region-fields">
        <legend>{text.region}</legend>
        {edges.map((edge, index) => (
          <label key={edge} className="ocr-setting">
            {text[edge]}
            <input
              type="number"
              min={0}
              max={100}
              step={1}
              data-control={`ocr.region-${edge}`}
              value={Math.round((region ?? defaultRegion)[index]! * 100)}
              onChange={(event) => {
                const value = event.currentTarget.valueAsNumber;
                if (!Number.isFinite(value)) return;
                const next: [number, number, number, number] = [
                  ...(region ?? defaultRegion),
                ];
                const opposite = next[(index + 2) % 4]!;
                next[index] =
                  index < 2
                    ? Math.min(clamp(value / 100), opposite - 0.01)
                    : Math.max(clamp(value / 100), opposite + 0.01);
                onRegion(next);
              }}
            />
          </label>
        ))}
      </fieldset>
    </>
  );
}

export function OcrPreparationControls({
  text,
  disabled,
  mode,
  settings,
  source,
  sourceLabel,
  processed,
  region,
  hasPage,
  hasImage,
  onMode,
  onSettings,
  onPreview,
  onArea,
  onRunArea,
  onClosePreview,
}: {
  text: Text;
  disabled: boolean;
  mode: OcrPreprocessMode;
  settings: OcrAdjustments;
  source: OcrRasterInput | undefined;
  sourceLabel: string | undefined;
  processed: OcrPreparedRaster | undefined;
  region: PageBox | undefined;
  hasPage: boolean;
  hasImage: boolean;
  onMode: (value: OcrPreprocessMode) => void;
  onSettings: (settings: OcrAdjustments) => void;
  onPreview: (kind: 'page' | 'image' | 'refresh') => void;
  onArea: (area: PageBox | undefined) => void;
  onRunArea: () => void;
  onClosePreview: () => void;
}) {
  const summary = useRef<HTMLElement>(null);
  return (
    <details
      className="ocr-preparation"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.nativeEvent.isComposing || disabled)
          return;
        event.preventDefault();
        event.stopPropagation();
        onClosePreview();
        event.currentTarget.open = false;
        summary.current?.focus();
      }}
    >
      <summary ref={summary} data-control="ocr.preparation-options">
        {text.title}
      </summary>
      <div className="ocr-controls">
        <label className="ocr-setting">
          {text.mode}
          <select
            data-control="ocr.preparation-mode"
            value={mode}
            disabled={disabled}
            onChange={(event) => {
              const value = event.currentTarget.value;
              onMode(
                value === 'custom' || value === 'original' ? value : 'auto',
              );
            }}
          >
            <option value="auto">{text.auto}</option>
            <option value="original">{text.original}</option>
            <option value="custom">{text.custom}</option>
          </select>
        </label>
      </div>
      {mode === 'custom' && (
        <fieldset
          disabled={disabled}
          className="ocr-controls ocr-filter-fields"
        >
          <legend>{text.custom}</legend>
          {(['brightness', 'contrast'] as const).map((filter) => (
            <label className="ocr-setting" key={filter}>
              {text[filter]} <output>{settings[filter]}</output>
              <input
                type="range"
                min={-40}
                max={40}
                value={settings[filter]}
                data-control={`ocr.${filter}`}
                onChange={(event) =>
                  onSettings({
                    ...settings,
                    [filter]: event.currentTarget.valueAsNumber,
                  })
                }
              />
            </label>
          ))}
          <label className="ocr-setting">
            {text.turn}
            <select
              data-control="ocr.turn"
              value={settings.turn}
              onChange={(event) =>
                onSettings({
                  ...settings,
                  turn: Number(event.currentTarget.value) as OcrQuarterTurn,
                })
              }
            >
              {[0, 90, 180, 270].map((angle) => (
                <option key={angle} value={angle}>
                  {angle}°
                </option>
              ))}
            </select>
          </label>
          {filters.map((filter) => (
            <label key={filter}>
              <input
                type="checkbox"
                checked={settings[filter]}
                data-control={`ocr.${filter}`}
                onChange={(event) =>
                  onSettings({
                    ...settings,
                    [filter]: event.currentTarget.checked,
                  })
                }
              />
              {text[filter]}
            </label>
          ))}
        </fieldset>
      )}
      <div className="ocr-controls">
        {hasPage && (
          <button
            type="button"
            data-control="ocr.preview-page"
            disabled={disabled}
            onClick={() => onPreview('page')}
          >
            {text.previewPage}
          </button>
        )}
        {hasImage && (
          <button
            type="button"
            data-control="ocr.preview-image"
            disabled={disabled}
            onClick={() => onPreview('image')}
          >
            {text.previewImage}
          </button>
        )}
      </div>
      {source && (
        <>
          <p>{sourceLabel}</p>
          <PreparationPreview
            text={text}
            source={source}
            processed={processed}
            region={region}
            disabled={disabled}
            onRegion={onArea}
          />
          <div className="ocr-controls">
            <button
              type="button"
              data-control="ocr.preview-refresh"
              disabled={disabled}
              onClick={() => onPreview('refresh')}
            >
              {text.compare}
            </button>
            <button
              type="button"
              className="primary-action"
              data-control="ocr.region-run"
              disabled={disabled || !region}
              onClick={onRunArea}
            >
              {text.recognizeRegion}
            </button>
            <button
              type="button"
              data-control="ocr.region-clear"
              disabled={disabled || !region}
              onClick={() => onArea(undefined)}
            >
              {text.clearRegion}
            </button>
            <button
              type="button"
              data-control="ocr.preview-close"
              disabled={disabled}
              onClick={onClosePreview}
            >
              {text.closePreview}
            </button>
          </div>
        </>
      )}
    </details>
  );
}
