# Project PDF — Master Specification

Source of truth for product requirements. Version 1, established in DEV-00 (2026-10-06).
The working product brand is **PDFNeko**. Native bundle identity/signing remains provisional;
production origins are configured through environment settings, never hardcoded.
Implementation evidence lives in `PROJECT_STATUS.md`; a requirement here is not a shipped feature.
Changes require explicit user agreement when they remove features or weaken guarantees.

Local OCR recognizes English, Japanese, Korean, selected language mixtures
and vertical Japanese from scanned PDF pages and supported images using a
bounded Worker pipeline. The viewer exposes
page and range results, text regions, retry and clipboard copy. Automatic
and custom scan preparation provide a comparison preview, and users can
recognize a selected region in its own language and writing direction.
OCR recognition keeps the source PDF read-only and uses installed Desktop
assets or same-origin Web assets. Reviewed results can be exported in a
searchable PDF copy with invisible standard text, preserved source content
and duplicate-text and document-protection checks. See [searchable PDF](docs/DEV_23_SEARCHABLE_PDF.md).

Advanced OCR provides opt-in document regions, mixed writing directions,
reviewable simple table cells, confirmed reading order and bounded local
sequential PDF batch recognition. Raw engine recognition is retained
separately from explicit user corrections. See [DEV-24 layout](docs/DEV_24_OCR_LAYOUT.md)
for the verified scope and limitations.

DEV-18 evaluates CPU, memory, user feedback and resource lifetime on matched
builds. Optimizations preserve document content, rendering quality and
the independent PDF checks before Save As. See the
[performance audit](docs/DEV_18_PERFORMANCE_AUDIT.md).

The [PDFNeko design system](docs/design/PDFNEKO_DESIGN_SYSTEM.md) defines the
shared interface for Web and Desktop. DEV-12A establishes common controls,
task groups, stable document navigation and local interaction feedback under
the existing privacy and PDF preservation policies.
DEV-12B adds a narrow-window workspace selector and records control outcomes by
stable identity, including localized display, input, feedback and cancellation.

DEV-17 requires permanent page-content redaction, selectable hidden-data
cleanup and local verification before a separate Save As. Content preserved
outside approved changes, protected-document policy and earlier-revision
removal are part of acceptance. See the [request](docs/dev/DEV-17_REQUEST.md).

DEV-13 requires standard AcroForm authoring and filling, shared edit history,
local form data exchange and optional flattening. Supported fields must
retain standard values and visible appearances in the saved PDF. Page
reorder, duplication, deletion, extraction, merging, splitting and page
geometry must remap supported field and widget references. Copies and
merged sources must keep independent values. Signature and XFA
protections continue to apply. Use the
[form compatibility matrix](docs/PDF_FORM_COMPATIBILITY.md) for evidence.

DEV-15 provides local PDF compression. Image degradation requires a lossy
preset or custom settings. Preserve existing searchable content, annotations,
forms, attachments and metadata. Respect protected documents, explicit Save As,
limited batches and the user's quality floor.
See [PDF compression](docs/PDF_COMPRESSION.md).

DEV-14 requires independent copied fields and new-page form authoring before
the first save. Existing appearances and field relationships must survive
compatible edits. Advanced PDF structures use scoped compatibility rules
that retain the existing local and signature protection policies.

## R01 — Product promise

One brand, two products: Web App and Desktop App. All core PDF features are free, without
accounts or usage limits. User documents and their contents stay on the user's device.
No PDF upload/storage/processing service, cloud OCR, server GPU, server conversion fallback
or document-processing backend may be introduced. Processing happens in the browser or PC.
The binding policy is **LOCAL-ONLY PDF PROCESSING**, not local-first with a remote fallback.
Privacy, performance, multilingual access and near-zero own PDF-processing-server cost are priorities.
Static hosting, ad delivery, signed software updates and optional future opt-in telemetry are
separate network concerns; none may carry document contents, paths, names, thumbnails or extracted text.

Required brand messages:

- English: **Your files never leave your device.**
- Japanese: **ファイルは端末から外に出ません。**
- Korean: **파일은 사용자의 기기에서만 처리됩니다.**
- Desktop Japanese: **オフラインでもPDFを処理できます。**

## R02 — Product responsibilities

| Web                                                                                | Desktop                                                        |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Immediate use, light/medium workloads, browser-local execution                     | Large files, thousands of pages, batch/folder processing       |
| Search acquisition, international SEO, Google AdSense                              | Large OCR, high-performance compression/conversion, Playwire   |
| Static deploy (e.g. Cloudflare Pages), no server runtime                           | Tauri 2/Rust, filesystem, multicore, streaming, bounded memory |
| Suggest Desktop for expensive work without unnecessarily blocking capable browsers | Offline core; optional GPU acceleration where useful           |

Resource decisions use measured device/file characteristics. Do not solve performance issues
by silently deleting functionality. CPU paths remain available when GPU/WebGPU is unsupported.

## R03 — Complete future feature scope

DEV-00 implements **none** of the following PDF operations. Preserve this inventory across DEVs.

| Family              | Required functions                                                                                                |
| ------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Page management     | Merge, Split, Extract, Delete, Reorder, Rotate, Resize, Crop, blank page insertion                                |
| Editing             | Text, images, shapes, free drawing, highlight, annotation, links, signature, watermark, page numbers              |
| Conversion          | PDF → JPG, PNG, WebP; Image → PDF; PDF → Text, Word, Excel, PowerPoint                                            |
| Document processing | Compression, optimization, OCR, searchable PDF; metadata view/edit/remove; encryption; password set/remove; batch |
| Advanced            | Existing PDF text editing, very large PDFs, thousands of pages, folders, multi-file parallel work                 |

PDF → Word/Excel/PowerPoint and existing text editing may initially be clearly labelled Beta.
Engine licensing, fidelity, encrypted inputs, corrupt documents, fonts and fallback behavior
must be assessed before each implementation. No feature is promised as working until validated.

## R04 — Maintainable architecture

DEV-12 covers handwritten, image and typed visual signatures, stamps, an
opt-in local library, and offline inspection of existing digital signatures.
Keep certificate trust and cryptographic byte integrity separate. Preserve
signed source bytes by blocking unsupported rewrites. Certificate-based signing
and signature-preserving incremental writes remain separately scoped work.

DEV-11 adds user-selected text and image watermarks, printed page numbers,
and six header and footer fields on Web and Desktop. Decoration groups share
Undo/Redo, support physical page scope and standard PDF output, and remain
editable after reopen when their ownership records are valid. Preserve original
content and keep PDF handling local. See [page decorations](docs/PDF_DOCUMENT_DECORATIONS.md).

DEV-10 covers hyperlinks, nested outlines, named destinations and page labels in the local
Web and Desktop editor. PDF objects must remain readable in external viewers. Logical
page identities remain distinct from display labels. Changes share Undo/Redo and the
existing Save As boundary. DEV-11 printed page numbers remain distinct from labels.
See [PDF navigation](docs/PDF_NAVIGATION.md).

DEV-09 covers local Highlight, Underline, StrikeOut, Ink and Text note editing on Web
and Desktop. The output uses standard editable PDF annotation dictionaries and
appearances. Selection, properties, deletion and shared Undo/Redo are part of the
feature. Existing annotation and document references must remain intact. Require a
safe page-preserving export or a validated remapping for each supported operation.

pnpm workspace with lightweight orchestration, TypeScript strict mode and shared React UI.
Static multilingual Web shell; Tauri 2/Rust Desktop shell. Shared domain APIs cannot depend
on a particular engine, UI framework, network transport or native shell. Planned adapters:
PDF.js rendering, WASM/Workers, local browser storage, native Rust I/O and compute.
Contracts: `PdfEngine`, `PdfRenderer`, `PdfEditor`, `PdfConverter`, `OcrEngine`.
Mobile reuse must remain possible without embedding desktop assumptions into core APIs.

## R05–R06 — LOCAL-ONLY PDF PROCESSING and offline operation

The only PDF processing path is **user file → user's device → user result file**. No PDFNeko
processing backend, user-document storage server or PDF-job database may be created. OCR and Office
conversion must not use paid external APIs or any server; future signatures are processed locally
within supported capabilities. Web uses browser/Workers/WASM and optional WebGPU; Desktop uses
Tauri/Rust, local CPU/GPU and filesystem. Missing capabilities fail clearly or await a local engine,
never upload a document. Local cache/recovery policy does not authorize a server-side document store.

Document bytes, edits, OCR outputs and metadata flow only through local sources, workers/native
engines and local output sinks. Network services receive no document handles or buffers.
Desktop must eventually open, edit, save, merge, split, compress, convert, OCR and batch offline.
Required engines, codecs and OCR models must be bundled or explicitly installed and verified
before offline use; missing optional assets are explained without cloud fallback.
Ad/update failure, timeout or disconnection cannot delay startup or core work. Web offline
caching is future scope, not a current service worker guarantee.

## R07 — Advertising

Web provider: Google AdSense. Desktop provider: Playwire. No direct sponsor advertising.
DEV-00 ships only `NullAdProvider` and lifecycle contracts: initialize/load/refresh/pause/resume/destroy.
Desktop's future fixed bottom ad region must reserve layout space and never cover document work.
Third-party scripts must not execute with access to document UI or privileged native APIs.
Provider approval, isolated rendering, privacy/consent review and failure tests precede integration.
Core functions cannot require ad viewing or be restricted when ads are blocked/unavailable. No free-user
watermark is imposed. Ads, updates and any future analytics cannot access PDF bytes, objects, metadata,
filenames, content or thumbnails. Processing-server infrastructure cost target is zero; static hosting
and separate optional network-service costs do not authorize a processing backend.

## R08 — Desktop distribution and updates

**GitHub Releases is the official distribution and automatic update channel.** Tauri Updater
must ship starting with v1.0. Online: version check, optional/mandatory policy, download,
signature verification, installation and restart. Offline: run the installed version normally.
Mandatory means an online policy/notice; it must not lock users out of offline local work.
Never discard unsaved work; finish/cancel jobs and obtain a safe restart point.
If Playwire approval arrives after launch, add it through a later signed GitHub Release.
DEV-00 contains contracts and release design only; no signing key, fake endpoint or updater plugin.

## R09–R10 — CI and testing

CI installs locked dependencies and checks formatting, lint/boundaries, TypeScript, unit and
integration/component/security tests, Web and Desktop frontend builds, Rust fmt/clippy/tests
and actual Tauri compilation/checks. Keep ordinary PR CI Linux-based; future signed Windows
and macOS release jobs are separate. Do not describe a zero-test run as validation.
Test levels: unit, integration, UI/component, regression, performance, large-file, security.
Fixture policy: small synthetic/licensed inputs in Git; large corpora external with immutable
hashes/provenance. No customer documents. Real PDF corpus and workload benchmarks arrive with engines.

## R11 — Internationalization

v1: Japanese (`ja`), English (`en`), Korean (`ko`). All visible application strings and SEO copy
come from locale resources, including notices and errors. Detect OS/browser preference at
first entry; stored manual choice wins. Explicit Web locale URL wins over detection.
Future Simplified/Traditional Chinese, Spanish, French and German should require resources
and locale registration, not a second application. Use structured/plural messages when needed.

## R12 — International Web SEO

Static routes support `/ja/pdf/compress`, `/en/pdf/compress`, `/ko/pdf/compress` (canonical
trailing slashes are normalized). Localized titles/descriptions, canonical, reciprocal hreflang,
sitemap, FAQ, structured data, guide, privacy explanation and related tools are required for
future tool pages. DEV-00 provides three localized landing skeletons and reusable SEO contracts.
`SITE_URL` supplies the production origin; `CF_PAGES_URL` can supply preview origin; localhost
is the development fallback. No production domain is hardcoded. Preview placeholders remain
noindex until real content and release SEO checks pass.

## R13 — Future mobile only

No iOS/Android application, build target or release pipeline in current scope. Later consider
Tauri 2/shared core for viewer, scan → PDF, signature, annotation, merge/split, image → PDF,
compression and small OCR. GB files, thousands of pages and hundreds-of-file OCR/batch may
remain Desktop-only. Platform capability detection must be explicit, never a core network fallback.

## R14 — Performance constraints

Do not duplicate entire large documents in memory, render every page at once, block the UI
thread with long computation, create unbounded queues or launch uncancellable long jobs.
Web: Workers, WASM/SIMD, optional WebGPU, lazy/virtualized rendering, streaming/chunk I/O,
minimal copies, transferable ownership and cancellation. Desktop: Rust multicore, streaming,
bounded queues, optional suitable memory mapping, cancellation, CPU detection, optional GPU.
Measure throughput, peak RSS/heap, time to first page, queue bounds, cancellation latency and
UI responsiveness. Set evidence-based budgets per feature/hardware; do not invent benchmarks.

## R15 — Security

Least-privilege Tauri capabilities; strict production CSP; explicit external URL allowlist;
external links open in the system browser through a narrowly scoped adapter; no arbitrary shell
execution. Signed updater required. Safe owned temporary files, atomic output where supported,
original protection and Save As first. Treat malformed inputs as hostile: parser isolation,
deadlines, decompression/pixel/page/memory limits and graceful recovery. Future ad WebViews
must have no direct PDF/filesystem/IPC access. Dependencies must be auditable and licensed.

## R16–R21 — Sustainable development

Required living documents: this specification, architecture, project status, DEV progress,
release checklist, AGENTS and README. Every DEV checks historical requirement coverage.
Start with Git/document audit, recover interrupted work before writing new code, restore
broken builds before new features. Every new feature includes tests, docs and regression review.
Self-review, build/tests/regression and final diff review precede DONE. Never mark failing work DONE.
Record accurate next actions before interruptions. See `AGENTS.md` and `docs/RESUME.md`.

Prefer DEV branches, conventional commits (`feat`, `fix`, `perf`, `refactor`, `test`, `docs`,
`build`, `ci`, `chore`), meaningful tested checkpoints and normal pushes when authorized.
Never force push main, discard unrelated changes, remove features or shrink scope without request.
Pin Node/pnpm/Rust; provide install/dev/test/check commands. Avoid `any`, unsafe Rust and god
modules; isolate platform adapters, keep public types explicit, justify dependencies.

## R22–R27 — DEV-00 acceptance and delivery

- Installable pnpm monorepo, pinned TS/Rust tooling, Web and Desktop skeletons.
- Shared UI/domain, local PDF contracts, isolated ad/update placeholders, i18n/config/SEO.
- Test infrastructure and CI executing meaningful tests and native compile/check.
- Complete documentation, requirements coverage, interruption/resume and Git conventions.
- No actual viewer, PDF processing engine, upload server, ad SDK, updater execution or mobile app.
- Self-review: boundaries, domain portability, no hardcoded production origin, provider isolation,
  release update path, resumability, real test/CI commands and working README commands.
- Install/format/lint/types/tests/build/Rust/native checks pass; fix in-scope defects.
- Update status/progress to actual evidence, review secrets/artifacts/diff, create Git checkpoint,
  attempt authorized safe DEV branch push and report hashes/result/limitations/DEV-01 readiness.

DONE requires every required local check and checkpoint. Native signed release execution and
hosted GitHub Actions results are reported separately from local equivalents.

## DEV-01 implementation record

The read-only Viewer slice is specified in `docs/dev/DEV-01_REQUEST.md`. It adds local file selection,
virtualized canvas pages/thumbnails, navigation/zoom, password handling and safe lifecycle boundaries.
It does not authorize editing/Merge/Split/OCR/mobile work or reduce the complete feature inventory above.
Implementation and current verification status live in `PROJECT_STATUS.md` and `docs/PDF_VIEWER.md`.

## DEV-02 implementation record

The page-management slice is indexed in `docs/dev/DEV-02_REQUEST.md`: selection, reorder/delete/rotate/
duplicate/extract, bounded undo/redo, dirty protection, local export/Save As and incremental PDFNeko UX.
Detected unsupported PDF structures remain viewable and are never silently damaged by export.
Full Merge/Split and all remaining tools/mobile/ads/updater execution remain future requirements.
Current completion evidence belongs to PROJECT_STATUS.md and docs/DEV_02_VALIDATION.md.

## DEV-03 scope and durable product decisions

`docs/dev/DEV-03_REQUEST.md` defines local Merge/Split and Phase 1 compatibility expansion.
Implementation evidence is separate from these requirements. Existing feature inventory remains intact.

- Prioritize everyday usefulness and zero-learning UX, aiming to exceed Acrobat for common local tasks;
  this is a product objective, not a current claim of feature parity or measured superiority.
- Never add rating/review/share solicitation, other-app promotion, login nudges or promotional modals.
- Never automatically watermark user output. A future watermark tool applies only at explicit user request.
- Future Windows distribution requires both Setup.exe and Portable options. Auto-start defaults OFF;
  PDF file association requires explicit opt-in. These are release/future scope, not DEV-03 installer work.
- Future Actual Print Size requires physical display/DPI calibration and clear units; do not fake it by
  renaming the current zoom percentage. Keep normal fit/zoom behavior intact until that DEV.
- Crash recovery must protect originals, require renewed local access where necessary, avoid unwanted
  persistent document storage, and cover abandoned staging files. DEV-03 does not claim crash recovery.
- Forms need correct normal/state Appearance Streams, widget/page ownership, inherited attributes and
  field-name collision policies before mutation is enabled. Signatures/certification must never be
  silently invalidated. Broader compatibility grows through tested preservation, not flattening.
- Output reparse and cross-viewer interoperability remain mandatory for every new mutation workflow.
- Automatic PR/conditional merge starts with the agreed DEV-04 process; do not retroactively alter
  DEV-03 Git history, main, or delivery policy.

## DEV-03 confirmed settings and local-only clarification — 2026-10-09 JST

All exposed settings must actually change the stated behavior, survive relevant lifecycle transitions
as documented, and be tested. Never show decorative or silently ineffective settings. Current language,
Split mode/ranges/count/output-name and Viewer zoom controls have behavior tests; future settings need
new functional coverage. Historical references to local-first mean the stricter LOCAL-ONLY policy above.

## Development milestone and continuing-maintenance policy — 2026-10-13

Completing and merging a DEV does not end maintenance of its features. Every milestone must satisfy
its own mandatory requirements, output/document safety, privacy, regression and CI gates before merge.
It need not wait for every possible future optimization or expanded compatibility target. Record
nonblocking improvements in status/follow-up/release documents without relabeling required work as
optional. Reproduce post-merge issues, assess severity/impact, record them, implement a fix/hotfix with
regression coverage, and merge through ordinary PR/CI checks. Security, corruption or data-loss risks
are urgent maintenance; do not postpone them until the next DEV. No force push or protection bypass.

## DEV-06 authorized milestone

Text selection/copy, local search/highlight, advanced navigation, precision zoom and calibrated Actual
Print Size are now the current requested scope; see [DEV-06 request](docs/dev/DEV-06_REQUEST.md).
Earlier future-text/print-size entries are superseded only for these viewer features, not OCR, PDF/UA,
printing management, installers or auto-updates. Historical inventory and local-only principles remain.
The [DEV-16 request](docs/dev/DEV-16_REQUEST.md) defines PDF encryption,
document permissions, Info/XMP editing, and the corresponding local safety
and compatibility criteria.
