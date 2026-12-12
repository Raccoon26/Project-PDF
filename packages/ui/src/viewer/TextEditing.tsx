import type { JobContext } from '@pdf/core';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import {
  centeredImage,
  defaultTextStyle,
  invertMatrix,
  textPlacement,
  textVisibleMatrix,
  transformPoint,
  mutationErrorCode,
  type AddedText,
  type AddedGraphic,
  pdfErrorCode,
  type ShapeKind,
  validateGraphic,
  type TextLayout,
} from '@pdf/pdf-core';
import type { ViewerController, EditorState } from '@pdf/viewer';
import { AnnotationProvider } from './Annotations';
import { NavigationProvider } from './NavigationTools';
import { DecorationProvider } from './decoration-context';
import { FormsProvider } from './forms-context';
import {
  EditingContext,
  type Selection,
  type Copy,
} from './text-editing-context';
export { TextModeButton, TextTools } from './TextTools';
export { TextObjects } from './TextObjects';

function chooseLocalImage(
  title: string,
  signal: AbortSignal,
): Promise<File | undefined> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve(undefined);
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp';
    input.hidden = true;
    input.setAttribute('aria-label', title);
    const cancel = () => finish(undefined);
    function finish(file: File | undefined) {
      signal.removeEventListener('abort', cancel);
      input.remove();
      resolve(file);
    }
    signal.addEventListener('abort', cancel, { once: true });
    input.addEventListener('cancel', cancel, { once: true });
    input.addEventListener('change', () => finish(input.files?.[0]), {
      once: true,
    });
    document.body.append(input);
    input.click();
  });
}

export function TextEditingProvider({
  controller,
  edit,
  chooseImages,
  enabled: editable,
  text,
  onDraft,
  annotation,
  navigation,
  decorations,
  forms,
  children,
}: {
  controller: ViewerController;
  edit: EditorState;
  chooseImages?: (
    title: string,
    context: JobContext,
  ) => Promise<readonly File[]>;
  enabled: boolean;
  text: Copy;
  onDraft(value: boolean): void;
  annotation?: Pick<
    ComponentProps<typeof AnnotationProvider>,
    'enabled' | 'text' | 'onDraft'
  >;
  navigation?: Omit<
    ComponentProps<typeof NavigationProvider>,
    'controller' | 'edit' | 'children'
  >;
  decorations?: Omit<
    ComponentProps<typeof DecorationProvider>,
    'controller' | 'edit' | 'children' | 'chooseImages'
  >;
  forms?: Omit<
    ComponentProps<typeof FormsProvider>,
    'controller' | 'edit' | 'children'
  >;
  children: ReactNode;
}) {
  const [mode, setMode] = useState(false),
    [selection, select] = useState<Selection | null>(null);
  const [draft, setDraft] = useState<AddedText | null>(null),
    [layout, setLayout] = useState<TextLayout | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [committing, setCommitting] = useState(false);
  const commitInProgress = useRef(false);
  const enabled = editable && !committing;
  const selectedPage = selection
    ? edit.pages.find((page) => page.id === selection.pageId)
    : undefined;
  const object = selectedPage?.addedText?.find(
    (value) => value.id === selection?.objectId,
  );
  const [placing, setPlacing] = useState(false);
  const [showProperties, setShowProperties] = useState(true);
  const [tool, setTool] = useState<'text' | ShapeKind | null>('text');
  const [imagePhase, setImagePhase] = useState<'choosing' | 'preparing' | null>(
    null,
  );
  const [imageError, setImageError] = useState('');
  const [graphicDraft, setGraphicDraft] = useState<AddedGraphic | null>(null);
  const graphic = selectedPage?.graphics?.find(
    (value) => value.id === selection?.objectId,
  );
  const abort = useRef(new AbortController());
  const importJob = useRef<AbortController | null>(null);
  function chooseTool(value: 'text' | ShapeKind) {
    if (draft || graphicDraft || !enabled || importJob.current) return;
    setTool(value);
    setPlacing(true);
    setMode(true);
    select(null);
  }
  async function imageOperation(
    phase: 'choosing' | 'preparing',
    read: (signal: AbortSignal) => Promise<File | undefined>,
  ) {
    const lifetime = abort.current;
    if (
      !enabled ||
      draft ||
      graphicDraft ||
      importJob.current ||
      lifetime.signal.aborted
    )
      return;
    const snapshot = controller.getSnapshot();
    const target =
      controller.editor.getSnapshot().pages[snapshot.currentPage - 1];
    if (!target) {
      setImageError(text.imagePlacementFailed);
      return;
    }
    const job = new AbortController();
    importJob.current = job;
    setImagePhase(phase);
    setImageError('');
    setError('');
    const active = () => !job.signal.aborted && !lifetime.signal.aborted;
    let failure = text.imageReadFailed;
    try {
      const file = await read(job.signal);
      if (!file || !active()) return;
      setImagePhase('preparing');
      failure = text.imageDecodeFailed;
      const asset = await controller.importImage(file, job.signal);
      if (!active()) return;
      failure = text.imagePlacementFailed;
      // Re-resolve the stable page ID so navigation cannot redirect a pending import.
      const page = controller.editor
        .getSnapshot()
        .pages.find((item) => item.id === target.id);
      if (
        !page ||
        controller.getSnapshot().generation !== snapshot.generation
      ) {
        setImageError(text.imagePlacementFailed);
        return;
      }
      const image = centeredImage(
        controller.editor.geometry(page),
        crypto.randomUUID(),
        asset,
      );
      if (!commitGraphic(page.id, image, false)) {
        setImageError(text.imagePlacementFailed);
        return;
      }
      setTool(null);
      setMode(true);
      setShowProperties(true);
    } catch (error) {
      if (active()) {
        const code = mutationErrorCode(error);
        const readCode = pdfErrorCode(error);
        setImageError(
          code === 'memory-pressure' || readCode === 'resource-limit'
            ? text.imageTooLarge
            : failure,
        );
      }
    } finally {
      if (importJob.current === job) {
        importJob.current = null;
        if (!lifetime.signal.aborted) setImagePhase(null);
      }
    }
  }
  async function importImage(
    input: File | ((context: JobContext) => Promise<File>),
  ) {
    await imageOperation('preparing', async (signal) =>
      typeof input === 'function'
        ? (
            await controller.chooseImages(
              async (_title, context) => [await input(context)],
              text.imageFile,
              signal,
            )
          )[0]
        : input,
    );
  }
  async function chooseImage() {
    await imageOperation('choosing', async (signal) => {
      if (!chooseImages) return chooseLocalImage(text.imageFile, signal);
      const files = await controller.chooseImages(
        chooseImages,
        text.imageFile,
        signal,
      );
      if (files.length > 1) {
        setImageError(text.singleImage);
        return undefined;
      }
      return files[0];
    });
  }
  function commitGraphic(
    pageId: string,
    value: AddedGraphic,
    reportError = true,
  ) {
    if (!enabled || abort.current.signal.aborted) return false;
    const page = controller.editor
      .getSnapshot()
      .pages.find((p) => p.id === pageId);
    if (!page) return false;
    try {
      validateGraphic(value);
      const values = page.graphics ?? [];
      controller.editor.setGraphics(
        pageId,
        values.some((v) => v.id === value.id)
          ? values.map((v) => (v.id === value.id ? value : v))
          : [...values, value],
      );
      select({ pageId, objectId: value.id });
      setPlacing(false);
      setError('');
      return true;
    } catch {
      if (reportError) setError(text.graphicInvalid);
      return false;
    }
  }
  function reorder(move: 'forward' | 'backward' | 'front' | 'back') {
    if (enabled && selection && !draft && !graphicDraft)
      controller.editor.reorderObject(
        selection.pageId,
        selection.objectId,
        move,
      );
  }

  useEffect(() => {
    const lifetime = new AbortController();
    abort.current = lifetime;
    return () => {
      lifetime.abort();
      importJob.current?.abort();
    };
  }, []);
  const draftActive =
    draft !== null ||
    graphicDraft !== null ||
    busy ||
    committing ||
    imagePhase !== null;
  useLayoutEffect(() => {
    onDraft(draftActive);
    return () => onDraft(false);
  }, [draftActive, onDraft]);
  useEffect(() => {
    if (!draft) return;
    const job = new AbortController();
    const timer = setTimeout(() => {
      setBusy(true);
      setLayout(null);
      setError('');
      void controller
        .layoutText(draft, job.signal)
        .then((value) => {
          if (!job.signal.aborted) {
            setLayout(value);
            setBusy(false);
          }
        })
        .catch((err) => {
          if (!job.signal.aborted) {
            setError(
              mutationErrorCode(err) === 'unsupported-feature'
                ? text.missingGlyph
                : text.invalid,
            );
            setBusy(false);
          }
        });
    }, 150);
    return () => {
      clearTimeout(timer);
      job.abort();
    };
  }, [controller, draft, text]);
  function begin(pageId: string, value: AddedText) {
    if (!enabled || draft || importJob.current) return;
    setMode(true);
    setTool('text');
    setPlacing(false);
    select({ pageId, objectId: value.id });
    setDraft(value);
    setLayout(null);
  }
  function place(index: number, x: number, y: number) {
    const page = edit.pages[index];
    if (!page || !enabled || draft || !tool || importJob.current) return;
    if (tool !== 'text') {
      if (graphicDraft) return;
      const frame = {
        id: crypto.randomUUID(),
        matrix: textPlacement(controller.editor.geometry(page), x, y),
        width: 160,
        height: 100,
      };
      commitGraphic(page.id, {
        ...frame,
        kind: 'shape',
        shape: tool,
        stroke: '#306ed8',
        fill: null,
        strokeWidth: 2,
        opacity: 1,
        start: [0, 0],
        end: [160, 100],
      });
      return;
    }
    const value: AddedText = {
      id: crypto.randomUUID(),
      text: '',
      style: defaultTextStyle,
      width: 240,
      height: 60,
      matrix: textPlacement(controller.editor.geometry(page), x, y),
    };
    begin(page.id, value);
  }
  function change(value: Partial<AddedText>) {
    const original = draft ?? object;
    if (!enabled || !original) return;
    setDraft({ ...original, ...value });
    setLayout(null);
    setError('');
  }
  async function commit(pageId: string, value: AddedText) {
    const lifetime = abort.current;
    if (!enabled || commitInProgress.current || lifetime.signal.aborted) return;
    const page = controller.editor
      .getSnapshot()
      .pages.find((p) => p.id === pageId);
    if (!page) return;
    const existing = page.addedText?.find((v) => v.id === value.id);
    const sameLayout =
      existing &&
      existing.text === value.text &&
      existing.width === value.width &&
      existing.height === value.height &&
      JSON.stringify(existing.style) === JSON.stringify(value.style);
    if (!sameLayout) {
      // Keep history and export controls locked until text reflow is committed.
      commitInProgress.current = true;
      setCommitting(true);
    }
    try {
      const result = sameLayout
        ? { height: value.height }
        : await controller.layoutText(value, lifetime.signal);
      if (lifetime.signal.aborted) return;
      // Reject a stale page/edit transaction rather than write into another logical instance.
      if (
        controller.editor.getSnapshot().pages.find((p) => p.id === pageId) !==
        page
      )
        return;
      const next = { ...value, height: Math.max(value.height, result.height) };
      const values = page.addedText ?? [];
      controller.editor.setText(
        pageId,
        values.some((v) => v.id === value.id)
          ? values.map((v) => (v.id === value.id ? next : v))
          : [...values, next],
      );
      select({ pageId, objectId: value.id });
      setError('');
    } catch (err) {
      if (!lifetime.signal.aborted)
        setError(
          mutationErrorCode(err) === 'unsupported-feature'
            ? text.missingGlyph
            : text.invalid,
        );
    } finally {
      if (!sameLayout) {
        commitInProgress.current = false;
        if (!lifetime.signal.aborted) setCommitting(false);
      }
    }
  }
  function apply() {
    if (graphicDraft && selection) {
      try {
        validateGraphic(graphicDraft);
        if (commitGraphic(selection.pageId, graphicDraft))
          setGraphicDraft(null);
      } catch {
        setError(text.invalid);
      }
      return;
    }
    if (!draft || !layout || !selection || busy || !draft.text.trim()) return;
    const value = { ...draft, height: Math.max(draft.height, layout.height) };
    const page = edit.pages.find((p) => p.id === selection.pageId);
    if (!page) return;
    try {
      const values = page.addedText ?? [];
      controller.editor.setText(
        page.id,
        values.some((v) => v.id === value.id)
          ? values.map((v) => (v.id === value.id ? value : v))
          : [...values, value],
      );
      setDraft(null);
      setLayout(null);
      setError('');
    } catch {
      setError(text.invalid);
    }
  }
  function cancel() {
    if (committing) return;
    if (importJob.current) {
      importJob.current.abort();
      return;
    }
    setGraphicDraft(null);
    setBusy(false);
    setDraft(null);
    setLayout(null);
    setError('');
    if (!object) select(null);
  }
  function remove() {
    if (!enabled || draft || !selection) return;
    const page = edit.pages.find((p) => p.id === selection.pageId);
    if (!page) return;
    if (graphic) {
      controller.editor.setGraphics(
        page.id,
        (page.graphics ?? []).filter((v) => v.id !== selection.objectId),
      );
      select(null);
      return;
    }
    controller.editor.setText(
      page.id,
      (page.addedText ?? []).filter((v) => v.id !== selection.objectId),
    );
    select(null);
  }
  function duplicate() {
    if (!enabled || draft || graphicDraft || !selection) return;
    if (graphic) {
      const m = graphic.matrix;
      commitGraphic(selection.pageId, {
        ...graphic,
        id: crypto.randomUUID(),
        matrix: [
          m[0],
          m[1],
          m[2],
          m[3],
          m[4] + 10 * m[0] + 10 * m[2],
          m[5] + 10 * m[1] + 10 * m[3],
        ],
      });
      return;
    }
    if (!object) return;
    const page = edit.pages.find((p) => p.id === selection.pageId);
    if (!page) return;
    const inverse = invertMatrix(
      textVisibleMatrix(
        { ...object, matrix: [1, 0, 0, 1, 0, 0] },
        controller.editor.geometry(page),
      ),
    );
    const origin = transformPoint(inverse, [0, 0]),
      point = transformPoint(inverse, [10, 10]);
    const m = object.matrix;
    void commit(selection.pageId, {
      ...object,
      id: crypto.randomUUID(),
      matrix: [
        m[0],
        m[1],
        m[2],
        m[3],
        m[4] + point[0] - origin[0],
        m[5] + point[1] - origin[1],
      ],
    });
  }
  const surfaces = forms ? (
    <FormsProvider controller={controller} edit={edit} {...forms}>
      {children}
    </FormsProvider>
  ) : (
    children
  );
  const child = decorations ? (
    <DecorationProvider
      controller={controller}
      edit={edit}
      {...decorations}
      {...(chooseImages ? { chooseImages } : {})}
    >
      {surfaces}
    </DecorationProvider>
  ) : (
    surfaces
  );
  const contents = navigation ? (
    <NavigationProvider controller={controller} edit={edit} {...navigation}>
      {child}
    </NavigationProvider>
  ) : (
    child
  );
  return (
    <EditingContext.Provider
      value={{
        controller,
        tool,
        placing,
        chooseTool,
        graphic,
        graphicDraft,
        changeGraphic: setGraphicDraft,
        commitGraphic,
        importImage,
        rejectImageDrop: () => setImageError(text.singleImage),
        chooseImage,
        imagePhase,
        imageError,
        reorder,
        edit,
        text,
        enabled: editable,
        mode,
        setMode,
        showProperties,
        setShowProperties,
        selection,
        select: (value) => {
          if (value) setPlacing(false);
          select(value);
        },
        draft,
        layout,
        busy: busy || committing || imagePhase !== null,
        error,
        object,
        place,
        begin,
        change,
        apply,
        cancel,
        remove,
        duplicate,
        commit,
      }}
    >
      {annotation ? (
        <AnnotationProvider controller={controller} edit={edit} {...annotation}>
          {contents}
        </AnnotationProvider>
      ) : (
        contents
      )}
    </EditingContext.Provider>
  );
}
