# DEV-07 architecture

## Corrected renderer ownership

2026-10-23: [CI recovery](DEV_07_CI_RECOVERY.md) adds adapter-local DocumentJobs ownership for pending
metrics/text/render work. Its abort signal rejects work after close; cancellation/drain precedes
loading-task/Worker destruction under the unchanged one-second termination deadline. Bounded local
range transport and ViewerController generation checks remain. readTextStream supplies an Error reason
to PDF.js cancellation, awaits the single cancellation acknowledgement, releases its reader lock and
keeps genuine failures observable. EOF does not trigger redundant cancellation. No UI or engine types
cross domain boundaries, no whole-document copy/network path/permission or dependency was added.
Pending cancellation acknowledgements are capped at64 before admitting more I/O. Search and bounded
normalization now yield through cancellable MessageChannel tasks, closing both ports every time;
this preserves responsiveness without per-page timer overhead across thousands of pages. A maximum
two-page read-ahead window uses the existing priority scheduler, dropping to one under conservative
policy/pressure. Publication is immediate for the first result and coalesced at50ms,
with final completion always published. Result order, normalization offsets and cancellation remain exact.
One immutable grapheme segmenter is reused. Task yielding counts processing time separately from
Worker I/O wait:8ms processing or32 tiny cached pages ends a batch, while1024-grapheme normalization
chunks retain their cancellation boundary. Progress is time-bound rather than one update every8 pages.
Mounted TextPage subscribes to a stable page-local highlight snapshot: unrelated progress no longer
rebuilds identical DOM ranges/marks or forces layout. Match/selection/revision plus scale/readiness
still invalidate actual geometry. One snapshot lives per mounted page, with no document-wide index.
Viewer readiness then triggers PageManagement's separate compatibility inspection. Rendering may
finish while that Worker is still checking; Save stays disabled until inspection succeeds. The final
readiness regression gates the actual Worker script and checks both stages plus close cleanup.

`pdf-core/text-editor` owns immutable TextBox/AddedText/style/layout contracts, budget validation and
affine placement. AddedText attaches to stable LogicalPage instances; no PDF bytes enter history.
`PageEditor.setText` commits one transaction alongside page operations. Nested values are owned/frozen;
page duplication can share immutable arrays until replacement. Page and Worker export plans both
check aggregate budgets so duplication cannot bypass limits. History adds a 16 MiB text budget to
existing checkpoint/page-reference bounds.

Coordinates: a box's top-left/downward physical-point space maps to source PDF space via `matrix`.
Preview uses `pdfToVisible(currentGeometry) × pageEdit.transform × object.matrix`; output applies the
same edit/object transform in page content, with the PDF viewer applying Crop/Rotate/UserUnit normally.
Resize retains the former visible source-space clip per existing object. New objects use the current
page geometry and do not inherit an unrelated old clip. Source page IDs, generation and immutable page
snapshots invalidate text/search on edits; text-only changes avoid recomputing ordinary Canvas renders.

`mutation/text-layout` uses reviewed local TrueType fonts, grapheme-aware wrapping, explicit newlines,
alignment and positioned glyphs. `text-layout-worker` performs parsing/outlines off the UI thread.
`LocalTextEditor` owns one lazy Worker, a bounded queue, 4 MiB LRU preview cache, cancellation/timeout
and at most the six font faces. Active cancellation terminates parsing; disposal rejects all jobs and
releases fonts/cache. Visible page objects request layouts sequentially, with a 4 MiB per-page outline
budget, instead of dispatching hundreds of Worker jobs. Existing virtualization caps mounted pages.

`text-output` appends vector text, clones page/font/content containers to protect duplicate instances,
wraps original streams in saved graphics state, embeds subset TrueType fonts with ToUnicode and writes
the same shaped glyph matrices as preview. Existing compatibility gates, original content digests,
annotation/destination preservation and geometry validation remain in force. After save, reparsing
checks generated content and embedded Type0/Identity-H/ToUnicode/FontFile2 data before success.
Independent test evidence additionally uses PDF.js coordinates/text and qpdf/Poppler fonts/pixels.

Noto variable TrueType is instantiated offline at weights 400/700, preserving glyph coverage/outlines.
Glyph records are padded to four bytes: fontkit 1.1.1 short-loca subset offsets otherwise truncate odd
lengths, causing invisible CJK glyphs despite valid text extraction. `prepare-editor-fonts.py` pins
source SHA, FontTools version and transformation; runtime never downloads a font converter. Serif has
four real masters; CJK italic is identical 12° oblique in preview/output. CFF/WOFF experiments that
failed subsetting or stalled outline access are not shipped. Font assets are local static resources.

Shared UI separates provider/transactions, contextual controls and virtual object surfaces. A lightweight
SVG outline preview uses the same metrics as output; it does not regenerate a PDF per keystroke/drag.
Native TextLayer remains the reading/copy/search surface. Committed additions augment its mapped spans;
Canvas/image/thumbnail exports use the same paths and clip matrices. Read/edit pointer modes are explicit.
Draft Apply/Cancel and IME handling preserve dirty-close protection and keyboard history semantics.
The Web and Tauri adapters both create the same local text session and use existing safe output adapters.

Dependency: `@pdf-lib/fontkit` 1.1.1, MIT, now a mutation runtime dependency (already pinned in test
infrastructure). No network/editor backend, external font API, clipboard permission, advertisement SDK
or Tauri capability expansion. Static font URLs come from a fixed allowlist and never include text,
PDF names, paths, metadata or queries. Preserve the existing CSP and network-module separation.
