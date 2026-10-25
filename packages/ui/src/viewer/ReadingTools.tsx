import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  calibrationFromRuler,
  parseCalibration,
  displayChanged,
  estimatedPixelsPerMm,
  type PrintCalibration,
  type DisplayEnvironment,
  type ViewerController,
} from '@pdf/viewer';
import type { Messages } from '@pdf/i18n';
const calibrationKey = 'pdfneko.print-calibration.v1';
function environment(): DisplayEnvironment {
  return {
    width: screen.width,
    height: screen.height,
    ratio: window.devicePixelRatio || 1,
    viewportScale: window.visualViewport?.scale ?? 1,
  };
}
export function ReadingTools({
  controller,
  text,
  scale,
  children,
}: {
  controller: ViewerController;
  text: Messages['viewer'];
  scale: number;
  children?: ReactNode;
}) {
  const t = text.reading;
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState('');
  const input = useRef<HTMLInputElement>(null),
    opener = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const search = useSyncExternalStore(
    controller.search.subscribe,
    controller.search.getSnapshot,
    controller.search.getSnapshot,
  );
  const viewer = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );
  const [zoomValue, setZoomValue] = useState<string | null>(null),
    [zoomError, setZoomError] = useState(false);
  const [calibrate, setCalibrate] = useState(false);
  const [calibration, setCalibration] = useState<PrintCalibration | null>(
    () => {
      try {
        return parseCalibration(localStorage.getItem(calibrationKey));
      } catch {
        return null;
      }
    },
  );
  const [changed, setChanged] = useState(false),
    [measured, setMeasured] = useState('100'),
    [calibrationError, setCalibrationError] = useState(false);
  const pixelsPerMm = calibration?.pixelsPerMm ?? estimatedPixelsPerMm;
  useEffect(() => {
    const check = () =>
      setChanged(
        !!calibration && displayChanged(calibration.environment, environment()),
      );
    const timer = setInterval(check, 1000);
    window.addEventListener('resize', check);
    window.visualViewport?.addEventListener('resize', check);
    check();
    return () => {
      clearInterval(timer);
      window.removeEventListener('resize', check);
      window.visualViewport?.removeEventListener('resize', check);
    };
  }, [calibration]);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      void controller.search.find(query);
    }, 180);
    return () => clearTimeout(timer);
  }, [controller, open, query]);
  function closeSearch() {
    setOpen(false);
    setQuery('');
    controller.search.clear();
    if (previousFocus.current?.isConnected) previousFocus.current.focus();
    else opener.current?.focus();
  }
  function saveCalibration(next: PrintCalibration | null) {
    setCalibration(next);
    setChanged(false);
    try {
      if (next) localStorage.setItem(calibrationKey, JSON.stringify(next));
      else localStorage.removeItem(calibrationKey);
    } catch {
      /* Session-only when storage is denied. */
    }
    controller.setZoom({
      kind: 'print',
      pixelsPerMm: next?.pixelsPerMm ?? estimatedPixelsPerMm,
    });
  }
  return (
    <div className="reading-tools">
      <div className="search-bar" role="group" aria-label={t.tools}>
        {children}
        <button
          ref={opener}
          type="button"
          data-open-search
          aria-expanded={open}
          onClick={() => {
            if (open) input.current?.focus();
            else {
              previousFocus.current =
                document.activeElement as HTMLElement | null;
              setOpen(true);
            }
          }}
        >
          {t.search}
        </button>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const percent = Number(zoomValue ?? scale * 100);
            const valid =
              Number.isFinite(percent) && percent >= 25 && percent <= 500;
            setZoomError(!valid);
            if (valid) {
              controller.setZoom({ kind: 'manual', scale: percent / 100 });
              setZoomValue(null);
            }
          }}
        >
          <label>
            {t.zoomPercent}{' '}
            <input
              className="zoom-input"
              inputMode="decimal"
              aria-invalid={zoomError}
              value={zoomValue ?? String(Math.round(scale * 1000) / 10)}
              onChange={(event) => {
                setZoomValue(event.target.value);
                setZoomError(false);
              }}
              onBlur={() => setZoomValue(null)}
            />{' '}
            %
          </label>
        </form>
        <button
          type="button"
          aria-pressed={viewer.zoom.kind === 'print'}
          onClick={() => controller.setZoom({ kind: 'print', pixelsPerMm })}
        >
          {t.printSize}
        </button>
        <button
          type="button"
          aria-expanded={calibrate}
          onClick={() => setCalibrate(!calibrate)}
        >
          {t.calibrate}
        </button>
        {zoomError && <span role="alert">{t.zoomError}</span>}
      </div>
      {open && (
        <div
          className="search-bar"
          role="search"
          aria-label={t.search}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              closeSearch();
            }
            if (event.key === 'Enter') {
              event.preventDefault();
              event.stopPropagation();
              if (search.phase === 'idle' || search.query !== query)
                void controller.search.find(query);
              else controller.search.move(event.shiftKey ? -1 : 1);
            }
          }}
        >
          <label>
            {t.query}{' '}
            <input
              ref={input}
              type="search"
              maxLength={512}
              value={query}
              onChange={(event) => {
                controller.search.clear();
                setQuery(event.target.value);
              }}
            />
          </label>
          <button
            type="button"
            disabled={!search.results.length}
            onClick={() => controller.search.move(-1)}
          >
            {t.previousMatch}
          </button>
          <button
            type="button"
            disabled={!search.results.length}
            onClick={() => controller.search.move(1)}
          >
            {t.nextMatch}
          </button>
          <output
            role="status"
            aria-live="polite"
            aria-atomic="true"
            aria-label={t.results}
          >
            {search.phase === 'idle'
              ? t.enterQuery
              : `${search.current + 1} / ${search.results.length} · ${search.phase === 'searching' ? `${t.searching} ${search.scanned}/${search.total}` : search.phase === 'error' ? t.searchError : search.phase === 'cancelled' ? t.stopped : search.results.length ? t.complete : t.noMatches}`}
            {search.current >= 0 &&
              ` · ${text.page} ${search.results[search.current]!.page + 1}`}
          </output>
          {search.phase === 'searching' && (
            <button type="button" onClick={() => controller.search.cancel()}>
              {text.cancel}
            </button>
          )}
          <button type="button" data-close-search onClick={closeSearch}>
            {t.closeSearch}
          </button>
        </div>
      )}
      {viewer.zoom.kind === 'print' && (
        <p className="viewer-notice" role="status">
          {!calibration ? t.estimated : changed ? t.recalibrate : t.calibrated}{' '}
          {t.physicalLimit}
        </p>
      )}
      {calibrate && (
        <div
          className="calibration-panel"
          role="group"
          aria-label={t.calibrate}
        >
          <p>{t.rulerHelp}</p>
          <div
            className="print-ruler"
            style={{ width: 100 * pixelsPerMm }}
            aria-label={t.ruler}
          />
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const next = calibrationFromRuler(
                Number(measured),
                100 * pixelsPerMm,
                environment(),
              );
              setCalibrationError(!next);
              if (next) saveCalibration(next);
            }}
          >
            <label>
              {t.measured}{' '}
              <input
                type="number"
                min="10"
                max="500"
                step="0.1"
                value={measured}
                onChange={(event) => setMeasured(event.target.value)}
              />{' '}
              mm
            </label>
            <button type="submit">{t.saveCalibration}</button>
            <button type="button" onClick={() => saveCalibration(null)}>
              {t.resetCalibration}
            </button>
          </form>
          {calibrationError && <p role="alert">{t.calibrationError}</p>}
          <p>{t.physicalLimit}</p>
        </div>
      )}
    </div>
  );
}
