import { useEffect, useState, useSyncExternalStore } from 'react';
import { ResourceCache, type JobContext } from '@pdf/core';
import {
  exportPixels,
  imageExtension,
  imageMime,
  inspectImage,
  MutationError,
  type ImageFormat,
  type PdfOutputBatch,
} from '@pdf/pdf-core';
import { parseSplitRanges, type ViewerController } from '@pdf/viewer';
import type { Messages } from '@pdf/i18n';
import type { ViewerRuntime } from '../viewer/Viewer';
import { devicePolicy, useConversionJob } from './job';
function encode(
  canvas: HTMLCanvasElement,
  format: ImageFormat,
  quality: number,
  context: JobContext,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (context.signal.aborted) reject(new MutationError('cancelled'));
        else if (!blob || blob.type !== imageMime(format))
          reject(new MutationError('unsupported-feature'));
        else resolve(blob);
      },
      imageMime(format),
      quality / 100,
    );
  });
}
export function PdfToImages({
  controller,
  runtime,
  text,
  platform,
  onBusy,
  disabled = false,
}: {
  controller: ViewerController;
  runtime: ViewerRuntime;
  text: Messages;
  platform: 'web' | 'desktop';
  onBusy: (busy: boolean) => void;
  disabled?: boolean;
}) {
  const t = text.conversion,
    job = useConversionJob();
  const state = useSyncExternalStore(
      controller.subscribe,
      controller.getSnapshot,
    ),
    edit = useSyncExternalStore(
      controller.editor.subscribe,
      controller.editor.getSnapshot,
    );
  const [format, setFormat] = useState<ImageFormat>('png'),
    [dpi, setDpi] = useState(144),
    [quality, setQuality] = useState(92),
    [transparent, setTransparent] = useState(false);
  const [scope, setScope] = useState<'current' | 'selected' | 'range' | 'all'>(
      'current',
    ),
    [range, setRange] = useState('1');
  const [preview, setPreview] = useState<{
      key: string;
      url: string;
      width: number;
      height: number;
    } | null>(null),
    [saved, setSaved] = useState(false);
  const [cache] = useState(
    () =>
      new ResourceCache<{
        blob: Blob;
        url: string;
        width: number;
        height: number;
      }>(devicePolicy().cacheBytes, (value) => URL.revokeObjectURL(value.url)),
  );
  const key = `${state.generation}:${JSON.stringify(edit.pages[state.currentPage - 1])}:${format}:${dpi}:${quality}:${transparent}`;
  useEffect(() => {
    onBusy(job.busy);
    return () => onBusy(false);
  }, [job.busy, onBusy]);
  useEffect(() => () => cache.clear(), [cache]);
  useEffect(() => {
    const timer = setInterval(() => {
      const budget = devicePolicy().cacheBytes;
      cache.resize(budget);
      if (preview && !cache.get(preview.key)) setPreview(null);
    }, 5000);
    return () => clearInterval(timer);
  }, [cache, preview]);
  async function render(index: number, context: JobContext): Promise<Blob> {
    if (context.signal.aborted) throw new MutationError('cancelled');
    const existing =
      index === state.currentPage - 1 ? cache.get(key) : undefined;
    if (existing) return existing.blob;
    const canvas = document.createElement('canvas');
    try {
      await controller.renderImage(
        index,
        canvas,
        dpi,
        devicePolicy().maxImagePixels,
        transparent && format !== 'jpeg',
        context,
      );
      const blob = await encode(canvas, format, quality, context);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const info = inspectImage(bytes, devicePolicy().maxImagePixels, true);
      if (
        info.format !== format ||
        info.width !== canvas.width ||
        info.height !== canvas.height
      )
        throw new MutationError('invalid-output');
      return blob;
    } finally {
      canvas.width = canvas.height = 1;
    }
  }
  function indices(): number[] {
    let result: number[];
    try {
      result =
        scope === 'all'
          ? edit.pages.map((_, i) => i)
          : scope === 'selected'
            ? edit.pages.flatMap((p, i) => (edit.selected.has(p.id) ? [i] : []))
            : scope === 'range'
              ? parseSplitRanges(range, edit.pages.length).flat()
              : [state.currentPage - 1];
    } catch {
      throw new MutationError('invalid-operation');
    }
    if (
      !result.length ||
      result.length > 2000 ||
      new Set(result).size !== result.length
    )
      throw new MutationError('invalid-operation');
    return result;
  }
  async function showPreview() {
    await job.run(async (context) => {
      let value = cache.get(key);
      if (!value) {
        const blob = await render(state.currentPage - 1, context);
        const page = state.pages[state.currentPage - 1]!;
        const size = exportPixels(
          page.width,
          page.height,
          dpi,
          devicePolicy().maxImagePixels,
        );
        const bitmap = await createImageBitmap(blob, {
          resizeWidth: Math.min(512, size.width),
          resizeHeight: Math.max(
            1,
            Math.round(size.height * Math.min(1, 512 / size.width)),
          ),
        });
        const surface = document.createElement('canvas');
        let thumbnail: Blob;
        try {
          surface.width = bitmap.width;
          surface.height = bitmap.height;
          const drawing = surface.getContext('2d');
          if (!drawing) throw new MutationError('export-failed');
          drawing.drawImage(bitmap, 0, 0);
          thumbnail = await encode(surface, 'png', 100, context);
        } finally {
          bitmap.close();
          surface.width = surface.height = 1;
        }
        value = { blob, url: URL.createObjectURL(thumbnail), ...size };
        // Cache compressed data plus decoded display pixels. Never retain an unbounded full-size preview.
        if (
          !cache.set(
            key,
            value,
            blob.size +
              thumbnail.size +
              Math.min(512, size.width) *
                Math.max(
                  1,
                  Math.round(size.height * Math.min(1, 512 / size.width)),
                ) *
                4,
          )
        )
          throw new MutationError('memory-pressure');
      }
      setPreview({
        key,
        url: value.url,
        width: value.width,
        height: value.height,
      });
    });
  }
  async function save() {
    setSaved(false);
    const ok = await job.run(async (context) => {
      if (!Number.isFinite(quality) || quality < 1 || quality > 100)
        throw new MutationError('invalid-operation');
      const pages = indices();
      for (const index of pages) {
        const page = state.pages[index]!;
        exportPixels(
          page.width,
          page.height,
          dpi,
          devicePolicy().maxImagePixels,
        );
      }
      const names = pages.map(
        (index) =>
          `page-${String(index + 1).padStart(4, '0')}.${imageExtension(format)}`,
      );
      let batch: PdfOutputBatch | undefined;
      try {
        batch = await runtime.conversion!.batchSaveTarget.begin(
          names,
          t.export,
          'images.zip',
          context,
        );
        for (let i = 0; i < pages.length; i++) {
          const blob = await render(pages[i]!, context);
          if (context.signal.aborted) throw new MutationError('cancelled');
          await batch.write(
            names[i]!,
            new Uint8Array(await blob.arrayBuffer()),
            context,
          );
          context.onProgress?.({ completed: i + 1, total: pages.length + 1 });
        }
        await batch.commit(context);
        batch = undefined;
      } finally {
        await batch?.abort();
      }
    });
    if (ok) setSaved(true);
  }
  return (
    <section className="raster-panel" aria-label={t.pdfToImages}>
      <h2>{t.pdfToImages}</h2>
      <p>{t.rasterNotice}</p>
      <fieldset disabled={job.busy || disabled} className="raster-options">
        <legend>{t.format}</legend>
        <label>
          {t.format}
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as ImageFormat)}
          >
            {(['png', 'jpeg', 'webp'] as const).map((f) => (
              <option value={f} key={f}>
                {f.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.pages}
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as typeof scope)}
          >
            {(['current', 'selected', 'range', 'all'] as const).map((p) => (
              <option value={p} key={p}>
                {t[p]}
              </option>
            ))}
          </select>
        </label>
        {scope === 'range' && (
          <label>
            {t.ranges}
            <input value={range} onChange={(e) => setRange(e.target.value)} />
          </label>
        )}
        <label>
          {t.dpi}
          <input
            type="number"
            min="36"
            max="600"
            value={dpi}
            onChange={(e) => setDpi(Number(e.target.value))}
          />
        </label>
        <label>
          {t.quality}
          <input
            type="number"
            min="1"
            max="100"
            disabled={format === 'png'}
            value={quality}
            onChange={(e) => setQuality(Number(e.target.value))}
          />
        </label>
        <label>
          <input
            type="checkbox"
            disabled={format === 'jpeg'}
            checked={transparent}
            onChange={(e) => setTransparent(e.target.checked)}
          />
          {t.transparent}
        </label>
        <button onClick={() => void showPreview()}>{t.previewButton}</button>
        <button className="primary-action" onClick={() => void save()}>
          {t.export}
        </button>
      </fieldset>
      {preview?.key === key && (
        <figure className="raster-preview">
          <img src={preview.url} alt={t.preview} />
          <figcaption>
            {t.size}: {preview.width} × {preview.height} px
          </figcaption>
        </figure>
      )}
      {job.busy && (
        <div role="status">
          <p>{t.progress}</p>
          <progress value={job.progress} max={1} aria-label={t.progress} />
          <button onClick={job.cancel}>{t.cancel}</button>
        </div>
      )}
      {job.error && <p role="alert">{t.errors[job.error]}</p>}
      {saved && (
        <p role="status">{platform === 'web' ? t.savedWeb : t.savedDesktop}</p>
      )}
    </section>
  );
}
