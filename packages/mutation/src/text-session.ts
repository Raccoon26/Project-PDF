import {
  MutationError,
  throwIfCancelled,
  textEditorPolicy,
  textVisibleMatrix,
  textClipPolygon,
  multiplyMatrices,
  pdfToVisible,
  transformBox,
  visibleSize,
  type TextBox,
  type TextLayout,
  type TextLayoutEngine,
  type MutationErrorCode,
  type PdfTextPage,
  type AddedText,
  type PageGeometryEdit,
} from '@pdf/pdf-core';
import type { JobContext } from '@pdf/core';
import { fontFile } from './text-font-meta';
interface Pending {
  box: TextBox;
  signal: AbortSignal;
  resolve(value: TextLayout): void;
  reject(error: unknown): void;
  cancel(): void;
}
/** One lazy layout Worker, bounded queue/cache; active cancellation terminates the parser. */
export class LocalTextEditor implements TextLayoutEngine {
  private worker: Worker | undefined;
  private active: Pending | undefined;
  private queue: Pending[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private cache = new Map<string, TextLayout>();
  private cacheBytes = 0;
  private faces = new Map<
    string,
    { face: FontFace; promise: Promise<FontFace> }
  >();
  private disposed = false;
  layout(box: TextBox, context: JobContext): Promise<TextLayout> {
    if (this.disposed || context.signal.aborted)
      return Promise.reject(new MutationError('cancelled'));
    const normalized: TextBox = {
      text: box.text,
      style: box.style,
      width: box.width,
      height: box.height,
    };
    const key = JSON.stringify(normalized),
      cached = this.cache.get(key);
    if (cached) {
      this.cache.delete(key);
      this.cache.set(key, cached);
      return Promise.resolve(cached);
    }
    if (this.queue.length >= 16)
      return Promise.reject(new MutationError('memory-pressure'));
    return new Promise((resolve, reject) => {
      const job: Pending = {
        box: normalized,
        signal: context.signal,
        resolve: (value) => {
          const bytes = JSON.stringify(value).length * 2 + key.length * 2;
          if (bytes <= textEditorPolicy.maxPreviewBytes) {
            while (
              this.cacheBytes + bytes > textEditorPolicy.maxPreviewBytes &&
              this.cache.size
            ) {
              const first = this.cache.keys().next().value!;
              this.cacheBytes -=
                JSON.stringify(this.cache.get(first)).length * 2 +
                first.length * 2;
              this.cache.delete(first);
            }
            const previous = this.cache.get(key);
            if (previous)
              this.cacheBytes -=
                JSON.stringify(previous).length * 2 + key.length * 2;
            this.cache.set(key, value);
            this.cacheBytes += bytes;
          }
          resolve(value);
        },
        reject,
        cancel: () => {
          if (this.active === job) {
            this.worker?.terminate();
            this.worker = undefined;
            this.finish(undefined, 'cancelled');
          } else {
            this.queue = this.queue.filter((item) => item !== job);
            job.signal.removeEventListener('abort', job.cancel);
            reject(new MutationError('cancelled'));
          }
        },
      };
      context.signal.addEventListener('abort', job.cancel, { once: true });
      this.queue.push(job);
      this.next();
    });
  }
  private next(): void {
    if (this.active || this.disposed) return;
    const job = this.queue.shift();
    if (!job) return;
    this.active = job;
    try {
      this.worker ??= new Worker(
        new URL('./text-layout-worker.ts', import.meta.url),
        { type: 'module' },
      );
      this.worker.onmessage = ({
        data,
      }: MessageEvent<{ layout?: TextLayout; error?: MutationErrorCode }>) =>
        this.finish(data.layout, data.error);
      this.worker.onerror = (event) => {
        event.preventDefault();
        this.worker?.terminate();
        this.worker = undefined;
        this.finish(undefined, 'unsupported-feature');
      };
      this.worker.onmessageerror = () => {
        this.worker?.terminate();
        this.worker = undefined;
        this.finish(undefined, 'invalid-output');
      };
      this.timer = setTimeout(() => {
        this.worker?.terminate();
        this.worker = undefined;
        this.finish(undefined, 'memory-pressure');
      }, 30_000);
      this.worker.postMessage(job.box);
    } catch {
      this.worker?.terminate();
      this.worker = undefined;
      this.finish(undefined, 'unsupported-feature');
    }
  }
  private finish(layout?: TextLayout, error?: MutationErrorCode): void {
    const job = this.active;
    if (!job) return;
    clearTimeout(this.timer);
    job.signal.removeEventListener('abort', job.cancel);
    this.active = undefined;
    if (layout && !error) job.resolve(layout);
    else job.reject(new MutationError(error ?? 'invalid-output'));
    this.next();
  }
  private face(box: TextBox): Promise<FontFace> {
    const file = fontFile(box.style);
    const known = this.faces.get(file);
    if (known) return known.promise;
    const face = new FontFace(
      `PDFNekoEditor${crypto.randomUUID().replaceAll('-', '')}`,
      `url("/pdf-assets/editor-fonts/${file}")`,
    );
    const promise = face
      .load()
      .then((value) => {
        if (this.disposed) throw new MutationError('cancelled');
        document.fonts.add(value);
        return value;
      })
      .catch((error: unknown) => {
        this.faces.delete(file);
        throw error;
      });
    this.faces.set(file, { face, promise });
    return promise;
  }
  async augment(
    base: PdfTextPage,
    objects: readonly AddedText[],
    edit: PageGeometryEdit,
    context: JobContext,
  ): Promise<PdfTextPage> {
    const entries: { object: AddedText; layout: TextLayout }[] = [];
    for (const object of objects) {
      throwIfCancelled(context.signal);
      const layout = await this.layout(object, context);
      const [width, height] = visibleSize(edit.geometry),
        matrix = textVisibleMatrix(object, edit);
      const clip = object.clip
        ? transformBox(
            multiplyMatrices(pdfToVisible(edit.geometry), edit.transform),
            object.clip,
          )
        : [0, 0, width, height];
      const lines = layout.lines.filter((line) => {
        const bounds = transformBox(matrix, [
          line.x,
          line.baseline - layout.ascent,
          line.x + Math.max(0.001, line.width),
          line.baseline + layout.descent,
        ]);
        return (
          bounds[2] > Math.max(0, clip[0]!) &&
          bounds[0] < Math.min(width, clip[2]!) &&
          bounds[3] > Math.max(0, clip[1]!) &&
          bounds[1] < Math.min(height, clip[3]!)
        );
      });
      entries.push({ object, layout: { ...layout, lines, path: '' } });
    }
    const items = entries.flatMap(({ layout }) =>
      layout.lines.map((line) => ({ text: line.text, eol: true })),
    );
    return {
      items: [...base.items, ...items],
      bytes: base.bytes + JSON.stringify(entries).length * 2,
      mount: (container, initialScale, mountContext) => {
        const original = document.createElement('div');
        original.className = 'textLayer';
        container.append(original);
        const surface = base.mount(original, initialScale, mountContext),
          spans: HTMLElement[] = [];
        const groups: { host: HTMLElement; matrix: readonly number[] }[] = [];
        for (const { object, layout } of entries) {
          const host = document.createElement('div');
          Object.assign(host.style, {
            position: 'absolute',
            inset: '0',
            transformOrigin: '0 0',
            width: `${object.width}px`,
            height: `${object.height}px`,
          });
          const clip = textClipPolygon(object);
          if (clip)
            host.style.clipPath = `polygon(${clip.map((p) => `${p[0]}px ${p[1]}px`).join(',')})`;
          container.append(host);
          groups.push({ host, matrix: textVisibleMatrix(object, edit) });
          for (const line of layout.lines) {
            const span = document.createElement('span');
            span.textContent = line.text;
            Object.assign(span.style, {
              position: 'absolute',
              left: `${line.x}px`,
              top: `${line.baseline - layout.ascent}px`,
              fontSize: `${object.style.size}px`,
              lineHeight: `${layout.ascent + layout.descent}px`,
              whiteSpace: 'pre',
              fontKerning: 'none',
              fontVariantLigatures: 'none',
              color: 'transparent',
              transformOrigin: '0 0',
            });
            host.append(span);
            spans.push(span);
          }
        }
        const update = (scale: number) => {
          surface.update(scale);
          groups.forEach(
            ({ host, matrix }) =>
              (host.style.transform = `matrix(${matrix.map((n) => n * scale).join(',')})`),
          );
        };
        update(initialScale);
        let active = true;
        const promise = Promise.all([
          surface.promise,
          ...entries.map(async ({ object }, i) => {
            const face = await this.face(object);
            throwIfCancelled(mountContext.signal);
            if (!active) return;
            groups[i]!.host.style.fontFamily = `"${face.family}"`;
            if (object.style.font === 'noto-sans' && object.style.italic)
              groups[i]!.host.style.fontStyle = 'oblique 12deg';
          }),
        ]).then(() => {});
        return {
          promise,
          get spans() {
            return [...surface.spans, ...spans];
          },
          update,
          dispose: () => {
            active = false;
            surface.dispose();
            original.remove();
            groups.forEach((g) => g.host.remove());
          },
        };
      },
    };
  }
  async paint(
    canvas: HTMLCanvasElement,
    objects: readonly AddedText[],
    edit: PageGeometryEdit,
    context: JobContext,
  ): Promise<void> {
    const drawing = canvas.getContext('2d');
    if (!drawing) throw new MutationError('export-failed');
    const [width, height] = visibleSize(edit.geometry);
    for (const object of objects) {
      const layout = await this.layout(object, context);
      throwIfCancelled(context.signal);
      drawing.save();
      drawing.scale(canvas.width / width, canvas.height / height);
      drawing.transform(...textVisibleMatrix(object, edit));
      const clip = textClipPolygon(object);
      if (clip) {
        drawing.beginPath();
        drawing.moveTo(...clip[0]!);
        for (const p of clip.slice(1)) drawing.lineTo(...p);
        drawing.closePath();
        drawing.clip();
      }
      drawing.fillStyle = object.style.color;
      drawing.fill(new Path2D(layout.path));
      drawing.restore();
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }
  dispose(): void {
    this.disposed = true;
    this.worker?.terminate();
    this.worker = undefined;
    clearTimeout(this.timer);
    for (const job of [...(this.active ? [this.active] : []), ...this.queue]) {
      job.signal.removeEventListener('abort', job.cancel);
      job.reject(new MutationError('cancelled'));
    }
    this.active = undefined;
    this.queue = [];
    this.cache.clear();
    this.cacheBytes = 0;
    for (const { face } of this.faces.values()) document.fonts.delete(face);
    this.faces.clear();
  }
}
