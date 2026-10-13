# DEV-06 reading architecture

Implementation reviewed, 2026-10-13 JST. Executed gates and delivery are tracked separately in DEV_06_VALIDATION.md.

- `pdf-core/text.ts` exposes renderer-neutral text items, UTF-16 match positions and owned DOM surface
  lifecycle. UI imports no PDF.js internals. The existing adapter implements streamed extraction and
  official PDF.js 6.4.299 `TextLayer`; no new runtime dependency, permission or clipboard API.
- TextLayer's official unrotated raw-unit layout is transformed by the identical PDF→visible matrix
  used for Canvas (including Crop, rotation, UserUnit and editor content transform). Retained crop
  clipping survives Resize. Entirely invisible runs are excluded; partial runs retain original text:
  Crop is NOT redaction. Complex font encoding/reading order remains determined by PDF content.
- `ViewerController.readText` uses the existing priority scheduler; visible canvas precedes text,
  background search has lower priority. Cache contains adapter data, never all-page DOM. Its 4 MiB
  estimated cap (1 MiB during memory pressure) and 20k items/500k characters per page reject excessive input explicitly.
- DocumentSearch has one outstanding page extraction, progressive count, explicit complete/cancelled/
  incomplete state, 10k results maximum, query length 512. Match-only NFKC/case/whitespace normalization
  uses grapheme clusters and typed original-offset maps, yielding every 1024 graphemes. Native copy
  strings are not normalized. Search never renders offscreen canvases or persists document/query data.
- Logical-page array changes cancel and clear results/cache; selection/dirty-save notifications do not.
  Session generations and combined abort signals prevent stale work after replace/close. Blank pages
  return real empty text; no OCR is introduced. Parent identity includes edit/rotation but not scale,
  allowing native text selection to survive zoom without recreating the TextLayer.
- Highlight overlays use DOM Range rectangles from original item offsets. They are non-interactive and
  hidden from assistive technology. Page canvases are aria-hidden when the textual layer is available;
  thumbnails remain labelled controls. No PDF/UA or semantic reading-order certification is claimed.
- Fit modes and legacy 100% remain; actual print uses physical points × 25.4/72 × calibrated CSS px/mm.
  Default estimate is 96 CSS px/inch. Ruler calibration is persisted locally with screen size, DPR and
  visual viewport scale; detected environment change prompts recalibration. Identical reported monitor
  dimensions can hide a real monitor change; the user must recheck. No physical accuracy guarantee.

Search, copy, zoom and calibration are view-only and do not alter PDF bytes, history or dirty state.
Existing export/close guards, local I/O, CSP and network boundaries are retained. Further UI/compatibility
refinement is future maintenance, but mandatory current correctness/regression checks remain merge gates.

The document viewport measures available window height after toolbars/panels, with a 320px minimum;
Fit Page now uses that actual viewport. Text DOM survives scale changes while canvas ready state is
keyed to the exact render request. Selection remains native; no production clipboard permission/API.
