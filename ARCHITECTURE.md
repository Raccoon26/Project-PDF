# Architecture

DEV-24 adds opt-in bounded raster structure analysis in a local module
Worker and region-specific recognition through the existing preprocessing
and Tesseract Workers. Regions keep original raster and PDF coordinates,
raw recognition, review state and explicit writing mode. Reviewed lines
enter the existing mutation Worker in user-selected logical order, sharing
the standard horizontal/vertical CID font program. Batch OCR processes one
borrowed source and one temporary viewer at a time, then uses the existing
verified Save As sink. See [DEV-24 layout](docs/DEV_24_OCR_LAYOUT.md).

DEV-23 serializes reviewed OCR geometry in the existing cancellable
mutation Worker. The viewer uses the inspected source fingerprint and the
original logical page plan. One subset font provides horizontal and vertical
CID encodings and a scalar-specific ToUnicode map. The export checks the
original object graph and independent PDFium text extraction before Save As.
See [DEV-23 searchable PDF](docs/DEV_23_SEARCHABLE_PDF.md).

DEV-22 adds a separate module Worker to prepare one bounded OCR raster.
It shares the cancellation signal with recognition. Preparation produces
an affine map back to the original raster. The viewer composes that map
with the PDF.js viewport transform and displays oriented regions over the
unchanged page. A selected area is local to one preview and logical page.
See [DEV-22 OCR](docs/DEV_22_OCR.md).

DEV-21 extends the existing OCR Worker with bounded, ordered installed
model presets and an explicit vertical Japanese mode. There is one
recognition Worker per active job and all assets come from the versioned
application directory. PDF-coordinate projection remains shared with
DEV-20. Result geometry is associated with immutable logical page
snapshots and invalidated for edited content. See [DEV-21 OCR](docs/DEV_21_OCR.md).

DEV-20 uses a shared OCR engine contract, a Tesseract WebAssembly Worker
and the authenticated PDF.js page raster path. Results preserve logical
page identity and PDF user-space geometry. See the
[local OCR architecture](docs/DEV_20_OCR.md).

DEV-18 separates continuous scroll offsets from the virtual page window,
and applies large eligible redaction plans in isolated PDFium batches.
The output gate still compares the independently parsed full candidate.
QPDF and image buffers have job-scoped ownership. See the
[resource architecture](docs/DEV_18_ARCHITECTURE.md).

DEV-15 adds a shared compression worker and lazy Web/Desktop workspace.
The processing path checks and serializes the PDF object graph, preserves
source file access through bounded range reads, and verifies candidates
before Save As. See [compression architecture](docs/DEV_15_ARCHITECTURE.md).

DEV-14 binds in-session copied and new-page form widgets to logical pages before
building the output PDF. See the [advanced AcroForm flow](docs/DEV_14_ARCHITECTURE.md).

The [AcroForm architecture](docs/DEV_13_ARCHITECTURE.md) documents the
worker's bounded field index, virtual-page controls, shared history and
the preserving writer that serializes standard widget appearances. The
shared composition worker projects the form tree onto each output page
plan, reuses appearance resources and validates the reparsed graph.

The [shared interactive components](docs/design/DEV_12A_COMPONENT_SYSTEM.md)
live in `packages/ui`. Viewer anchoring and drag previews remain local to
the rendered viewport. Document mutations, export, Worker limits and file
permissions use the existing engine boundaries.

DEV-12B measures the viewport before admission of the first raster. A memoized
page surface receives its logical page and visibility rank so scrolling can
preserve unrelated mounted surfaces. The thumbnail command updates its local
pressed state immediately and schedules the rail separately. Native window-close
listeners stay registered throughout an editor draft and read its live state.

DEV-12 shares the decoration form serializer and history for visual signatures.
The local signature library is an optional browser-storage adapter. Digital
signature integrity and edit admission have separate local paths. See
[DEV-12 architecture](docs/DEV_12_ARCHITECTURE.md).

DEV-11 uses stable page IDs for decoration scope. Mounted pages preview shared
glyph layout and image geometry. The save Worker writes standard PDF forms and
bounded managed artifacts through the existing page-graph-preserving path when
eligible. See the [decoration architecture](docs/DEV_11_ARCHITECTURE.md).

DEV-10 projects bounded navigation trees to stable logical page IDs. Its link, bookmark,
named destination and page label edits use the shared page history. Order-preserving saves
can keep the original page graph and streams, while structural edits use the existing
composition Worker and geometry transforms. The desktop adapter allows explicit HTTP(S)
browser navigation through a dedicated command. See [DEV-10](docs/DEV_10_VALIDATION.md).

DEV-07 renderer lifecycle correction: adapter-owned pending operations drain after cancellation and
before Worker teardown, retaining the hard deadline and domain generation checks. Text stream cancel
must carry an Error to keep native and PDF.js stream states consistent. See
[DEV-07 architecture](docs/DEV_07_ARCHITECTURE.md) and [CI recovery](docs/DEV_07_CI_RECOVERY.md).
Reading search reuses the priority scheduler for at most two reads (one under conservative policy or
pressure), keeps logical result order, and coalesces UI publication/task boundaries in bounded batches.
No document-wide text index or new network/engine dependency was introduced.
Viewer metadata/render readiness precedes an independent mutation-compatibility inspection. Save and
editing controls remain disabled until that inspection succeeds; a visible Canvas alone is not save
authorization. Tests observe these stages in order and gate a real inspection Worker to verify it.

Status: DEV-00 foundation, DEV-01 viewer, DEV-02 page management DEV-03 composition, DEV-04 geometry, DEV-05 image conversion/shared adaptive UI, DEV-06 reading and DEV-07 added-text editing. Later obligations are distinguished
from implemented contracts. See `PROJECT_MASTER_SPEC.md` for the complete feature inventory.

## Repository and dependency direction

```text
apps/web                 Astro static pages + React island (no server adapter)
apps/desktop             Vite React assets + Tauri 2 native shell
packages/ui              shared shell, controls, virtualized pages/thumbnails (contracts only)
packages/viewer          pure controller, bounded scheduler, layout and policy
packages/pdfjs           isolated PDF.js backend and owned real module Worker
packages/platform-browser bounded File/Blob source (native sources live in apps/desktop)
packages/i18n            typed ja/en/ko resources and preference resolution
packages/core            local job/cancellation/resource contracts
packages/pdf-core        library-neutral engine/source/sink contracts -> core
packages/network         optional ads/update contracts and failure isolation
packages/seo             pure localized routes/metadata -> i18n
packages/config          shared strict TypeScript configuration
packages/testing         small reusable test contexts -> core
crates/pdf-domain        dependency-free Rust budget/cancellation/I/O contracts
scripts                  boundary enforcement and static build/validation utilities
```

Apps compose adapters. UI calls the shared controller; it must never import
engine internals. Engine adapters implement contracts and are selected by explicit capabilities.
PDF.js 6.4.299 is the DEV-01 canvas renderer behind additive viewer contracts. Business logic should stay shared;
platform-specific I/O, workers, caches, Tauri commands and native kernels belong in adapters.
Native DEV-01 IPC has choose/read/close commands with Rust argument validation and a typed TS source.
Native GUI tests exercise the actual descriptor and binary range protocol; no generated schema is claimed.
See `docs/PDF_VIEWER.md` for ownership, specific bounds and engine limitations.

## LOCAL-ONLY PDF PROCESSING boundary (non-negotiable)

```mermaid
flowchart LR
  Input[User-selected local source] --> Core[Local domain and job orchestration]
  Core --> Engine[Worker/WASM or native Rust adapter]
  Engine --> View[Local rendering/edit state]
  Engine --> Output[Local Save As sink]
  Shell[Application shell] --> UI[Shared UI]
  Shell --> Optional[Optional service supervisor]
  Optional --> Network[Ads / GitHub update metadata and assets]
```

The invariant is **user file → processing on the user's device → user result file**. Local-only is
absolute, not a preference or fallback ordering. No PDF processing backend, user-document storage
server or PDF-job database exists or may be introduced. OCR, Office conversion and future signing
stay within local browser/WASM/Worker/optional WebGPU or Tauri/Rust/CPU/GPU/filesystem adapters.
Unsupported local operations must fail clearly; they never fall back to an external paid API/server.
Own PDF processing-server cost target is zero. Static hosting/GitHub Releases/ad traffic is separate.

There is deliberately no edge from documents/core to network. No upload, cloud OCR, server GPU,
remote storage or conversion fallback. Network APIs accept placement/version metadata only,
never document buffers, handles, filenames, paths, text, thumbnails or annotations. No telemetry
is shipped; future opt-in telemetry must exclude all document-derived data and be independently reviewed.

`pnpm lint` parses core source to reject network/platform entry points and unwanted dependencies;
security tests verify that guard detects forbidden changes. This is a development guard, not a
sandbox proof. Do not bypass it via aliases, computed properties, transitive dependencies or FFI.
Native domain crate has no dependencies and forbids unsafe code. Future adapters require explicit
security review, narrow permissions and negative tests against exfiltration.

## Offline and optional-service lifecycle

Desktop frontend assets are bundled; startup does not await a network request. DEV-00 ships no
ad or updater SDK, and the UI uses only packaged assets/fonts. `NullAdProvider` is request-free.
`runOptionalService` bounds asynchronous failures/timeouts and aborts its signal; callers must
start it after local UI readiness, never inside a PDF job or on the UI thread with synchronous
CPU work. An SDK that ignores abort may continue internally: its future adapter must clean up
or be terminated in a separate view/worker. No shared job queue or semaphore with PDF work. Ad viewing is never required to unlock or continue
PDF work; blocked ads cannot restrict features. Optional analytics must never access document objects
or any derived filename/content/metadata/thumbnail. No analytics implementation is shipped.

Future offline features include open/edit/save/merge/split/compress/convert/OCR/batch. Package
required WASM, codecs, fonts and models or provide an explicit verified local model installation
flow before offline operation. Missing models must never silently trigger a network request.
Web IndexedDB/Cache API and service-worker caching require later retention/quota/version/eviction
policies. DEV-00 Web is static but not an offline-installed PWA.

## Memory, concurrency and cancellation

`LocalDocumentSource.readRange` reads bounded ranges; `LocalOutputSink` writes chunks and
supports commit/abort. Sources do not expose an entire-document read. Native reads fill a
caller-owned bounded buffer. Future source adapters must validate offsets, integer overflows,
short reads, source lifetime and resource budgets. Handles close deterministically.

Windows Save As and batch outputs hold same-volume staging files with
delete-on-close handles. Publication links a fully written and synced file
at the user-selected new name. A concurrent destination prevents replacement.
Windows removes each temporary file name when its handle closes, including
on process termination. A published name survives. A forced batch exit can
leave an empty staging directory or an already published prefix.

Every long operation receives cancellation and memory/concurrency/queue limits. Current
validation rejects nonpositive, noninteger, unsafe or infinite budgets. DEV-01 enforces scheduler, source range, page dimensions and canvas budgets; parser internals may
still allocate document-sized buffers. Later engines must constrain internal allocation/decompression,
implement backpressure and report progress without leaking document data. Rust cancellation clones share an atomic flag tested across threads.

Web: Workers offload compute; WASM/SIMD with feature detection; WebGPU is optional. Transfer
ownership of buffers rather than copying; stream/chunk data; lazy pages with viewport virtualization
and bounded decoded/render caches. Never render thousands of pages simultaneously.
Desktop: Rust workers, bounded multicore parallelism, streaming, suitable memory mapping after
review, CPU detection and optional GPU with a CPU fallback. Benchmark representative large inputs;
protect UI responsiveness, time to first page, peak memory and cancellation latency.

## Advertising isolation

Providers are Google AdSense (Web) and Playwire (Desktop), never direct sponsorships. The shared
shell includes a hidden, empty footer slot; future visible ads reserve their own bottom row so
no content is covered. No ad is loaded or promised by the current placeholder.

Before SDK integration, confirm provider policy and ability to isolate third-party scripts.
Third-party code must run in a separate restricted origin/view with no access to document DOM,
local files, worker channels or Tauri capabilities. Desktop ad view gets zero file/IPC permissions;
only explicitly typed placement messages cross to shell. Web ads cannot be placed as unrestricted
scripts beside document memory. If a provider cannot support the isolation, integration is blocked
pending design/provider review. Approval delays do not block core release; later signed updates can add it.

## Updates and distribution

See `docs/UPDATES_AND_RELEASES.md`. Official channel is GitHub Releases; from v1.0 use the
Tauri updater with trusted public key and verified signatures. DEV-00 declares channel/policy and
check/downloadAndVerify/installAndRestart contracts only. No endpoint/public key placeholder is
passed to an active plugin. Unsigned packages must never become `VerifiedUpdate` in a real adapter.
The TypeScript interface is not a cryptographic guarantee: verify in native code and test tampering.
Offline startup is unconditional. Online mandatory updates do not destroy unsaved state or
permanently gate offline work. Ads and updater do not import local domain packages.

## Security and storage

- DEV-01 main grants only native PDF choose/range/close plus event listen/unlisten. No generic fs, shell, network or updater plugin.
- Production Tauri CSP uses self assets, native IPC only, no frames/eval/inline scripting. Vite dev
  CSP permits local HMR and inline dev styles only; never copy it to production.
- Web build hashes exact Astro inline bootstrap/style content into Cloudflare `_headers`.
  No JavaScript `unsafe-eval` or inline script bypass. Bundled WASM uses `wasm-unsafe-eval`;
  measured virtualized geometry uses `style-src-attr 'unsafe-inline'` (style elements remain restricted).
  Build changes regenerate hashes. Host must serve these headers;
  another host must implement equivalent response headers. Smoke tests exercise the built CSP.
- No external navigation feature exists yet. Future links require an HTTPS hostname allowlist
  and the system browser through a restricted native adapter; block arbitrary/custom schemes,
  credentials, redirects to unapproved origins and in-app remote navigation.
- Future Save As uses a user-selected destination, owned unique private temp files, bounded disk
  usage, flush/atomic rename where supported, cleanup on failure, recovery on crash. Never overwrite
  original files by default; never delete temp paths the application did not create.
- Treat parsers, embedded scripts, links, fonts and compressed content as hostile. Disable PDF
  JavaScript/actions; constrain decompression, pixels, object counts, recursion, CPU and memory;
  validate malformed/encrypted files and use recoverable typed errors mapped to i18n messages.
- `pnpm audit` and Cargo audit instructions are available; lockfiles are committed. Dependency
  upgrades require vulnerability/license review, tests and immutable fixtures; no unchecked WASM download.

## i18n, static SEO and configuration

Japanese/English/Korean resources are the source of all visible copy. Web locale URL wins;
entry route chooses saved preference then browser languages, with English fallback and visible
language links without JavaScript. Desktop initially uses stored preference then WebView's OS/browser
language list; manual selection persists where storage is allowed. Storage denial is nonfatal.
Future plural/interpolation additions must remain typed and tested. Fonts use system fallbacks,
so scripts/fonts are not remotely fetched. Native brand/window title is product identity metadata.

`SITE_URL` -> `CF_PAGES_URL` -> localhost determines origin. Reject non-HTTPS nonlocal origins,
credentials and paths/query/fragments. Static landing pages include title, description, canonical,
reciprocal hreflang and x-default; sitemap uses the same helper. Tool slug helper supports
`/{locale}/pdf/{tool}/`; `ToolSeoContent` reserves guide/FAQ/privacy/related-tools content.
JSON-LD serialization escapes script breakouts, but no fictitious tool/FAQ schema is published.
DEV-00 remains noindex. No API server or runtime secret is required.

## Mobile boundary

No mobile code or targets exist. Shared UI uses web primitives; local domain contracts use
capabilities and bounded data, not desktop paths. Future Tauri mobile/native adapters can reuse
appropriate viewer, scan, signature, annotation, small processing and OCR flows. Huge file/folder
workloads may stay Desktop-only. Mobile permission, camera, lifecycle and battery policies remain
future design work; no browser or Desktop guarantee implies mobile readiness.

## Validation boundaries

Unit/integration/component/security tests verify current contracts and shell. Browser tests use
built static assets (including CSP) and Desktop shared frontend in offline mode. Native Cargo
checks compile real Tauri, not a mock crate. Native Linux GUI validation exercises packaged viewer assets, picker/range IPC and real rendering.
Signed Windows/macOS packaging remains a separate release gate; frontend browser tests alone do not
claim native PDF functionality. Detailed evidence and limits are recorded in the viewer validation report.

## DEV-01 data-flow and capability audit

Web File → BrowserFileSource → ViewerController → PdfJsEngine range transport → owned Worker →
bounded canvas views. Native dialog/OS drop → Rust read-only grant → binary range IPC → the same
controller/renderer. Ads/updater receive none of these references. Local asset reads contain no PDF data.
PDF actions/scripts are never executed, annotation links are not activated, and originals are opened
read-only. There are no remote document routes, server fallback, document telemetry or mobile targets.

## DEV-02 mutation and local output boundary

See `docs/PDF_MUTATION_ARCHITECTURE.md` and `docs/PDF_PAGE_MANAGEMENT.md`.
`PageEditor` owns stable page instances, selection and bounded command history. `ViewerController`
maps logical pages to original source indices/rotations; source bytes remain read-only.
`PageManagementController` owns capability inspection, cancellation, export progress and save completion.
`packages/mutation` implements `PdfMutationEngine` with a short-lived pdf-lib module Worker.
Inspection records a SHA-256 fingerprint; export refuses a source changed since inspection.
No PDF library or platform filesystem import enters shared UI. Future native/mobile adapters can
reuse the logical commands and replace the engine or save target. No mobile app is implemented.

The mutation adapter reads 256 KiB chunks into Worker-owned memory; pdf-lib requires a full parsed
graph and does not provide streaming serialization. Editing is conservatively limited to 64 MiB
input/128 MiB output and 20,000 pages; the viewer's 512 MiB source limit is unchanged. History holds
at most 50 snapshots/200,000 page references. Rendering still uses the existing page/thumbnail caps.

Native DEV-02 adds only choose-output/write-output/finish-output grants and guarded window destroy
to the main window's exact capability allowlist. The OS chooses the destination; JS receives no path.
Private create-new temporary output is synced and published without clobbering an existing path.
Ads/updater views receive no grants. Web Blob download URLs are revoked after handoff.

Unsafe-to-remap document structures are detected and explained as view-only; original content is
never silently flattened. Native offline save/reopen and browser preservation/cleanup tests are
recorded in `docs/DEV_02_VALIDATION.md`. All launch/indexability/signing/ad/updater obligations above
remain; production `SITE_URL` can later be set to pdfneko.com without a code-level default.

## DEV-03 multi-document composition

`CompositionPlan` holds stable source/page identities and pure reorder/remove/range operations.
`CompositionController` owns read grants, sequential capability inspection, dirty settings and the
begin/write/commit/abort output transaction. `PdfCompositionEngine` is implemented in an isolated
pdf-lib Worker; UI knows only contracts. The same serializer now serves DEV-02 page export.
Supported links, page-local annotations, destination trees, basic outlines and page labels are
remapped by source identity; unsupported structures produce specific localized reasons.

Multiple intake is capped at 100 sources and 64 MiB total compressed input. Export uses bounded
256 KiB reads, SHA-256 source consistency, sequential serialization, independent reparsing/content
hash validation and one-output acknowledgment. Limits: 20,000 logical page references, 2,000 outputs,
128 MiB aggregate output and a 120s Worker deadline. These are operational guards, not a hard cap on
parser/decompressed heap. One preview renderer and at most 12 visible page rows (13 while pinning a
native drag source) retain bounded DOM/canvas use. Split output rows are paginated by 20.

Browser multi-output packaging uses a separate local ZIP Worker (UTF-8/store/CRC32), with transferred
buffers, backpressure and cancellation. Native grants add only multiple-PDF selection and scoped
choose/write/finish-batch commands. Rust privately stages/syncs outputs, then publishes without
clobbering. Publication is atomic per file; later failures report partial-output and preserve already
published validated files. Aborting cleans only owned staging entries, never recursive arbitrary paths.
Paths remain native; no generic filesystem or shell permission is introduced. Originals stay read-only.

Tool switches/replacement/clear/native close protect dirty composition plans with Cancel/Discard/Save;
browser unload never attempts async saving. Existing Viewer/history semantics remain independent.
Ads/updater/network have no new access. No external processing, automatic document persistence or
mobile implementation is added. See docs/PDF_COMPOSITION_ARCHITECTURE.md for ownership details and
PDF_COMPATIBILITY.md for the tested Phase 1 limits.

## DEV-04 geometry and generated pages

Library-neutral physical-point geometry/box/matrix utilities live in pdf-core. The mutation adapter
resolves inherited raw page dictionaries and supplies geometry alongside the source fingerprint.
PageEditor discriminates source pages from generatedBlank pages and composes immutable affine edits
through the existing bounded history. Viewer metrics, thumbnails and dialog previews use the same
transform; generated pages render without asking PDF.js for a nonexistent source page.

The shared composer used by page export/Merge/Split materializes valid page boxes, preserves streams
and resources, wraps resized content with a graphics state/clip and transforms supported annotations
and coordinate destinations. Unsafe geometry fails with a localized capability reason before output.
Reparse checks exact content hashes and geometry/annotation values; PDF.js/qpdf independent fixtures
and preview/output pixel comparisons cover all four rotations and nonzero origins/UserUnit.

The native/browser output adapters and native permissions are unchanged. No backend, upload, new
dependency, persistence or network path exists. Full details and boundaries: docs/PDF_PAGE_GEOMETRY.md.

## DEV-05 additive architecture

See [DEV-05 architecture](docs/DEV_05_ARCHITECTURE.md) for image Worker ownership, exact raster
exports, original preservation, color policy, bounded caches, device hints and scoped image I/O.
The official [design system](docs/design/PDFNEKO_DESIGN_SYSTEM.md) now governs both shared frontends.
No runtime dependency, upload path, ad SDK or separate Windows PDF engine was added.

## DEV-06 reading extension

Official PDF.js TextLayer is owned by the PDF adapter behind pdf-core contracts. ViewerController
shares its priority queue/cache/cancellation with bounded page-by-page DocumentSearch. Shared UI owns
virtual text/highlight DOM, navigation and local display calibration. Existing edit/export engines
are unchanged. Details: [DEV-06 architecture](docs/DEV_06_ARCHITECTURE.md).

## DEV-07 added-text editing

The [DEV-07 architecture](docs/DEV_07_ARCHITECTURE.md) describes immutable affine text objects,
shared PageEditor history, local font/layout Worker, bounded virtual previews, TextLayer/search/raster
integration and verified subset-font vector output. Existing compatibility/save/security paths remain
mandatory. New text is editable in the current session; advanced modification of source PDF text is
future scope. Font assets are lazy local resources, not a network service or per-keystroke PDF rebuild.

## DEV-09 annotations

Source-indexed annotation projections come from the disposable mutation Worker. Logical
page instances own immutable changes for shared history. UI geometry uses the inverse of
the existing page transform. Virtual page overlays show edits while the PDF.js adapter
suppresses only the replaced original appearances. An annotation-only save keeps the
original document graph and verifies reopened objects. The composer handles supported
page remapping, annotation appearance transforms and new logical pages. See
[annotation architecture and usage](docs/PDF_ANNOTATIONS.md).
The [DEV-16 security architecture](docs/DEV_16_ARCHITECTURE.md) adds a scoped
Worker for authenticated PDF rewrites, document metadata and output verification.

## DEV-17 redaction

The shared workspace runs permanent content removal in a disposable,
local PDFium Wasm Worker. A reachable-object rewrite and the existing
QPDF Wasm adapter produce a fresh copy for independent PDF.js reopening.
See [DEV-17 architecture](docs/DEV_17_ARCHITECTURE.md).
