import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  defaultTextStyle,
  invertMatrix,
  textPlacement,
  textVisibleMatrix,
  transformPoint,
  mutationErrorCode,
  type AddedText,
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
  enabled,
  text,
  onDraft,
  children,
}: {
  controller: ViewerController;
  edit: EditorState;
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
  const object = selection
    ? edit.pages
        .find((p) => p.id === selection.pageId)
        ?.addedText?.find((v) => v.id === selection.objectId)
    : undefined;
  const abort = useRef(new AbortController());
  useEffect(() => () => abort.current.abort(), []);
  useEffect(() => {
    onDraft(draft !== null);
    return () => onDraft(false);
  }, [draft, onDraft]);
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
    select({ pageId, objectId: value.id });
    setDraft(value);
    setLayout(null);
  }
  function place(index: number, x: number, y: number) {
    const page = edit.pages[index];
    if (!page || !enabled || draft) return;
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
    if (!enabled) return;
    const page = controller.editor
      .getSnapshot()
      .pages.find((p) => p.id === pageId);
    if (!page) return;
    try {
      const existing = page.addedText?.find((v) => v.id === value.id);
      const sameLayout =
        existing &&
        existing.text === value.text &&
        existing.width === value.width &&
        existing.height === value.height &&
        JSON.stringify(existing.style) === JSON.stringify(value.style);
      const result = sameLayout
        ? { height: value.height }
        : await controller.layoutText(value, abort.current.signal);
      if (abort.current.signal.aborted) return;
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
      if (!abort.current.signal.aborted)
        setError(
          mutationErrorCode(err) === 'unsupported-feature'
            ? text.missingGlyph
            : text.invalid,
        );
    }
  }
  function apply() {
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
    controller.editor.setText(
      page.id,
      (page.addedText ?? []).filter((v) => v.id !== selection.objectId),
    );
    select(null);
  }
  function duplicate() {
    if (!enabled || draft || !selection || !object) return;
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
        edit,
        text,
        enabled,
        mode,
        setMode,
        selection,
        select,
        draft,
        layout,
        busy,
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
