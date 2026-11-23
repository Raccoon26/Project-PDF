import type { JobContext } from '@pdf/core';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  defaultTextStyle,
  invertMatrix,
  textPlacement,
  textVisibleMatrix,
  transformPoint,
  mutationErrorCode,
  type AddedText,
  type AddedGraphic,
  type ImageAsset,
  type ShapeKind,
  validateGraphic,
  type TextLayout,
} from '@pdf/pdf-core';
import type { ViewerController, EditorState } from '@pdf/viewer';
import {
  EditingContext,
  type Selection,
  type Copy,
} from './text-editing-context';
export { TextModeButton, TextTools } from './TextTools';
export { TextObjects } from './TextObjects';
export function TextEditingProvider({
  controller,
  edit,
  chooseImages,
  enabled: editable,
  text,
  onDraft,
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
  const [tool, setTool] = useState<'text' | 'image' | ShapeKind>('text');
  const [asset, setAsset] = useState<ImageAsset | null>(null);
  const [graphicDraft, setGraphicDraft] = useState<AddedGraphic | null>(null);
  const graphic = selectedPage?.graphics?.find(
    (value) => value.id === selection?.objectId,
  );
  const abort = useRef(new AbortController());
  function chooseTool(value: typeof tool) {
    if (draft || graphicDraft || !enabled) return;
    if (value === 'image') setAsset(null);
    setTool(value);
    setPlacing(true);
    setMode(true);
    select(null);
  }
  const importJob = useRef<AbortController | null>(null);
  async function loadImage(file: File, job: AbortController) {
    const value = await controller.importImage(file, job.signal);
    if (!job.signal.aborted && !abort.current.signal.aborted) {
      setAsset(value);
      setTool('image');
      setPlacing(true);
      setMode(true);
      select(null);
    }
  }
  async function imageOperation(
    operation: (job: AbortController) => Promise<void>,
  ) {
    if (!enabled || draft || graphicDraft || importJob.current) return;
    const job = new AbortController();
    importJob.current = job;
    setBusy(true);
    setError('');
    try {
      await operation(job);
    } catch {
      if (!job.signal.aborted && !abort.current.signal.aborted)
        setError(text.graphicInvalid);
    } finally {
      if (importJob.current === job) {
        importJob.current = null;
        if (!abort.current.signal.aborted) setBusy(false);
      }
    }
  }
  async function importImage(
    input: File | ((context: JobContext) => Promise<File>),
  ) {
    await imageOperation(async (job) => {
      const file =
        typeof input === 'function'
          ? (
              await controller.chooseImages(
                async (_title, context) => [await input(context)],
                text.imageFile,
                job.signal,
              )
            )[0]!
          : input;
      await loadImage(file, job);
    });
  }
  async function chooseNativeImage() {
    if (!chooseImages) return;
    await imageOperation(async (job) => {
      const files = await controller.chooseImages(
        chooseImages,
        text.imageFile,
        job.signal,
      );
      if (files.length > 1) {
        setError(text.singleImage);
        return;
      }
      if (files[0]) await loadImage(files[0], job);
      else if (!job.signal.aborted) {
        setMode(false);
        setPlacing(false);
      }
    });
  }
  function commitGraphic(pageId: string, value: AddedGraphic) {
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
      setError(text.graphicInvalid);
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
    draft !== null || graphicDraft !== null || busy || committing;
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
    if (!enabled || draft) return;
    setMode(true);
    setTool('text');
    setPlacing(false);
    select({ pageId, objectId: value.id });
    setDraft(value);
    setLayout(null);
  }
  function place(index: number, x: number, y: number) {
    const page = edit.pages[index];
    if (!page || !enabled || draft) return;
    if (tool !== 'text') {
      if (graphicDraft) return;
      const frame = {
        id: crypto.randomUUID(),
        matrix: textPlacement(controller.editor.geometry(page), x, y),
        width: 160,
        height: 100,
      };
      if (tool === 'image') {
        if (!asset) return;
        const swapped = asset.orientation >= 5;
        const ratio = swapped
          ? asset.height / asset.width
          : asset.width / asset.height;
        commitGraphic(page.id, {
          ...frame,
          kind: 'image',
          asset,
          height: 160 / ratio,
          aspectLocked: true,
          opacity: 1,
        });
      } else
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
    importJob.current?.abort();
    importJob.current = null;
    if (!asset && tool === 'image') {
      setMode(false);
      setPlacing(false);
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
        rejectImageDrop: () => setError(text.singleImage),
        ...(chooseImages ? { chooseImage: chooseNativeImage } : {}),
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
        busy: busy || committing,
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
      {children}
    </EditingContext.Provider>
  );
}
