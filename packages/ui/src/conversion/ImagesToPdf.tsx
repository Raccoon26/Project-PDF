import { useEffect, useRef, useState } from 'react';
import {
  imageLayout,
  imagePolicy,
  MutationError,
  type ImagePdfOptions,
  type ImagePreview,
} from '@pdf/pdf-core';
import { performancePolicy } from '@pdf/core';
import type { Messages } from '@pdf/i18n';
import type { ViewerRuntime } from '../viewer/Viewer';
import type { RegisterGuard } from '../composition/runtime';
import { Modal } from '../viewer/Modal';
import { useConversionJob } from './job';
interface Item {
  id: number;
  file: File;
  preview: ImagePreview;
  url: string;
}
export function ImagesToPdf({
  runtime,
  text,
  platform,
  registerGuard,
}: {
  runtime: ViewerRuntime;
  text: Messages;
  platform: 'web' | 'desktop';
  registerGuard: RegisterGuard;
}) {
  const t = text.conversion,
    job = useConversionJob();
  const [items, setItems] = useState<readonly Item[]>([]),
    [selected, setSelected] = useState(0),
    [saved, setSaved] = useState(false);
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [options, setOptions] = useState<ImagePdfOptions>({
    paper: 'a4',
    width: 595.2756,
    height: 841.8898,
    landscape: false,
    margin: 24,
    fit: 'contain',
  });
  const input = useRef<HTMLInputElement>(null),
    sequence = useRef(0),
    owned = useRef(new Set<string>());
  const liveItems = useRef(items);
  useEffect(() => {
    liveItems.current = items;
  }, [items]);
  const jobRef = useRef(job);
  useEffect(() => {
    jobRef.current = job;
  }, [job]);
  useEffect(
    () => () => {
      for (const url of owned.current) URL.revokeObjectURL(url);
      owned.current.clear();
    },
    [],
  );
  useEffect(
    () =>
      registerGuard((action) => {
        if (job.busy || (items.length > 0 && !saved)) setPending(() => action);
        else action();
      }),
    [registerGuard, job.busy, items.length, saved],
  );
  useEffect(() => {
    let active = true;
    let stop: (() => void) | undefined;
    void runtime
      .listenClose?.((action) => {
        if (job.busy || (items.length > 0 && !saved)) setPending(() => action);
        else action();
      })
      .then((unsubscribe) => {
        if (active) stop = unsubscribe;
        else unsubscribe();
      });
    return () => {
      active = false;
      stop?.();
    };
  }, [runtime, job.busy, items.length, saved]);
  useEffect(() => {
    const before = (event: BeforeUnloadEvent) => {
      if (job.busy || (items.length && !saved)) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', before);
    return () => window.removeEventListener('beforeunload', before);
  }, [job.busy, items.length, saved]);
  async function add(files: readonly File[]) {
    if (!files.length) return;
    await jobRef.current.run(
      async (context) => {
        const current = liveItems.current;
        if (
          files.length + current.length > imagePolicy.maxFiles ||
          [...files, ...current.map((i) => i.file)].reduce(
            (n, f) => n + f.size,
            0,
          ) > imagePolicy.maxTotalBytes
        )
          throw new MutationError('memory-pressure');
        const engine = await runtime.conversion!.createEngine();
        const added: Item[] = [];
        try {
          for (const file of files) {
            const preview = await engine.inspect(file, context);
            const previewBytes = [...current, ...added].reduce(
              (sum, item) => sum + item.preview.thumbnail.size,
              preview.thumbnail.size,
            );
            if (
              previewBytes >
              Math.min(24 * 1024 * 1024, context.budget.maxMemoryBytes / 24)
            )
              throw new MutationError('memory-pressure');
            if (context.signal.aborted) throw new MutationError('cancelled');
            const url = URL.createObjectURL(preview.thumbnail);
            owned.current.add(url);
            added.push({ id: sequence.current++, file, preview, url });
            // Show the first usable preview while remaining input is inspected serially.
            setItems([...current, ...added]);
            context.onProgress?.({
              completed: added.length,
              total: files.length,
            });
          }
          setItems([...current, ...added]);
          setSaved(false);
        } catch (error) {
          setItems(current);
          for (const item of added) {
            URL.revokeObjectURL(item.url);
            owned.current.delete(item.url);
          }
          throw error;
        }
      },
      files.reduce((n, f) => n + f.size, 0),
    );
  }
  const addRef = useRef(add);
  useEffect(() => {
    addRef.current = add;
  });
  useEffect(() => {
    const abort = new AbortController();
    let stop: (() => void) | undefined;
    void runtime.conversion
      ?.listenImageDrops?.(
        (files) => {
          if (!abort.signal.aborted) void addRef.current(files);
        },
        () => jobRef.current.setError('invalid-output'),
        { signal: abort.signal, budget: performancePolicy() },
      )
      .then((unsubscribe) => {
        if (abort.signal.aborted) unsubscribe();
        else stop = unsubscribe;
      });
    return () => {
      abort.abort();
      stop?.();
    };
  }, [runtime]);
  async function choose() {
    if (!runtime.conversion?.chooseImages) {
      input.current?.click();
      return;
    }
    let files: readonly File[] = [];
    const ok = await job.run(async (context) => {
      files = await runtime.conversion!.chooseImages!(t.choose, context);
    });
    if (ok) await add(files);
  }
  function update(next: Partial<ImagePdfOptions>) {
    setOptions({ ...options, ...next });
    setSaved(false);
  }
  function move(index: number, delta: number) {
    const next = [...items];
    [next[index], next[index + delta]] = [next[index + delta]!, next[index]!];
    setItems(next);
    setSelected(index + delta);
    setSaved(false);
  }
  const item = items[selected] ?? items[0];
  let layout: ReturnType<typeof imageLayout> | undefined;
  try {
    if (item) layout = imageLayout(item.preview, options);
  } catch {
    /* Save reports localized validation; no misleading preview. */
  }
  return (
    <section
      className="conversion-workspace"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        void add(Array.from(event.dataTransfer.files));
      }}
    >
      <h2>{t.imagesToPdf}</h2>
      <p>{t.description}</p>
      <div className="conversion-grid">
        <section className="conversion-sources" aria-label={t.choose}>
          <button onClick={() => void choose()} disabled={job.busy}>
            {t.choose}
          </button>
          <input
            className="sr-only"
            ref={input}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            aria-label={t.choose}
            onChange={(event) => {
              void add(Array.from(event.currentTarget.files ?? []));
              event.currentTarget.value = '';
            }}
          />
          <p>{t.drop}</p>
          <ol className="image-list">
            {items.map((entry, index) => (
              <li key={entry.id}>
                <button
                  disabled={job.busy}
                  aria-pressed={item?.id === entry.id}
                  onClick={() => setSelected(index)}
                >
                  {index + 1}. {entry.file.name}
                </button>
                <div className="image-actions">
                  <button
                    aria-label={`${t.up} ${index + 1}`}
                    disabled={job.busy || index === 0}
                    onClick={() => move(index, -1)}
                  >
                    ↑
                  </button>
                  <button
                    aria-label={`${t.down} ${index + 1}`}
                    disabled={job.busy || index === items.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    ↓
                  </button>
                  <button
                    disabled={job.busy}
                    onClick={() => {
                      URL.revokeObjectURL(entry.url);
                      owned.current.delete(entry.url);
                      setItems(items.filter((i) => i.id !== entry.id));
                      setSelected(0);
                      setSaved(false);
                    }}
                  >
                    {t.remove}
                  </button>
                </div>
              </li>
            ))}
          </ol>
        </section>
        <section className="conversion-preview" aria-label={t.preview}>
          <h3>{t.preview}</h3>
          {item && layout ? (
            <>
              <div
                className="image-paper"
                style={{ aspectRatio: `${layout.width} / ${layout.height}` }}
              >
                <div
                  style={{
                    position: 'absolute',
                    inset: `${(layout.margin / layout.height) * 100}% ${(layout.margin / layout.width) * 100}%`,
                    overflow: 'hidden',
                  }}
                >
                  <img
                    alt={item.file.name}
                    src={item.url}
                    style={{
                      position: 'absolute',
                      width: `${(layout.drawWidth / layout.availableWidth) * 100}%`,
                      height: `${(layout.drawHeight / layout.availableHeight) * 100}%`,
                      maxWidth: 'none',
                      left: `${((layout.x - layout.margin) / layout.availableWidth) * 100}%`,
                      top: `${((layout.y - layout.margin) / layout.availableHeight) * 100}%`,
                    }}
                  />
                </div>
              </div>
              <output>
                {Math.round(layout.width * 100) / 100} ×{' '}
                {Math.round(layout.height * 100) / 100} pt
              </output>
            </>
          ) : (
            <p>{t.empty}</p>
          )}
        </section>
        <fieldset disabled={job.busy} className="conversion-options">
          <legend>{t.paper}</legend>
          <label>
            {t.paper}
            <select
              value={options.paper}
              onChange={(e) =>
                update({ paper: e.target.value as ImagePdfOptions['paper'] })
              }
            >
              {(['a4', 'letter', 'original', 'custom'] as const).map((p) => (
                <option key={p} value={p}>
                  {t[p]}
                </option>
              ))}
            </select>
          </label>
          {options.paper === 'custom' && (
            <>
              {(['width', 'height'] as const).map((key) => (
                <label key={key}>
                  {t[key]}
                  <input
                    type="number"
                    min="1"
                    max="14400"
                    value={options[key]}
                    onChange={(e) => update({ [key]: Number(e.target.value) })}
                  />
                </label>
              ))}
            </>
          )}
          <label>
            <input
              type="checkbox"
              disabled={options.paper === 'original'}
              checked={options.landscape}
              onChange={(e) => update({ landscape: e.target.checked })}
            />
            {t.landscape}
          </label>
          <label>
            {t.margin}
            <input
              type="number"
              min="0"
              value={options.margin}
              onChange={(e) => update({ margin: Number(e.target.value) })}
            />
          </label>
          <label>
            {t.fit}
            <select
              value={options.fit}
              onChange={(e) =>
                update({ fit: e.target.value as 'contain' | 'cover' })
              }
            >
              <option value="contain">{t.contain}</option>
              <option value="cover">{t.cover}</option>
            </select>
          </label>
          <button
            className="primary-action"
            disabled={!items.length || !layout}
            onClick={() => {
              setSaved(false);
              void job
                .run(async (context) => {
                  const engine = await runtime.conversion!.createEngine();
                  const bytes = await engine.createPdf(
                    items.map((i) => i.file),
                    options,
                    context,
                  );
                  await runtime.saveTarget.save(
                    bytes,
                    'images.pdf',
                    t.save,
                    context,
                  );
                })
                .then((ok) => {
                  if (ok) setSaved(true);
                });
            }}
          >
            {t.save}
          </button>
        </fieldset>
      </div>
      {job.busy && (
        <div role="status">
          <p>{t.progress}</p>
          <progress aria-label={t.progress} value={job.progress} max={1} />
          <button onClick={job.cancel}>{t.cancel}</button>
        </div>
      )}
      {job.error && <p role="alert">{t.errors[job.error]}</p>}
      {saved && (
        <p role="status">{platform === 'web' ? t.savedWeb : t.savedDesktop}</p>
      )}
      <p className="conversion-policy">{t.policy}</p>
      <p className="conversion-policy">{t.limits}</p>
      {pending && (
        <Modal
          label={text.viewer.management.dirty}
          cancel={() => setPending(null)}
        >
          <p>{text.viewer.management.unsaved}</p>
          <button onClick={() => setPending(null)}>{t.cancel}</button>
          <button
            onClick={() => {
              job.cancel();
              pending();
            }}
          >
            {text.viewer.management.discard}
          </button>
        </Modal>
      )}
    </section>
  );
}
