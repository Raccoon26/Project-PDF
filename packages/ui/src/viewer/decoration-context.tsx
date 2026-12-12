import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { JobContext } from '@pdf/core';
import type { Messages } from '@pdf/i18n';
import type { EditorState, ViewerController } from '@pdf/viewer';
import {
  defaultTextStyle,
  displayPageLabels,
  scopePages,
  validateDecorations,
  type Decoration,
  type DecorationBase,
  type DecorationFields,
  type DecorationScope,
  type SignatureLibrary,
} from '@pdf/pdf-core';
import { AnnotationContext } from './annotation-context';
import { EditingContext } from './text-editing-context';
import { NavigationContext } from './NavigationTools';

export type Copy = Messages['viewer']['decorations'];
export type SignatureCopy = Messages['viewer']['signatures'];
type Tool =
  Exclude<Decoration['kind'], 'ink'> | NonNullable<DecorationBase['signature']>;
export type Draft =
  | Decoration
  | (Omit<Extract<Decoration, { kind: 'image' }>, 'asset'> & {
      readonly asset?: undefined;
    })
  | (Omit<Extract<Decoration, { kind: 'ink' }>, 'ink'> & {
      readonly ink?: undefined;
    });
export const initialScope: DecorationScope = {
  range: 'all',
  expression: '',
  parity: 'all',
  excludeFirst: false,
  excludeLast: false,
};
export const completeDecoration = (draft: Draft | null): draft is Decoration =>
  !!draft &&
  (draft.kind !== 'image' || !!draft.asset) &&
  (draft.kind !== 'ink' || !!draft.ink);

interface DecorationContextValue {
  readonly text: Copy;
  readonly signatureText: SignatureCopy;
  readonly library?: SignatureLibrary;
  readonly controller: ViewerController;
  readonly edit: EditorState;
  readonly open: boolean;
  readonly signatures: boolean;
  readonly placing: boolean;
  readonly ready: boolean;
  readonly current: number;
  readonly labels: readonly string[];
  readonly draft: Draft | null;
  readonly addKind: Tool;
  readonly scope: DecorationScope | null;
  readonly targets: readonly string[];
  readonly preview: boolean;
  readonly busy: boolean;
  readonly error: string;
  readonly foreign: number;
  readonly chooseImages?: ImagePicker;
  readonly pageItems: ReadonlyMap<
    string,
    readonly { group: Decoration; fields: DecorationFields }[]
  >;
  toggle(signatures?: boolean): void;
  setKind(kind: Tool): void;
  add(): void;
  editGroup(group: Decoration, duplicate?: boolean): void;
  setDraft(next: Draft): void;
  setScope(next: DecorationScope): void;
  setPreview(show: boolean): void;
  cancel(): void;
  apply(): void;
  remove(id?: string): void;
  importImage(
    file: File | ((context: JobContext) => Promise<File>),
  ): Promise<void>;
  chooseImage(): Promise<void>;
  rejectImage(): void;
  choosePlacement(): void;
  place(pageId: string, x: number, y: number): void;
  reuse(group: Decoration): void;
}
type ImagePicker = (
  title: string,
  context: JobContext,
) => Promise<readonly File[]>;
const DecorationContext = createContext<DecorationContextValue | null>(null);
export const useDecorations = () => useContext(DecorationContext);

function newGroup(kind: Tool, page: string, signatures: boolean): Draft {
  const watermark = !signatures && (kind === 'image' || kind === 'text');
  const base: DecorationBase = {
    id: crypto.randomUUID(),
    pageIds: [page],
    opacity: watermark ? 0.4 : 1,
    angle: watermark && kind === 'text' ? -30 : 0,
    layer: 'foreground',
    position: {
      horizontal: 'center',
      vertical: watermark || signatures ? 'middle' : 'bottom',
      x: 0,
      y: 0,
      margin: 18,
      units: 'points',
    },
  };
  const style = {
    ...defaultTextStyle,
    align: 'center' as const,
    size: watermark ? 36 : 12,
  };
  if (signatures) {
    if (kind === 'handwriting')
      return { ...base, kind: 'ink', signature: kind, width: 30 };
    if (kind === 'typed')
      return {
        ...base,
        kind: 'text',
        signature: kind,
        width: 35,
        style: { ...style, size: 24 },
        text: '',
      };
    return {
      ...base,
      kind: 'image',
      signature: kind === 'stamp' ? 'stamp' : 'image',
      width: 30,
    };
  }
  switch (kind) {
    case 'image':
      return { ...base, kind, width: 35 };
    case 'text':
      return { ...base, kind, width: 70, text: '', style };
    case 'number':
      return {
        ...base,
        kind,
        template: '{page}',
        counter: 'physical',
        start: 1,
        numberStyle: 'D',
        style,
      };
    case 'running':
      return {
        ...base,
        kind,
        fields: ['', '', '', '', '', ''],
        date: '',
        title: '',
        author: '',
        line: false,
        style,
      };
    default:
      return { ...base, kind: 'text', width: 70, text: '', style };
  }
}

export function DecorationProvider({
  controller,
  edit,
  ready,
  text,
  signatureText,
  library,
  current,
  foreign,
  onDraft,
  chooseImages,
  children,
}: {
  controller: ViewerController;
  edit: EditorState;
  ready: boolean;
  text: Copy;
  signatureText: SignatureCopy;
  library?: SignatureLibrary;
  current: number;
  foreign: number;
  onDraft(value: boolean): void;
  chooseImages?: ImagePicker;
  children: ReactNode;
}) {
  const [showPanel, setOpen] = useState(false);
  const [signatures, setSignatures] = useState(false);
  const [placing, setPlacing] = useState(false);
  const annotations = useContext(AnnotationContext);
  const objects = useContext(EditingContext);
  const navigation = useContext(NavigationContext);
  const open =
    showPanel && !(annotations?.mode || objects?.mode || navigation?.section);
  const [draft, changeDraft] = useState<Draft | null>(null);
  const [decorationKind, setDecorationKind] = useState<Tool>('text');
  const [signatureKind, setSignatureKind] = useState<Tool>('handwriting');
  const addKind = signatures ? signatureKind : decorationKind;
  const [scope, setScope] = useState<DecorationScope | null>(null);
  const [preview, setPreview] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const job = useRef(new AbortController());
  const inFlight = useRef(false);
  useEffect(() => {
    if (job.current.signal.aborted) job.current = new AbortController();
    const owned = job.current;
    return () => owned.abort();
  }, []);
  const currentId = edit.pages[current - 1]?.id ?? '';
  const rules = controller.editor.labelRules();
  const labels = useMemo(() => {
    try {
      return displayPageLabels(edit.pages, rules);
    } catch {
      return [];
    }
  }, [edit.pages, rules]);
  const targets = useMemo(() => {
    if (!draft) return [];
    if (!scope) return draft.pageIds;
    try {
      return scopePages(edit.pages, scope, currentId, edit.selected);
    } catch {
      return [];
    }
  }, [edit.pages, edit.selected, draft, scope, currentId]);
  const items = useMemo(() => {
    const byPage = new Map<
      string,
      { group: Decoration; fields: DecorationFields }[]
    >();
    if (!preview) return byPage;
    const indices = new Map(edit.pages.map((page, index) => [page.id, index]));
    const currentDraft =
      completeDecoration(draft) && targets.length
        ? { ...draft, pageIds: targets }
        : null;
    let groups = draft
      ? edit.decorations.flatMap((group) =>
          group.id === draft.id
            ? currentDraft
              ? [currentDraft]
              : []
            : [group],
        )
      : edit.decorations;
    if (
      currentDraft &&
      !edit.decorations.some((group) => group.id === currentDraft.id)
    )
      groups = [...groups, currentDraft];
    for (const group of groups) {
      const ordered = group.pageIds
        .filter((id) => indices.has(id))
        .sort((a, b) => indices.get(a)! - indices.get(b)!);
      ordered.forEach((id, ordinal) => {
        const index = indices.get(id)!;
        const items = byPage.get(id) ?? [];
        items.push({
          group,
          fields: {
            physical: index + 1,
            selected: ordinal + 1,
            total: edit.pages.length,
            count: ordered.length,
            label: labels[index] ?? String(index + 1),
          },
        });
        byPage.set(id, items);
      });
    }
    return byPage;
  }, [edit.pages, edit.decorations, labels, draft, targets, preview]);

  function cancel() {
    job.current.abort();
    job.current = new AbortController();
    inFlight.current = false;
    changeDraft(null);
    setPlacing(false);
    setBusy(false);
    setError('');
    onDraft(false);
  }
  function start(value: Draft, range: DecorationScope | null) {
    setError('');
    changeDraft(value);
    setScope(range);
    setPreview(true);
    onDraft(true);
  }
  function apply() {
    if (!ready || busy) return;
    if (!completeDecoration(draft)) {
      setError(
        draft?.kind === 'ink' ? signatureText.emptyInk : text.needsImage,
      );
      return;
    }
    try {
      const value = { ...draft, pageIds: targets };
      const exists = edit.decorations.some((group) => group.id === value.id);
      const groups = exists
        ? edit.decorations.map((g) => (g.id === value.id ? value : g))
        : [...edit.decorations, value];
      validateDecorations(groups);
      controller.editor.changeDecorations(groups);
      cancel();
    } catch {
      setError(text.invalid);
    }
  }
  function remove(id?: string) {
    if (!ready || draft) return;
    try {
      controller.editor.changeDecorations(
        edit.decorations.filter((group) =>
          id ? group.id !== id : !!group.signature !== signatures,
        ),
      );
    } catch {
      setError(text.invalid);
    }
  }
  async function readImage(
    read: (signal: AbortSignal) => Promise<File | undefined>,
  ) {
    if (draft?.kind !== 'image' || !ready || inFlight.current) return;
    inFlight.current = true;
    const owned = job.current;
    setBusy(true);
    setError('');
    try {
      const file = await read(owned.signal);
      if (!file || owned.signal.aborted) return;
      const asset = await controller.importImage(file, owned.signal);
      if (!owned.signal.aborted)
        changeDraft((value) =>
          value?.kind === 'image' ? { ...value, asset } : value,
        );
    } catch {
      if (!owned.signal.aborted) setError(text.imageError);
    } finally {
      if (!owned.signal.aborted) {
        inFlight.current = false;
        setBusy(false);
      }
    }
  }
  const value: DecorationContextValue = {
    text,
    signatureText,
    ...(library ? { library } : {}),
    controller,
    edit,
    open,
    signatures,
    placing,
    ready,
    current,
    labels,
    draft,
    addKind,
    scope,
    targets,
    preview,
    busy,
    error,
    foreign,
    pageItems: items,
    ...(chooseImages ? { chooseImages } : {}),
    toggle(requested = false) {
      if (open && requested === signatures) {
        cancel();
        setOpen(false);
      } else {
        if (!ready || draft) return;
        if (objects?.mode) objects.setMode(false);
        if (annotations?.mode) annotations.close();
        if (navigation?.section) navigation.open(null);
        setOpen(true);
        setSignatures(requested);
        setPreview(true);
      }
    },
    setKind: signatures ? setSignatureKind : setDecorationKind,
    add() {
      if (currentId)
        start(
          newGroup(addKind, currentId, signatures),
          signatures ? null : initialScope,
        );
    },
    editGroup(group, duplicate) {
      start(duplicate ? { ...group, id: crypto.randomUUID() } : group, null);
    },
    setDraft(next) {
      changeDraft(next);
      setError('');
    },
    setScope(next) {
      setScope(next);
      setError('');
    },
    setPreview,
    cancel,
    apply,
    remove,
    choosePlacement() {
      setPlacing(!placing);
    },
    place(pageId, x, y) {
      if (!draft?.signature || !placing) return;
      setPlacing(false);
      setScope(null);
      changeDraft({
        ...draft,
        pageIds: [pageId],
        position: {
          ...draft.position,
          horizontal: 'center',
          vertical: 'middle',
          units: 'points',
          x,
          y,
        },
      });
    },
    reuse(group) {
      if (currentId && group.signature && !draft)
        start(
          { ...group, id: crypto.randomUUID(), pageIds: [currentId] },
          null,
        );
    },
    async importImage(file) {
      await readImage(async (signal) =>
        typeof file === 'function'
          ? (
              await controller.chooseImages(
                async (_title, context) => [await file(context)],
                signatures ? signatureText.chooseImage : text.pick,
                signal,
              )
            )[0]
          : file,
      );
    },
    async chooseImage() {
      if (chooseImages)
        await readImage(async (signal) => {
          const files = await controller.chooseImages(
            chooseImages,
            signatures ? signatureText.chooseImage : text.pick,
            signal,
          );
          if (files.length > 1) throw new Error('single-image');
          return files[0];
        });
    },
    rejectImage() {
      setError(text.imageError);
    },
  };
  return (
    <DecorationContext.Provider value={value}>
      {children}
    </DecorationContext.Provider>
  );
}
