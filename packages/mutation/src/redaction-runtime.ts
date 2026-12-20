import {
  NULL_PTR,
  createPdfRuntime,
  type PdfRuntimeModule,
  type Ptr,
} from '@embedpdf/engine-runtime';
import {
  RedactionError,
  redactionPolicy,
  type PageBox,
  type RedactionMark,
} from '@pdf/pdf-core';

export interface RedactionGlyph {
  readonly text: string;
  readonly box?: PageBox;
  /** Top-level invisible text-object order, requested only for redaction proof. */
  readonly invisibleOrder?: number;
}

/** Bounded ABI wrapper for the pinned browser PDFium distribution. */
export class PdfiumRedaction {
  readonly fn: PdfRuntimeModule['fn'];
  readonly mem: PdfRuntimeModule['mem'];
  constructor(private readonly runtime: PdfRuntimeModule) {
    this.fn = runtime.fn;
    this.mem = runtime.mem;
    this.fn.FPDF_InitLibrary();
  }

  static async open(asset?: Uint8Array) {
    try {
      // The browser entry resolves its default Wasm URL to a local Vite asset.
      return new PdfiumRedaction(
        await createPdfRuntime({
          prefer: 'wasm',
          ...(asset ? { wasmBinary: asset } : {}),
          wasm: { print: () => {}, printErr: () => {} },
        }),
      );
    } catch {
      throw new RedactionError('engine-unavailable');
    }
  }

  openDocument(bytes: Uint8Array) {
    const buffer = this.mem.alloc(bytes.length);
    let handle = NULL_PTR;
    try {
      this.mem.writeBytes(buffer, bytes);
      handle = this.fn.FPDF_LoadMemDocument64(buffer, bytes.length, '');
      if (!handle) throw new RedactionError('invalid-pdf');
    } catch (error) {
      this.mem.free(buffer);
      throw error;
    }
    return {
      handle,
      close: () => {
        this.fn.FPDF_CloseDocument(handle);
        this.mem.free(buffer);
      },
    };
  }

  page<T>(document: Ptr, index: number, run: (page: Ptr) => T): T {
    const page = this.fn.FPDF_LoadPage(document, index);
    if (!page) throw new RedactionError('invalid-pdf');
    try {
      return run(page);
    } finally {
      this.fn.FPDF_ClosePage(page);
    }
  }

  glyphs(page: Ptr, includeInvisibleOrder = false): RedactionGlyph[] {
    const textPage = this.fn.FPDFText_LoadPage(page);
    if (!textPage) throw new RedactionError('invalid-pdf');
    // FPDFText_GetCharBox writes four 64-bit coordinates in left, right, bottom, top order.
    const view = this.mem.alloc(32);
    const offset = (bytes: number) => (view + BigInt(bytes)) as Ptr;
    try {
      const invisible = new Map<Ptr, number>();
      if (includeInvisibleOrder) {
        const objects = this.fn.FPDFPage_CountObjects(page);
        if (objects < 0 || objects > 40_000)
          throw new RedactionError('resource-limit');
        for (let index = 0; index < objects; index++) {
          const object = this.fn.FPDFPage_GetObject(page, index);
          if (
            object &&
            this.fn.FPDFPageObj_GetType(object) === 1 &&
            this.fn.FPDFTextObj_GetTextRenderMode(object) === 3
          )
            invisible.set(object, index);
        }
      }
      const count = this.fn.FPDFText_CountChars(textPage);
      if (count < 0 || count > redactionPolicy.maxPageCharacters)
        throw new RedactionError('resource-limit');
      const result: RedactionGlyph[] = [];
      for (let i = 0; i < count; i++) {
        const char = this.fn.FPDFText_GetUnicode(textPage, i);
        const text =
          char > 0 && char <= 0x10ffff ? String.fromCodePoint(char) : '\ufffd';
        const boxFound = this.fn.FPDFText_GetCharBox(
          textPage,
          i,
          view,
          offset(8),
          offset(16),
          offset(24),
        );
        const left = Number(this.mem.peek(view, 'f64'));
        const right = Number(this.mem.peek(view, 'f64', 8));
        const bottom = Number(this.mem.peek(view, 'f64', 16));
        const top = Number(this.mem.peek(view, 'f64', 24));
        if (
          boxFound &&
          [left, right, bottom, top].every(Number.isFinite) &&
          left < right &&
          bottom < top
        ) {
          const invisibleOrder =
            invisible.size && text.trim()
              ? invisible.get(this.fn.FPDFText_GetTextObject(textPage, i))
              : undefined;
          result.push({
            text,
            box: [left, bottom, right, top],
            ...(invisibleOrder === undefined ? {} : { invisibleOrder }),
          });
        } else result.push({ text });
      }
      return result;
    } finally {
      this.mem.free(view);
      this.fn.FPDFText_ClosePage(textPage);
    }
  }

  redact(page: Ptr, marks: readonly RedactionMark[], color: string) {
    const list = this.mem.alloc(marks.length * 4);
    const bounds = this.mem.alloc(16);
    const removed = this.mem.alloc(4);
    const handles: Ptr[] = [];
    try {
      const rgb = [1, 3, 5].map((i) =>
        Number.parseInt(color.slice(i, i + 2), 16),
      );
      for (const mark of marks) {
        // FPDF_ANNOT_REDACT and FPDFANNOT_COLORTYPE_InteriorColor.
        const annotation = this.fn.FPDFPage_CreateAnnot(page, 28);
        if (!annotation) throw new RedactionError('unsupported');
        handles.push(annotation);
        const [left, bottom, right, top] = mark.box;
        for (const [index, value] of [left, top, right, bottom].entries())
          this.mem.poke(bounds, 'f32', value, index * 4);
        if (
          !this.fn.FPDFAnnot_SetRect(annotation, bounds) ||
          !this.fn.FPDFAnnot_SetColor(
            annotation,
            1,
            rgb[0]!,
            rgb[1]!,
            rgb[2]!,
            255,
          )
        )
          throw new RedactionError('unsupported');
        this.mem.poke(list, 'ptr', annotation, (handles.length - 1) * 4);
      }
      this.mem.poke(removed, 'i32', 0);
      if (
        !this.fn.EPDFPage_ApplyRedactions(page, list, marks.length, removed) ||
        !this.fn.FPDFPage_GenerateContent(page)
      )
        throw new RedactionError('unsupported');
      return Number(this.mem.peek(removed, 'i32'));
    } finally {
      for (const annotation of handles) this.fn.FPDFPage_CloseAnnot(annotation);
      this.mem.free(removed);
      this.mem.free(bounds);
      this.mem.free(list);
    }
  }

  save(handle: Ptr): Uint8Array<ArrayBuffer> {
    // wasm32 FPDF_FILEWRITE: version int followed by its C callback pointer.
    const writer = this.mem.alloc(8);
    const chunks: Uint8Array[] = [];
    let total = 0;
    let overflow = false;
    const callback = this.runtime.cb.register(
      'iiii',
      (_writer, block, size) => {
        const bytes = Number(size);
        if (
          !Number.isSafeInteger(bytes) ||
          bytes < 0 ||
          total + bytes > redactionPolicy.maxOutputBytes
        ) {
          overflow = true;
          return 0;
        }
        if (bytes)
          chunks.push(
            this.mem.readBytes(BigInt(Number(block) >>> 0) as Ptr, bytes),
          );
        total += bytes;
        return 1;
      },
    );
    try {
      this.mem.poke(writer, 'i32', 1);
      this.mem.poke(writer, 'i32', Number(callback), 4);
      // FPDF_NO_INCREMENTAL prevents emitting the previous generation.
      if (!this.fn.FPDF_SaveAsCopy(handle, writer, 2) || !total)
        throw new RedactionError(overflow ? 'resource-limit' : 'residue');
      const output = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        output.set(chunk, offset);
        offset += chunk.length;
      }
      return output;
    } finally {
      for (const chunk of chunks) chunk.fill(0);
      this.runtime.cb.dispose(callback);
      this.mem.free(writer);
    }
  }

  async close() {
    this.fn.FPDF_DestroyLibrary();
    await this.runtime.destroy();
  }
}

export function intersects(a: PageBox, b: PageBox) {
  return (
    Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.001 &&
    Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.001
  );
}
