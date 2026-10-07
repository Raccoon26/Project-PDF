import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  ViewerController,
  parsePageInput,
  pageScale,
  viewerPolicy,
} from '@pdf/viewer';
import {
  pdfErrorCode,
  type PdfDocumentSource,
  type PdfViewerEngine,
} from '@pdf/pdf-core';
import type { Messages } from '@pdf/i18n';
import { DocumentView } from './DocumentView';
export interface ViewerRuntime {
  createEngine(): Promise<PdfViewerEngine>;
  fromFile?(file: File): PdfDocumentSource;
  choose?(title: string): Promise<PdfDocumentSource | null>;
  listenDrops?(
    receive: (source: PdfDocumentSource) => void,
    fail: () => void,
  ): Promise<() => void>;
}
export function Viewer({
  runtime,
  platform,
  text,
}: {
  runtime: ViewerRuntime;
  platform: 'web' | 'desktop';
  text: Messages['viewer'];
}) {
  const [controller] = useState(
    () =>
      new ViewerController(runtime.createEngine, {
        platform,
        ...(typeof navigator !== 'undefined' && 'deviceMemory' in navigator
          ? { memoryGiB: Number(navigator.deviceMemory) }
          : {}),
      }),
  );
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );
  const fileInput = useRef<HTMLInputElement>(null);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const choosing = useRef(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const inputSequence = useRef(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const [pageInput, setPageInput] = useState<string | null>(null);
  const [invalidPage, setInvalidPage] = useState(false);
  const [thumbnails, setThumbnails] = useState(
    () => typeof window === 'undefined' || window.innerWidth >= 700,
  );
  useEffect(
    () => () => {
      inputSequence.current++;
      controller.dispose();
    },
    [controller],
  );
  useEffect(() => {
    let active = true;
    let stop: (() => void) | undefined;
    runtime
      .listenDrops?.(
        (source) => {
          if (active) {
            inputSequence.current++;
            void controller.open(source);
          } else void source.close();
        },
        () => {
          if (active) controller.reportInputError('file-read');
        },
      )
      .then((unsubscribe) => {
        if (active) stop = unsubscribe;
        else unsubscribe();
      })
      .catch(() => {
        if (active) controller.reportInputError('file-read');
      });
    return () => {
      active = false;
      stop?.();
    };
  }, [runtime, controller]);
  useEffect(() => {
    if (state.phase === 'password') {
      dialog.current?.showModal();
      password.current?.focus();
    } else if (dialog.current?.open) {
      dialog.current.close();
      chooseButton.current?.focus();
    }
    if (password.current) password.current.value = '';
  }, [state.phase, state.passwordReason]);
  async function choose() {
    if (!runtime.choose) {
      fileInput.current?.click();
      return;
    }
    if (choosing.current) return;
    choosing.current = true;
    setPickerOpen(true);
    const sequence = ++inputSequence.current;
    try {
      const source = await runtime.choose(text.choose);
      if (source) {
        if (sequence === inputSequence.current) void controller.open(source);
        else void source.close();
      }
    } catch (error) {
      if (sequence === inputSequence.current)
        controller.reportInputError(pdfErrorCode(error, 'file-read'));
    } finally {
      choosing.current = false;
      setPickerOpen(false);
    }
  }
  function openFile(file: File | undefined) {
    if (file && runtime.fromFile) {
      inputSequence.current++;
      void controller.open(runtime.fromFile(file));
    }
  }
  function close() {
    inputSequence.current++;
    void controller.close();
    setPageInput(null);
    setInvalidPage(false);
    chooseButton.current?.focus();
  }
  const metrics = state.pages[state.currentPage - 1];
  // The percent reflects the current page's actual fit scale, including the sidebar width.
  const view = useRef<HTMLDivElement>(null);
  const [viewportSize, setViewportSize] = useState({ width: 800, height: 600 });
  const scale = metrics
    ? pageScale(metrics, state.zoom, viewportSize.width, viewportSize.height)
    : 1;
  function zoom(factor: number) {
    controller.setZoom({ kind: 'manual', scale: scale * factor });
  }
  return (
    <section
      ref={view}
      className="viewer"
      onDragOver={(event) => {
        if (runtime.fromFile) event.preventDefault();
      }}
      onDrop={(event) => {
        if (runtime.fromFile) {
          event.preventDefault();
          openFile(event.dataTransfer.files[0]);
        }
      }}
      onKeyDown={(event) => {
        if ((event.target as HTMLElement).matches('input,select,textarea'))
          return;
        const command = event.ctrlKey || event.metaKey;
        if (command && event.key.toLowerCase() === 'o') {
          event.preventDefault();
          void choose();
        } else if (state.phase === 'ready') {
          if (command && ['+', '=', '-', '0'].includes(event.key)) {
            event.preventDefault();
            if (event.key === '0')
              controller.setZoom({ kind: 'manual', scale: 1 });
            else
              zoom(
                event.key === '-'
                  ? 1 / viewerPolicy.zoomStep
                  : viewerPolicy.zoomStep,
              );
          } else if (event.key === 'PageDown' || event.key === 'PageUp') {
            event.preventDefault();
            controller.navigate(
              state.currentPage + (event.key === 'PageDown' ? 1 : -1),
            );
          }
        }
      }}
    >
      <div className="viewer-toolbar" role="group" aria-label={text.workspace}>
        <button
          ref={chooseButton}
          disabled={pickerOpen}
          type="button"
          onClick={() => void choose()}
        >
          {text.choose}
        </button>
        {runtime.fromFile && (
          <input
            ref={fileInput}
            className="sr-only"
            type="file"
            accept=".pdf,application/pdf"
            aria-label={text.choose}
            onChange={(event) => {
              openFile(event.currentTarget.files?.[0]);
              event.currentTarget.value = '';
            }}
          />
        )}
        {state.phase !== 'idle' && (
          <button type="button" onClick={close}>
            {text.close}
          </button>
        )}
        {state.phase === 'ready' && (
          <>
            <button
              type="button"
              aria-pressed={thumbnails}
              onClick={() => setThumbnails(!thumbnails)}
            >
              {text.thumbnails}
            </button>
            <button
              type="button"
              disabled={state.currentPage === 1}
              onClick={() => controller.navigate(state.currentPage - 1)}
            >
              {text.previous}
            </button>
            <form
              className="page-form"
              onSubmit={(event) => {
                event.preventDefault();
                const page = parsePageInput(
                  pageInput ?? String(state.currentPage),
                  state.pages.length,
                );
                setInvalidPage(page === null);
                if (page !== null) {
                  controller.navigate(page);
                  setPageInput(null);
                }
              }}
            >
              <label>
                {text.page}
                <input
                  aria-invalid={invalidPage}
                  inputMode="numeric"
                  value={pageInput ?? String(state.currentPage)}
                  onFocus={() => setPageInput(String(state.currentPage))}
                  onChange={(event) => {
                    setPageInput(event.target.value);
                    setInvalidPage(false);
                  }}
                  onBlur={() => {
                    setPageInput(null);
                    setInvalidPage(false);
                  }}
                />
              </label>
              <span>
                {text.of} {state.pages.length}
              </span>
            </form>
            <button
              type="button"
              disabled={state.currentPage === state.pages.length}
              onClick={() => controller.navigate(state.currentPage + 1)}
            >
              {text.next}
            </button>
            <button
              type="button"
              title={text.zoomOut}
              disabled={scale <= viewerPolicy.minZoom}
              onClick={() => zoom(1 / viewerPolicy.zoomStep)}
            >
              {text.zoomOut}
            </button>
            <output aria-label={text.actual}>{Math.round(scale * 100)}%</output>
            <button
              type="button"
              title={text.zoomIn}
              disabled={scale >= viewerPolicy.maxZoom}
              onClick={() => zoom(viewerPolicy.zoomStep)}
            >
              {text.zoomIn}
            </button>
            <button
              type="button"
              onClick={() => controller.setZoom({ kind: 'manual', scale: 1 })}
            >
              {text.actual}
            </button>
            <button
              type="button"
              onClick={() => controller.setZoom({ kind: 'width' })}
            >
              {text.fitWidth}
            </button>
            <button
              type="button"
              onClick={() => controller.setZoom({ kind: 'page' })}
            >
              {text.fitPage}
            </button>
          </>
        )}
      </div>
      {invalidPage && <p role="alert">{text.invalidPage}</p>}
      {state.name && <p className="document-name">{state.name}</p>}
      {state.large && (
        <p className="viewer-notice" role="status">
          {text.large}
        </p>
      )}
      {state.phase === 'idle' && (
        <div className="file-welcome">
          <p>{text.drop}</p>
          <p>{text.privacy}</p>
          <p>{text.notice}</p>
        </div>
      )}
      {state.phase === 'loading' && (
        <div className="load-state" role="status">
          <p>{text.loading}</p>
          <progress value={state.progress} max={1} aria-label={text.loading} />
        </div>
      )}
      {state.phase === 'error' && state.error && (
        <p className="viewer-error" role="alert">
          {text.errors[state.error]}
        </p>
      )}
      {state.phase === 'ready' && (
        <DocumentView
          key={state.generation}
          controller={controller}
          state={state}
          text={text}
          thumbnails={thumbnails}
          onSize={setViewportSize}
        />
      )}
      <dialog
        ref={dialog}
        aria-labelledby="password-title"
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const input = password.current!;
            const value = input.value;
            input.value = '';
            controller.submitPassword(value);
          }}
        >
          <h2 id="password-title">{text.passwordTitle}</h2>
          <p role="status">{text.errors[state.passwordReason]}</p>
          <label>
            {text.password}
            <input ref={password} type="password" autoComplete="off" required />
          </label>
          <div className="dialog-actions">
            <button type="submit">{text.unlock}</button>
            <button type="button" onClick={close}>
              {text.cancel}
            </button>
          </div>
        </form>
      </dialog>
      <p className="shortcut-help">{text.shortcut}</p>
    </section>
  );
}
