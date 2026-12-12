# Local PDF viewer — DEV-01

## Architecture and ownership

`AppShell → shared Viewer UI → ViewerController → PdfViewerEngine → PdfJsEngine`.
Existing DEV-00 PDF interfaces remain intact; new contracts in `pdf-core/src/viewer.ts` add a
canvas target without copying every rendered bitmap back through a byte array. A different native
engine can implement the same document/metrics/render-task boundary. UI never imports PDF.js/Tauri.
`packages/viewer` owns policy, state, metadata layout, cancellation and scheduling without network or
platform imports. `packages/pdfjs` is the isolated PDF.js 6.4.299 (Apache-2.0) adapter.

Web sources retain a File/Blob and read bounded slices. Desktop sources receive an opaque read-only
grant created by the native picker or OS drop event; Rust owns the File and checks every range.
Paths never cross IPC; only filename, byte length, grant ID and requested bytes cross locally.
Only main has choose/read/close and event listen permissions. No generic filesystem, write, shell,
remote capability, ad SDK or updater is granted. The dialog plugin has a transitive fs dependency,
but no filesystem plugin is installed or filesystem permissions enabled in the application.

Every document has its own real module Worker. Parsing and operator preparation run there; PDF.js
canvas painting remains cooperative work in the WebView/UI thread. Worker construction is explicit;
there is no silent fake-worker fallback. Bundled font/CMap/WASM/ICC assets are copied at build/dev
startup by `scripts/pdf-assets.mjs`; there is no CDN, document URL, HTTP PDF request or upload.
SSG imports only the UI/source contract; PDF.js loads lazily after local signature validation.

## Lifetime and bounded resources

Open validates size/header/trailer, resolves the engine, requests password if needed, walks page
metadata with concurrency 2, then presents a stable scroll layout. Dimensions include crop-box and
rotation. Complete metadata costs O(page count), but canvases/bitmaps are bounded independently.
Visible pages have priority 0, nearby pages priority 1, thumbnails priority 2. The scheduler has two
active slots, 32 queued jobs; abort does not free an active slot until its backend actually settles.
At most 10 page views and 14 thumbnail views exist. No distant canvas cache is retained.

`viewerPolicy` centralizes bounds: 1.2M pixels per page, 24K per thumbnail, DPR ≤2, 8192px canvas
side in the adapter, 32M decoded image pixels, 14,400 PDF-unit page side, 20,000 pages and 512 MiB
source ceiling. These are initial defensive resource bounds, not usage/pay limits. Warn at 64 MiB
(or 32 MiB on low-memory devices) / 500 pages; warning never forces a Desktop download or blocks
otherwise supported Web work. Future native large-file work must improve these budgets/architecture.

Source reads ≤512 KiB; PDF.js transport transfers chunks of 256 KiB, coalesces requested ranges
up to 4 MiB, and bounds pending ranges. PDF.js may internally reserve the compressed document-sized
buffer in its Worker; range I/O is not a promise of constant total parser memory. No additional full
PDF array is created in main/UI. GB-scale and scan-heavy guarantees are not established here.

Scroll uses prefix geometry and binary search; current page is the page with greatest visible height,
with near-tie hysteresis. Zoom preserves page and fractional scroll context before browser layout
clamping. Manual zoom is 25–500%; fit modes may go below 25% for oversized pages/small viewports.
Changing zoom/scroll removes obsolete views, cancels native render tasks and releases their canvases.
Each effect owns a fresh canvas, so StrictMode/remount cannot race two renders on one surface.

Replacement/close aborts jobs, destroys loading/document tasks, terminates the owned Worker (bounded
one-second cooperative shutdown), releases native/Blob source, clears canvas dimensions after task
settlement and resets password/navigation/zoom/errors. No object URLs are created. Load/render
watchdogs fail safely. Password-wait time is excluded from the load deadline; password strings never
enter controller state, local storage, logs, telemetry or network. JavaScript strings cannot be securely
zeroed; form values and callback references are cleared promptly.

## Security and UX

Documents are untrusted. No PDF JavaScript, actions, forms, annotation DOM, attachments or external
links execute. Canvas-only annotation appearance rendering does not create actionable DOM.
Error codes distinguish invalid/corrupted input, password required/incorrect, unsupported encryption/
feature, file read/render failure, resource limit, cancellation and internal errors. UI maps codes to
JA/EN/KO messages; no parser stack, document text or path is displayed/logged as a diagnostic.

CSP keeps script origins self; `wasm-unsafe-eval` allows bundled decoders, never JavaScript eval.
PDF.js 6 removed the old `isEvalSupported` option; strict CSP is the executable boundary.
`style-src-attr 'unsafe-inline'` permits measured virtual-page geometry; style elements still require
self/build hashes. Worker-src is self, frames/objects are disabled, font data/blob is local rendering.
Desktop connect-src includes packaged self assets and local IPC only. Ads/updater remain disconnected
from startup and document ownership. Packaged Desktop needs no server for viewer assets.

The focused viewer handles Ctrl/Cmd+O, Ctrl/Cmd+plus/minus/0 and PageUp/PageDown. Inputs retain
normal typing; shortcuts outside the viewer are not intercepted. Password uses a native modal dialog
with autofocus, Escape/cancel and focus return. Loading/errors are live regions. Canvas pages have
page labels; full selectable/searchable text and screen-reader document text are future work, so this
is an accessibility baseline, not PDF/UA compliance. Below 700px thumbnails start collapsed; buttons
have 44px targets and wrapping controls. This is browser responsiveness, not native mobile work.

## Validation and performance

`pnpm test`, `pnpm test:e2e`, `pnpm check:rust` and the native build are required gates.
E2E uses actual production Worker assets under generated CSP, synthetic fixtures, malformed/actions,
password retries, mixed geometry, multilingual text, navigation, responsive keyboard/drop, repeated
replacement/open/close, rapid zoom and 1000-page bounds. Native tests additionally verify read grants,
range bounds and original-byte preservation. Hosted CI and Windows/macOS GUI runs are separate gates.

`pnpm build && pnpm bench:viewer` writes `test-results/viewer-benchmark.json`. The Windows setup
uses the Playwright session output under `.dev/test-output`. Measurements include
first rendered page, navigation, zoom, thumbnail wait, DOM/canvas pixels, Worker teardown, main JS
heap after explicit GC and a 16ms UI heartbeat. Automation latency is included. Main JS heap excludes
Worker/native/GPU memory; no cross-device performance guarantee follows. See `docs/VIEWER_BENCHMARK.md`
for an executed baseline. No editing, Merge/Split, OCR, save/export or mobile features are implemented.
