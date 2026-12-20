import { GraphicModeButtons } from './GraphicTools';
import { AnnotationToggle } from './annotation-context';
import {
  NavigationPageLabel,
  NavigationStatus,
  NavigationToggle,
} from './NavigationTools';
import { TextEditingProvider, TextModeButton } from './TextEditing';
import { ObjectPropertiesButton, TextPlacementStatus } from './TextTools';
import { ViewerDropZone } from './ViewerDropZone';
import { DecorationToggle } from './DecorationPanel';
import { DigitalSignatures } from './DigitalSignatures';
import { ReadingTools } from './ReadingTools';
import { PdfToImages } from '../conversion/PdfToImages';
import type {
  ImageConversionEngine,
  DocumentSecurityEngine,
  RedactionEngine,
  PdfBatchSaveTarget,
  PdfCompressionEngine,
  SignatureLibrary,
} from '@pdf/pdf-core';
import type { JobContext } from '@pdf/core';
import type { OcrRecognitionEngine } from '@pdf/pdf-core';
import { OcrPanel } from './OcrPanel';
import type { OcrPageResult } from './ocr-raster';
import type { RegisterGuard, CompositionRuntime } from '../composition/runtime';
import {
  startTransition,
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  ViewerController,
  PageManagementController,
  parsePageInput,
  pageScale,
  viewerPolicy,
} from '@pdf/viewer';
import {
  pdfErrorCode,
  type PdfDocumentSource,
  type PdfViewerEngine,
  type TextLayoutEngine,
  type PdfMutationEngine,
  type PdfSaveTarget,
  type PdfErrorCode,
} from '@pdf/pdf-core';
import type { Messages } from '@pdf/i18n';
import { DocumentView } from './DocumentView';
import { Modal, PageCommands, PageTools } from './PageTools';
import { ToolButton } from './ToolButton';

function useDisclosureFeedback(
  initialVisible: boolean,
  update: (value: boolean) => void,
) {
  const [visible, setVisible] = useState(initialVisible);
  const requested = useRef(initialVisible);
  function toggle() {
    const next = !requested.current;
    requested.current = next;
    setVisible(next);
    startTransition(() => update(next));
  }
  return { visible, toggle };
}

function ThumbnailToggle({
  label,
  initialVisible,
  onVisibilityChange,
}: {
  label: string;
  initialVisible: boolean;
  onVisibilityChange: (visible: boolean) => void;
}) {
  const { visible, toggle } = useDisclosureFeedback(
    initialVisible,
    onVisibilityChange,
  );
  return (
    <ToolButton
      icon="sidebar"
      data-control="view.thumbnails"
      label={label}
      iconOnly
      aria-pressed={visible}
      onClick={toggle}
    />
  );
}

function FormsToggle({
  label,
  disabled,
  onVisibilityChange,
}: {
  label: string;
  disabled: boolean;
  onVisibilityChange: (value: boolean) => void;
}) {
  const { visible, toggle } = useDisclosureFeedback(false, onVisibilityChange);
  return (
    <button
      type="button"
      data-control="forms.open"
      aria-expanded={visible}
      disabled={disabled}
      onClick={toggle}
    >
      {label}
    </button>
  );
}

export interface ViewerRuntime {
  createOcrEngine?: () => OcrRecognitionEngine;
  createCompressionEngine?: () => Promise<PdfCompressionEngine>;
  createDocumentSecurityEngine?: () => Promise<DocumentSecurityEngine>;
  createRedactionEngine?: () => Promise<RedactionEngine>;
  signatureLibrary?: SignatureLibrary;
  composition?: CompositionRuntime;
  conversion?: {
    createEngine(): Promise<ImageConversionEngine>;
    batchSaveTarget: PdfBatchSaveTarget;
    chooseImages?(title: string, context: JobContext): Promise<readonly File[]>;
    listenImageDrops?(
      receive: (files: readonly File[]) => void,
      fail: () => void,
      context: JobContext,
    ): Promise<() => void>;
  };
  createEngine(): Promise<PdfViewerEngine>;
  createTextEditor?(): Promise<TextLayoutEngine>;
  createMutationEngine(): Promise<PdfMutationEngine>;
  openExternalLink?(url: string): Promise<void>;
  saveTarget: PdfSaveTarget;
  listenClose?(guard: (close: () => void) => void): Promise<() => void>;
  fromFile?(file: File): PdfDocumentSource;
  choose?(title: string): Promise<PdfDocumentSource | null>;
  chooseObjectImages?(
    title: string,
    context: JobContext,
  ): Promise<readonly File[]>;
  readDroppedImage?(
    source: PdfDocumentSource,
    context: JobContext,
  ): Promise<File>;
  listenDrops?(
    receive: (source: PdfDocumentSource) => void,
    fail: () => void,
  ): Promise<() => void>;
}
export function Viewer({
  runtime,
  interactive,
  platform,
  text,
  registerGuard,
  allText,
  rasterMode = false,
}: {
  interactive: boolean;
  allText?: Messages;
  rasterMode?: boolean;
  registerGuard?: RegisterGuard;
  runtime: ViewerRuntime;
  platform: 'web' | 'desktop';
  text: Messages['viewer'];
}) {
  const [controller] = useState(
    () =>
      new ViewerController(
        runtime.createEngine,
        {
          platform,
          ...(typeof navigator !== 'undefined'
            ? { cores: navigator.hardwareConcurrency }
            : {}),
          ...(typeof navigator !== 'undefined' && 'deviceMemory' in navigator
            ? { memoryGiB: Number(navigator.deviceMemory) }
            : {}),
        },
        runtime.createTextEditor,
      ),
  );
  useEffect(() => {
    const sample = () => {
      const memory = (
        performance as Performance & {
          memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
        }
      ).memory;
      controller.updateResources(
        !!memory && memory.usedJSHeapSize > memory.jsHeapSizeLimit * 0.8,
      );
    };
    const timer = setInterval(sample, 5000);
    return () => clearInterval(timer);
  }, [controller]);
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );
  const [manager] = useState(
    () =>
      new PageManagementController(
        controller,
        runtime.createMutationEngine,
        runtime.saveTarget,
      ),
  );
  const edit = useSyncExternalStore(
    controller.editor.subscribe,
    controller.editor.getSnapshot,
    controller.editor.getSnapshot,
  );
  const management = useSyncExternalStore(
    manager.subscribe,
    manager.getSnapshot,
    manager.getSnapshot,
  );
  const [rasterBusy, setRasterBusy] = useState(false);
  const [ocrGeneration, setOcrGeneration] = useState<number | null>(null);
  const [ocrOverlay, setOcrOverlay] = useState<OcrPageResult>();
  const ocrButton = useRef<HTMLButtonElement>(null);
  const ocrOpen = ocrGeneration === state.generation && !rasterMode;
  const ocrAvailable =
    runtime.createOcrEngine &&
    !rasterMode &&
    (state.phase === 'idle' || state.phase === 'ready');
  function closeOcr() {
    setOcrGeneration(null);
    setOcrOverlay(undefined);
    ocrButton.current?.focus();
  }
  const [formGeneration, setFormGeneration] = useState<number | null>(null);
  const formsOpen = formGeneration === state.generation && !rasterMode;
  type Pending = { action: () => void; cancel: () => void };
  const [objectDraft, setObjectDraft] = useState(false);
  const [annotationDraftGeneration, setAnnotationDraftGeneration] = useState<
    number | null
  >(null);
  const annotationDraft = annotationDraftGeneration === state.generation;
  const [navigationDraftGeneration, setNavigationDraftGeneration] = useState<
    number | null
  >(null);
  const navigationDraft = navigationDraftGeneration === state.generation;
  const [decorationDraftGeneration, setDecorationDraftGeneration] = useState<
    number | null
  >(null);
  const decorationDraft = decorationDraftGeneration === state.generation;
  const draftActive =
    objectDraft || annotationDraft || navigationDraft || decorationDraft;
  const pendingRef = useRef<Pending | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const request = useCallback(
    (
      action: () => void,
      cancel: () => void = () => {},
      preservesDocument = false,
    ) => {
      if (
        rasterBusy ||
        pendingRef.current ||
        manager.getSnapshot().phase === 'exporting'
      ) {
        cancel();
        return;
      }
      if (preservesDocument && draftActive) {
        cancel();
        view.current
          ?.querySelector<HTMLElement>(
            annotationDraft
              ? '.annotation-panel textarea, .annotation-panel button[type="submit"]'
              : navigationDraft
                ? '.navigation-form input, .navigation-tools button'
                : decorationDraft
                  ? '.decoration-tools input, .decoration-tools button'
                  : '.text-inspector textarea',
          )
          ?.focus();
        return;
      }
      if (
        !preservesDocument &&
        (controller.editor.getSnapshot().dirty || draftActive)
      ) {
        const next = { action, cancel };
        pendingRef.current = next;
        setPending(next);
      } else action();
    },
    [
      controller,
      manager,
      rasterBusy,
      draftActive,
      annotationDraft,
      navigationDraft,
      decorationDraft,
    ],
  );
  function resolvePending(proceed: boolean) {
    const current = pendingRef.current;
    pendingRef.current = null;
    setPending(null);
    if (proceed) current?.action();
    else current?.cancel();
  }
  useEffect(() => manager.start(), [manager]);
  useEffect(
    () =>
      registerGuard?.((action, preservesDocument) =>
        request(action, undefined, preservesDocument),
      ),
    [registerGuard, request],
  );
  const guardWindowClose = useEffectEvent((action: () => void) =>
    request(action),
  );
  const guardUnload = useEffectEvent((event: BeforeUnloadEvent) => {
    if (controller.editor.getSnapshot().dirty || draftActive) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
  useEffect(() => {
    const unload = (event: BeforeUnloadEvent) => guardUnload(event);
    window.addEventListener('beforeunload', unload);
    let active = true;
    let stop: (() => void) | undefined;
    runtime
      .listenClose?.((action) => guardWindowClose(action))
      .then((unsubscribe) => {
        if (active) stop = unsubscribe;
        else unsubscribe();
      });
    return () => {
      active = false;
      stop?.();
      window.removeEventListener('beforeunload', unload);
      pendingRef.current?.cancel();
      pendingRef.current = null;
    };
  }, [runtime]);
  const [inputError, setInputError] = useState<PdfErrorCode | null>(null);
  const reportInputError = useCallback(
    (code: PdfErrorCode) => {
      if (controller.getSnapshot().phase === 'ready') setInputError(code);
      else controller.reportInputError(code);
    },
    [controller],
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
  const [rail, setRail] = useState(() => {
    const visible = typeof window === 'undefined' || window.innerWidth >= 700;
    return { visible, mounted: visible };
  });
  const releaseRail = useRef(0);
  function setThumbnails(visible: boolean) {
    window.clearTimeout(releaseRail.current);
    setRail((previous) => ({ visible, mounted: visible || previous.mounted }));
    if (!visible) {
      // Reopening during a burst can reuse the same bounded thumbnails.
      // A sustained close releases them and the CSS hidden rail is inert.
      releaseRail.current = window.setTimeout(() => {
        startTransition(() =>
          setRail((previous) =>
            previous.visible ? previous : { visible: false, mounted: false },
          ),
        );
      }, 180);
    }
  }
  useEffect(() => () => window.clearTimeout(releaseRail.current), []);
  useEffect(
    () => () => {
      inputSequence.current++;
      controller.dispose();
    },
    [controller],
  );
  function openDroppedSource(source: PdfDocumentSource) {
    inputSequence.current++;
    request(
      () => {
        setInputError(null);
        void controller.open(source);
      },
      () => {
        void source.close();
      },
    );
  }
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
        if (sequence === inputSequence.current)
          request(
            () => {
              setInputError(null);
              void controller.open(source);
            },
            () => {
              void source.close();
            },
          );
        else void source.close();
      }
    } catch (error) {
      if (sequence === inputSequence.current)
        reportInputError(pdfErrorCode(error, 'file-read'));
    } finally {
      choosing.current = false;
      setPickerOpen(false);
    }
  }
  function openFile(file: File | undefined) {
    if (file && runtime.fromFile) {
      inputSequence.current++;
      const source = runtime.fromFile(file);
      request(
        () => {
          setInputError(null);
          void controller.open(source);
        },
        () => {
          void source.close();
        },
      );
    }
  }
  function close() {
    setInputError(null);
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
  const ocrPanel = ocrAvailable && ocrOpen && runtime.createOcrEngine && (
    <OcrPanel
      key={`ocr:${state.generation}`}
      text={text.ocr}
      controller={controller}
      pages={edit.pages}
      currentPage={state.currentPage}
      createEngine={runtime.createOcrEngine}
      runtime={runtime}
      platform={platform}
      manager={manager}
      saveProgress={management.progress}
      canSave={
        management.phase === 'ready' &&
        !draftActive &&
        !rasterBusy &&
        manager.canExportOcr()
      }
      {...(runtime.chooseObjectImages
        ? { chooseImage: runtime.chooseObjectImages }
        : {})}
      onOverlay={setOcrOverlay}
      onClose={closeOcr}
    />
  );
  return (
    <TextEditingProvider
      key={state.generation}
      controller={controller}
      edit={edit}
      {...(runtime.chooseObjectImages
        ? { chooseImages: runtime.chooseObjectImages }
        : {})}
      enabled={
        management.phase === 'ready' &&
        !management.annotationOnly &&
        !formsOpen &&
        !rasterBusy &&
        !rasterMode &&
        !annotationDraft &&
        !navigationDraft &&
        !decorationDraft &&
        !!runtime.createTextEditor
      }
      text={text.textEditor}
      onDraft={setObjectDraft}
      annotation={{
        text: text.annotation,
        enabled:
          management.phase === 'ready' &&
          !formsOpen &&
          !rasterBusy &&
          !rasterMode &&
          !objectDraft &&
          !navigationDraft &&
          !decorationDraft,
        onDraft: (value) =>
          setAnnotationDraftGeneration(value ? state.generation : null),
      }}
      navigation={{
        text: text.navigation,
        currentPage: state.currentPage,
        usable:
          state.phase === 'ready' &&
          !formsOpen &&
          !rasterMode &&
          controller.editor.hasNavigation() &&
          (management.phase === 'ready' || management.phase === 'exporting'),
        enabled:
          management.phase === 'ready' &&
          !rasterBusy &&
          !annotationDraft &&
          !decorationDraft &&
          !objectDraft,
        openUrl:
          runtime.openExternalLink ??
          ((url) => {
            window.open(url, '_blank', 'noopener,noreferrer');
          }),
        onDraft: (value) =>
          setNavigationDraftGeneration(value ? state.generation : null),
      }}
      decorations={{
        text: text.decorations,
        signatureText: text.signatures,
        ...(runtime.signatureLibrary
          ? { library: runtime.signatureLibrary }
          : {}),
        current: state.currentPage,
        foreign: management.foreignWatermarks ?? 0,
        ready:
          management.phase === 'ready' &&
          !formsOpen &&
          !rasterMode &&
          !rasterBusy &&
          !objectDraft &&
          !annotationDraft &&
          !navigationDraft,
        onDraft: (value) =>
          setDecorationDraftGeneration(value ? state.generation : null),
      }}
      forms={{
        open: formsOpen,
        currentPage: state.currentPage,
        generation: state.generation,
        ready: management.phase === 'ready' && !rasterBusy && !rasterMode,
        canMoveWidget: !management.annotationOnly,
        text: text.forms,
        saveTarget: runtime.saveTarget,
      }}
    >
      <ViewerDropZone
        ref={view}
        className="viewer"
        data-empty={state.phase === 'idle'}
        data-document={state.phase === 'ready' && !rasterMode}
        listenDrops={runtime.listenDrops}
        readDroppedImage={runtime.readDroppedImage}
        openSource={openDroppedSource}
        openFile={runtime.fromFile ? openFile : undefined}
        fail={() => reportInputError('file-read')}
        onKeyDown={(event) => {
          if (event.defaultPrevented || event.nativeEvent.isComposing) return;
          const target = event.target as HTMLElement;
          if (target.closest('dialog')) return;
          const command = event.ctrlKey || event.metaKey;
          if (
            state.phase === 'ready' &&
            command &&
            event.key.toLowerCase() === 'f' &&
            !event.altKey
          ) {
            event.preventDefault();
            view.current
              ?.querySelector<HTMLButtonElement>('[data-open-search]')
              ?.click();
            return;
          }
          if (event.key === 'Escape') {
            const closeSearch = view.current?.querySelector<HTMLButtonElement>(
              '[data-close-search]',
            );
            if (closeSearch) {
              event.preventDefault();
              closeSearch.click();
              return;
            }
            if (formsOpen && !target.closest('input, select, textarea')) {
              event.preventDefault();
              const opener = view.current?.querySelector<HTMLButtonElement>(
                '[data-control="forms.open"]',
              );
              opener?.click();
              opener?.focus();
              return;
            }
          }
          if (
            target.closest('input, select, textarea, [contenteditable="true"]')
          )
            return;
          if (event.altKey) return;
          if (command && event.key.toLowerCase() === 'o') {
            if (management.phase === 'exporting') {
              event.preventDefault();
              return;
            }
            event.preventDefault();
            void choose();
          } else if (state.phase === 'ready') {
            if (command && event.key.toLowerCase() === 's' && !rasterMode) {
              event.preventDefault();
              if (
                !draftActive &&
                !rasterBusy &&
                management.phase === 'ready' &&
                (!management.annotationOnly ||
                  edit.dirty ||
                  manager.hasSaveableFormChanges())
              ) {
                void manager.export(false, text.management.saveTitle);
              }
              return;
            }
            if (
              (rasterBusy || draftActive) &&
              command &&
              ['z', 'y', 'a'].includes(event.key.toLowerCase())
            ) {
              event.preventDefault();
              return;
            }
            if (command && event.key.toLowerCase() === 'z') {
              event.preventDefault();
              if (event.shiftKey) manager.redo();
              else manager.undo();
              return;
            }
            if (command && event.key.toLowerCase() === 'y') {
              event.preventDefault();
              manager.redo();
              return;
            }
            if (
              command &&
              event.key.toLowerCase() === 'a' &&
              !target.closest('.pdf-viewport')
            ) {
              event.preventDefault();
              if (management.phase === 'ready') controller.editor.selectAll();
              return;
            }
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
            } else if (
              command &&
              (event.key === 'Home' || event.key === 'End')
            ) {
              event.preventDefault();
              controller.navigate(
                event.key === 'Home' ? 1 : state.pages.length,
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
        {state.phase === 'idle' && allText && (
          <header className="home-intro">
            <h2>{allText.conversion.homeTitle}</h2>
            <p>{allText.conversion.homeBody}</p>
          </header>
        )}
        <div className="viewer-controls">
          <div
            className="viewer-toolbar"
            role="group"
            aria-label={text.workspace}
          >
            <div
              className="toolbar-section"
              role="group"
              aria-label={text.controls.file}
            >
              <ToolButton
                ref={chooseButton}
                data-control="document.open"
                className={
                  state.phase === 'idle' ? 'primary-action' : undefined
                }
                icon="open"
                label={text.choose}
                disabled={
                  !interactive ||
                  pickerOpen ||
                  rasterBusy ||
                  management.phase === 'exporting'
                }
                aria-busy={pickerOpen}
                onClick={() => void choose()}
              />
              {runtime.fromFile && (
                <input
                  ref={fileInput}
                  disabled={!interactive}
                  hidden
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
                <ToolButton
                  className="close-document"
                  data-control="document.close"
                  icon="close"
                  label={text.close}
                  aria-label={text.close}
                  title={text.close}
                  disabled={management.phase === 'exporting'}
                  onClick={() => request(close)}
                />
              )}
              {state.phase === 'ready' && !rasterBusy && (
                <PageCommands
                  edit={edit}
                  manager={manager}
                  management={management}
                  disabled={draftActive}
                  text={text.management}
                />
              )}
              {ocrAvailable && (
                <ToolButton
                  icon="ocr"
                  ref={ocrButton}
                  label={text.ocr.title}
                  iconOnly={state.phase === 'ready'}
                  disabled={!interactive}
                  aria-expanded={ocrOpen}
                  data-control="ocr.open"
                  onClick={() => {
                    if (ocrOpen) closeOcr();
                    else setOcrGeneration(state.generation);
                  }}
                />
              )}
            </div>
            {state.phase === 'ready' && (
              <>
                <div
                  className="toolbar-section document-paging"
                  role="group"
                  aria-label={text.controls.paging}
                >
                  <ThumbnailToggle
                    label={text.thumbnails}
                    initialVisible={rail.visible}
                    onVisibilityChange={setThumbnails}
                  />
                  <ToolButton
                    icon="first"
                    className="wide-view-action"
                    label={text.reading.first}
                    iconOnly
                    disabled={state.currentPage === 1}
                    onClick={() => controller.navigate(1)}
                  />
                  <ToolButton
                    icon="previous"
                    label={text.previous}
                    iconOnly
                    disabled={state.currentPage === 1}
                    onClick={() => controller.navigate(state.currentPage - 1)}
                  />
                  <form
                    className="page-form"
                    onKeyDown={(event) => {
                      if (
                        event.nativeEvent.isComposing &&
                        event.key === 'Enter'
                      )
                        event.preventDefault();
                      if (
                        event.key === 'Escape' &&
                        !event.nativeEvent.isComposing
                      ) {
                        event.stopPropagation();
                        setPageInput(null);
                        setInvalidPage(false);
                      }
                    }}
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
                    <NavigationPageLabel page={state.currentPage} />
                  </form>
                  <ToolButton
                    icon="next"
                    label={text.next}
                    iconOnly
                    disabled={state.currentPage === state.pages.length}
                    onClick={() => controller.navigate(state.currentPage + 1)}
                  />
                  <ToolButton
                    icon="last"
                    className="wide-view-action"
                    label={text.reading.last}
                    iconOnly
                    disabled={state.currentPage === state.pages.length}
                    onClick={() => controller.navigate(state.pages.length)}
                  />
                </div>
                <div
                  className="toolbar-section document-zoom"
                  role="group"
                  aria-label={text.controls.zoom}
                >
                  <ToolButton
                    icon="minus"
                    label={text.zoomOut}
                    iconOnly
                    disabled={scale <= viewerPolicy.minZoom}
                    onClick={() => zoom(1 / viewerPolicy.zoomStep)}
                  />
                  <output aria-label={text.actual}>
                    {Math.round(scale * 100)}%
                  </output>
                  <ToolButton
                    icon="plus"
                    label={text.zoomIn}
                    iconOnly
                    disabled={scale >= viewerPolicy.maxZoom}
                    onClick={() => zoom(viewerPolicy.zoomStep)}
                  />
                  <button
                    type="button"
                    className="wide-view-action"
                    aria-pressed={
                      state.zoom.kind === 'manual' && state.zoom.scale === 1
                    }
                    onClick={() =>
                      controller.setZoom({ kind: 'manual', scale: 1 })
                    }
                  >
                    {text.actual}
                  </button>
                  <button
                    type="button"
                    aria-pressed={state.zoom.kind === 'width'}
                    onClick={() => controller.setZoom({ kind: 'width' })}
                  >
                    {text.fitWidth}
                  </button>
                  <button
                    type="button"
                    aria-pressed={state.zoom.kind === 'page'}
                    onClick={() => controller.setZoom({ kind: 'page' })}
                  >
                    {text.fitPage}
                  </button>
                </div>
              </>
            )}
          </div>
          {state.phase === 'ready' && (
            <ReadingTools
              key={`reading:${state.generation}`}
              controller={controller}
              text={text}
              scale={scale}
            >
              {!rasterMode && !formsOpen && (
                <>
                  <TextModeButton />
                  <GraphicModeButtons />
                  <ObjectPropertiesButton />
                  <AnnotationToggle />
                  <NavigationToggle />
                  <DecorationToggle />
                  <DecorationToggle signature />
                </>
              )}
              {!rasterMode && (
                <FormsToggle
                  label={text.forms.title}
                  disabled={
                    draftActive ||
                    rasterBusy ||
                    management.phase === 'checking' ||
                    management.phase === 'exporting'
                  }
                  onVisibilityChange={(visible) =>
                    setFormGeneration(visible ? state.generation : null)
                  }
                />
              )}
            </ReadingTools>
          )}
          {inputError && <p role="alert">{text.errors[inputError]}</p>}
          {invalidPage && <p role="alert">{text.invalidPage}</p>}
          {state.name && (
            <div className="document-status">
              <p className="document-name" title={state.name}>
                <bdi>{state.name}</bdi>
                {edit.dirty && (
                  <strong role="status"> ● {text.management.dirty}</strong>
                )}
              </p>
              {state.phase === 'ready' && !rasterMode && (
                <DigitalSignatures state={management} text={text.signatures} />
              )}
            </div>
          )}
          {state.phase === 'ready' && !rasterBusy && (
            <fieldset className="page-tools-fieldset" disabled={draftActive}>
              <PageTools
                controller={controller}
                viewerText={text}
                editor={controller.editor}
                edit={edit}
                manager={manager}
                management={management}
                text={text.management}
              />
            </fieldset>
          )}
          {state.phase === 'ready' &&
            rasterMode &&
            runtime.conversion &&
            allText && (
              <PdfToImages
                controller={controller}
                runtime={runtime}
                text={allText}
                disabled={management.phase === 'exporting'}
                platform={platform}
                onBusy={setRasterBusy}
              />
            )}
          {state.large && (
            <p className="viewer-notice" role="status">
              {text.large}
            </p>
          )}
          <TextPlacementStatus />
          <NavigationStatus />
        </div>
        {state.phase !== 'ready' && ocrPanel}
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
            <progress
              value={state.progress}
              max={1}
              aria-label={text.loading}
            />
          </div>
        )}
        {state.phase === 'error' && state.error && (
          <p className="viewer-error" role="alert">
            {text.errors[state.error]}
          </p>
        )}
        {state.phase === 'ready' && (
          <div className="document-and-ocr" data-ocr-open={ocrOpen}>
            <DocumentView
              key={state.generation}
              controller={controller}
              edit={edit}
              manager={manager}
              editable={
                management.phase === 'ready' &&
                !management.annotationOnly &&
                !rasterBusy &&
                !draftActive
              }
              selectable={
                management.phase === 'ready' &&
                (!management.annotationOnly || manager.canRotateFormPages()) &&
                !rasterBusy &&
                !draftActive
              }
              state={state}
              text={text}
              thumbnails={rail.visible}
              thumbnailMount={rail.mounted}
              ocrOverlay={ocrOpen ? ocrOverlay : undefined}
              onSize={setViewportSize}
            />
            {ocrPanel}
          </div>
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
              <input
                ref={password}
                type="password"
                autoComplete="off"
                required
              />
            </label>
            <div className="dialog-actions">
              <button type="submit">{text.unlock}</button>
              <button
                type="button"
                disabled={management.phase === 'exporting'}
                onClick={() => request(close)}
              >
                {text.cancel}
              </button>
            </div>
          </form>
        </dialog>
        {pending && (
          <Modal
            label={text.management.dirty}
            cancel={() => {
              manager.cancel();
              resolvePending(false);
            }}
          >
            <p>{text.management.unsaved}</p>
            <div className="dialog-actions">
              <button
                type="button"
                autoFocus
                disabled={management.phase === 'exporting'}
                onClick={() => resolvePending(false)}
              >
                {text.management.cancel}
              </button>
              <button
                type="button"
                disabled={management.phase === 'exporting'}
                onClick={() => resolvePending(true)}
              >
                {text.management.discard}
              </button>
              <button
                type="button"
                disabled={management.phase !== 'ready' || draftActive}
                onClick={() =>
                  void manager
                    .export(false, text.management.saveTitle)
                    .then((saved) => {
                      if (saved) resolvePending(true);
                    })
                }
              >
                {text.management.save}
              </button>
            </div>
            {management.phase === 'exporting' && (
              <div role="status">
                <p>{text.management.exporting}</p>
                <progress value={management.progress} max={1} />
                <button type="button" onClick={() => manager.cancel()}>
                  {text.management.cancelExport}
                </button>
              </div>
            )}
            {management.error && (
              <p role="alert">{text.management.errors[management.error]}</p>
            )}
          </Modal>
        )}
        <p className="shortcut-help">{text.shortcut}</p>
      </ViewerDropZone>
    </TextEditingProvider>
  );
}
