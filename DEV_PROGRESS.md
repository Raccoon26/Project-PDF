# Development progress

## BETA-04 — Integrated OCR release preparation and publication

- Verified the requested starting Main and preserved historical releases,
  existing validation evidence and the external legacy development data.
- Updated the Tauri version and localized app information, clarified the
  existing batch budget and high-risk OCR review guidance, and retained
  the product's existing OCR and PDF processing engines.
- Built the new offline 0.1.0-beta.4 NSIS candidate at clean commit `7821d99`.
  Verified 337,735,411 bytes and SHA-256
  `7e75920e67381f7ba780e03da15ef65bd0c5fa00f1c842974e3f718041b2558f`.
  The published Beta 3 asset upgraded to that exact candidate while preserving
  the language setting and synthetic document. Install cancellation,
  failure recovery, reinstall, final uninstall and integrity checks passed.
- All 608 foundation tests passed, together with the strengthened offline
  version display test. The installed PDF and OCR workflows, independent
  encoded-CID redaction and reader copy tests, real clipboard TSV and
  12 business-document cases passed. Two fixture precondition failures
  were resolved and retained in the evidence.
- Ran 70 installed OCR/save cycles over 31 minutes and 1,582 cumulative
  pages with zero tracked resources after every close, and zero profile
  processes after exit. Repeated the matched performance and prior accuracy
  corpus. Normal advanced UI p95 was below 20 ms and 4× CPU feedback retains
  limitations. The actual business scan errors, reader-specific order,
  Defender and dependency audit and storage results are recorded in
  [BETA-04 validation](docs/BETA_04_VALIDATION.md).
- Local acceptance was READY_WITH_LIMITATIONS / LIMITED_RELEASE_READY.
  PR #52 merged at `7b2281f4b5270e90f013a31506b775d13dbfdec7`, following
  successful Push, PR and Main Foundation/Windows Packaging checks.
- The owner approved limited public distribution on 2026-12-21. The exact
  verified installer and four adjacent attachments were uploaded to a draft
  release and matched by size and SHA-256 before publication. The tag
  `v0.1.0-beta.4` points to the verified Main merge commit and the release
  records the clean installer build commit `7821d99`.
- Published the [limited Windows x64 prerelease](https://github.com/Raccoon26/Project-PDF/releases/tag/v0.1.0-beta.4)
  at 10:51:14 UTC. Streamed all five public download URLs and confirmed each
  actual byte count and SHA-256 against the original verified files. Beta 1–3
  release IDs, tag targets and asset metadata matched pre-publication snapshots.
  Final release state is LIMITED_RELEASE_PUBLISHED. Website deployment,
  external development-folder cleanup and DEV-25 await separate authorization.
- After the documentation-only release record merged (PR #53), the initial
  Main Foundation run reported one flaky forms E2E test and 200 passed tests.
  The file injection helper could act on a disabled, server-rendered input
  before hydration. A controlled hydration gate reproduced the missing forms
  launcher and confirmed that waiting for the enabled input loads the PDF.
  The helper now waits for the existing enabled state before injecting a file.
  A second hosted attempt exposed a separate timing issue when closing the
  form pane in the narrow Japanese view. A local focus-event probe reproduced
  the 267.34 px open viewport and measured 495.22 px after the pane closed.
  The test now waits for the closed pane and restored viewport. The product,
  470 px requirement, flaky-test policy and published package remain unchanged.

- PR #54 passed both Foundation runs (201/201 E2E each) and merged. Its
  Main Foundation run exposed the same early file-selection race in the
  narrow Korean geometry test. The 103 E2E file selections now share an
  enabled-input precondition; existing assertions, selectors, payloads,
  product behavior and published assets are preserved.

## DEV-24 — Advanced OCR layout and batch

- Matched the expected local and remote Main, retained the published Beta 3,
  and recorded a detailed storage inventory before editing.
- Implemented opt-in whitespace and grid analysis in a bounded local Worker,
  candidate region types, per-region language/direction, ruled and simple
  borderless tables, horizontal merged cells, user review and correction.
- Reused the DEV-23 invisible text serializer and font subset, preserving
  explicit line models and reviewed region order with independent extraction.
- Added sequential batch OCR through borrowed native/browser read grants,
  temporary viewers and the existing verified Save As target.
- The first focused E2E run passed mixed-direction and batch cases. Windows
  clipboard CRLF was normalized in the test. A table border created spurious
  extra OCR regions and blocked independent export. The measured outer rule
  bounds resolved that issue. The next table outputs passed the save gate and
  exact raw/layout Poppler extraction. Default Poppler geometric ordering
  still differed. The independent object-order and glyph-geometry proof
  preserves verified remaining invisible text after permanent redaction.
- The initial borderless sample was recognized as `ltem` for `Item`. The
  original label is retained in the evidence, and explicit manual correction
  is exercised. The actual installed ruler-table fixture also required the
  same explicit correction. The first native batch dialog harness failure
  was resolved with asynchronous native picker handling and an independent
  single/multiple-file probe.
- The final local gate passed 608 tests (388 TypeScript, 19 Rust, 201 Browser
  E2E). Matched DEV-23/24 performance comparisons, a separate holdout corpus,
  raw and spatial extraction, original pixels and encoded-CID redaction
  passed. The normal UI p95 target was met; slow CPU and difficult scan
  recognition limitations remain.
- The final unsigned internal NSIS QA at `977169d` passed real offline
  layout, multilingual, batch, correction, cancellation, save/reopen and
  redaction workflows, with visible region-number badges and zero external
  requests. The setup, package checksums, notice file and SBOM were checked.
  Local acceptance is READY_WITH_LIMITATIONS. See the
  [DEV-24 record](docs/DEV_24_OCR_LAYOUT.md) for the findings and hosted gate.

## DEV-23 — Searchable PDF text layer

- Confirmed matching local and remote Main and preserved Beta 3.
- Added standard invisible OCR text, embedded Unicode font subsets and
  a page-preserving, independently checked Save As path.
- Verified real multilingual and vertical OCR output in PDF.js and Poppler.
  The first word-position implementation reordered some CJK punctuation
  in Poppler. Aligned word runs to their source line baseline and repeated
  the independent extraction and redaction tests.
- Slanted output initially retained punctuation in PDFium but reordered it
  in Poppler. Single affine runs with `ActualText` fixed the extraction.
  A partial redaction regression independently checks the encoded residue.
  Added distinct standard font subset tags for repeated exports.
- Final `pnpm check:all` passed 375 TypeScript, 19 Rust and 188 browser
  tests. The accepted Windows QA installer passed offline recognition,
  native Save As cancellation, a second vertical OCR pass and cleanup.
  External Chrome and Edge copies matched all mixed-language characters;
  Chrome reversed the vertical column order.
- Removed old completed sessions, 91 stale frontend cache archive groups
  and superseded QA setups. Measured 1, 10, 100 and 1,000-page (last ten
  pages) workloads. The normal UI p95 target passed and all tracked
  document resources returned to zero. The shadow fixture's missing title
  triggered a negative-search investigation. The installed DEV-22 and
  DEV-23 apps produced identical recognition for the same page, and current
  browser OCR text matched independent output extraction.
- The first PR #50 Push/PR Foundation CI both failed on Linux Poppler
  ordering of a rotated Japanese line. Rejecting the marked-content CJK
  experiments preserved the existing partial-redaction privacy gate. The
  contiguous CJK line run passed all eight focused browser tests, including
  the exact text assertion and actual partial CJK redaction. The full gate
  and a new scoped QA NSIS build cover the corrected source before merge.
- The second hosted run showed that the printed date was segmented into
  several distinct OCR line regions. The correction combines adjacent
  same-row CJK fragments using their original-space geometry and retains
  exact logical text. Added a rotated-page PDF-operator and Poppler
  regression and retained the actual hosted failure details.
- Product head `a362228` passed all 583 local tests (376 TypeScript, 19 Rust,
  188 Browser E2E), Push and PR Foundation and PR Windows Packaging. The
  corrected NSIS installation, native offline output and native cancellation
  passed. Chrome and Edge copied the corrected Japanese notice in the same
  order as Poppler, and Edge highlighted its search term. The final five
  performance workloads passed the 50 ms normal feedback target and tracked
  resource cleanup. Earlier QA installers and duplicate cache files were
  removed after verification of the final package.
- See [DEV-23 searchable PDF](docs/DEV_23_SEARCHABLE_PDF.md) for the remaining
  acceptance checks and the final record.

## DEV-22 — OCR preprocessing and region recognition

- Verified the DEV-21 Main SHA and completed a fresh frozen install.
- Added a bounded preparation Worker, before/after preview and region
  selection. The recognizer retains the original DEV-21 path when
  Original is selected without a crop.
- Captured an actual DEV-21 build baseline before rebuilding. The first
  comparison exposed an automatic brightness change that erased sparse
  Japanese and Korean lines. Revised the automatic thresholds and kept
  the multilingual regression assertion. See [DEV-22 OCR](docs/DEV_22_OCR.md).
- The first performance run found higher memory in unchanged automatic OCR.
  PDF rendering now supplies a small sample to avoid an extra full-size
  bitmap on those pages. The 34-batch run and separate mixed-language
  memory probe completed. Normal OCR start feedback measured 14.8 ms p95.
- The final Windows offline NSIS package passed installed OCR and digest
  checks. The final `check:all` passed 370 TypeScript, 19 Rust and 180 E2E
  tests. QPDF and Poppler checked the synthetic rotated/cropped PDF. See
  [DEV-22 OCR](docs/DEV_22_OCR.md) for acceptance results and the installer record.

## DEV-21 — Multilingual OCR

- Verified the branch base and all eight upstream Fast/Best candidates.
- Compared scalar-WASM outputs across 18 synthetic images and evaluated
  alternate page segmentation. Uniform-block segmentation recovered
  Korean lines omitted by the automatic mode. Native vertical segmentation
  preserved right-to-left column order on upright Japanese samples.
- Passed the frozen install, `pnpm check:all` (364 TypeScript, 19 Rust,
  176 E2E), the offline NSIS build, checksum and installed WebView2 tests.
  The installed app exercised all seven presets, actual native pickers,
  clipboard, cancellation and retry with external destinations blocked.
- Completed all 42 timed batches with no retained Workers or canvases.
  Normal CPU button feedback stayed below 50 ms p95. The resource
  diagnostic repeated document opening, switching and image preview
  cleanup in a single tab. To reproduce the batch timings, use the
  scoped shell, serve `apps/web/dist` on port 4430 and run
  `node tests/performance/dev20-ocr-app.mjs --multilingual`.
  Reproduction and measured accuracy are in [DEV-21 OCR](docs/DEV_21_OCR.md).

## DEV-20 — Local OCR foundation

- Verified the published Beta 3 and the clean local and remote Main
  baseline. Continued on `dev/dev-20-local-ocr`.
- Implemented shared Tesseract.js recognition from bounded PDF and image
  rasters, with installed English model, page-space regions and cancellation.
- Compared real Tesseract fast and best models with OCRAD and recorded
  measured accuracy and resource costs. Passed the 552-test foundation
  gate and verified the final offline Windows setup on Windows 10 Pro
  x64. Rechecked the localized scan notice with 20 focused E2E scenarios.
  See [DEV-20 validation](docs/DEV_20_VALIDATION.md).

## DEV-19 — 2026-12-16 JST

- Verified matching local and remote DEV-18 Main and started the dedicated
  Beta 3 branch. Preserved the published Beta 2 package and its checksum.
- Fixed Windows staging files surviving a terminated process. A real
  process termination test confirmed cleanup of temporary names and
  preservation of a published output hard link. Ordinary cancellation,
  errors and collision tests still pass.
- Exported synthetic Word, Excel and PowerPoint 2021 documents using the
  existing Office applications. QPDF and Poppler verified the outputs.
  The [acceptance record](docs/DEV_19_VALIDATION.md) tracks installed
  product validation, packaging variants and remaining checks.
- Source checkpoint `52ce7a5` produced the exact offline candidate. Its
  installed regression, Beta 2 upgrade, invalid-path recovery, independent
  PDF checks and Defender scan passed. A byte comparison identified
  Tauri's bundle marker in the installed application and verified the
  corrected SBOM. The same-package 30-minute run completed 700 open/close
  cycles and 664 replacements. The development PR was merged and both Main
  workflows passed. [Delivery PR](https://github.com/Raccoon26/Project-PDF/pull/45)
- Published the approved Windows x64 offline installer as a limited
  prerelease. GitHub reported matching sizes and SHA-256 digests for all
  five attachments, and the public download URLs returned matching bytes.
  The tag identifies Main `98882fe` and the manifest identifies the installer
  build at `52ce7a5`. [Beta 3 prerelease](https://github.com/Raccoon26/Project-PDF/releases/tag/v0.1.0-beta.3) ·
  [Release record](docs/WINDOWS_BETA_03.md)

## DEV-18 — 2026-12-15 JST

- Verified the DEV-17 base and reproduced the 1,000-page timing using
  five matched browser repetitions.
- Measured most of the baseline time inside successive PDFium page edits.
  Isolated eligible standard-font pages in bounded batches and kept full
  candidate verification. Added progress coalescing and compact QPDF
  output when the source version supports object streams.
- Reduced repeated scroll renders, encrypted output copies and target-size
  image decoding. The full Foundation gate passed 540 tests. The
  [validation record](docs/DEV_18_VALIDATION.md) tracks final acceptance.
- Native Windows 10 Pro x64 WebView2, QPDF, Poppler, PDF.js, Chrome and
  Edge validated the documented offline workflows. The repeat check kept
  the ordinary UI selection p95 at 19.78 ms, lowered 1,000-page Redaction
  median time to 5.51 seconds and ended the 100 open/close and 100
  replacement sequences with no live tracked resources.
- Cleanup removed 1,937,259,814 logical bytes. The closeout inventory
  accounts for development builds, hardlinks and retained quarantine.
  Local acceptance is READY_WITH_LIMITATIONS. The delivery PR records
  hosted checks and the merge decision.

## DEV-17 — 2026-12-14–15 JST

- Started from matching local and remote Main `08f6739` with a clean tree.
- Added local region and text redaction, bounded search and privacy-pattern
  candidates, draft history, selective sanitization and verified output.
- Confirmed actual glyph and invisible OCR removal, overwritten extracted
  image samples, unchanged shared image uses and rewritten vector paths.
- Passed `pnpm check:all` with 353 TypeScript, 18 Rust and 166 Browser E2E
  tests. Verified offline Windows Save As and native reopening, with
  independent QPDF, Poppler and PDF.js checks. Chrome and Edge opened the
  native saved copy.
- Matched the DEV-16 interaction protocol. Normal first-frame p95 was
  21.53 ms. The 1,000-page case applied and verified in 26.06 seconds.
- Recorded [storage](docs/DEV_17_BENCHMARK.md), [safety](docs/DEV_17_SECURITY.md)
  and [acceptance evidence](docs/DEV_17_VALIDATION.md).

## DEV-16 — 2026-12-14 JST

The current development branch is `dev/dev-16-encryption-permissions-metadata`
from DEV-15 Main `056d8eb`. Local password authentication, AES-256 output,
metadata synchronization and graph verification are implemented. The final
local gate passed 348 TypeScript, 18 Rust and 152 Browser E2E tests. Windows
WebView2, QPDF, Poppler, PDF.js, Chrome and Edge verified the output within
their tested scope. The ordinary first-frame p95 was 26.7 ms. See
[DEV-16 validation](docs/DEV_16_VALIDATION.md) for tool-specific results.

## DEV-15 — 2026-12-14 JST

- Started from clean local and remote Main `67cbeaf` and measured
  21,366,347,337 logical project bytes. VM storage was zero.
- Connected the common worker to the Web and Desktop. It retains PDF
  objects during stream optimization and applies lossy compression to
  supported images only. Inactive form widgets stay out of the fill overlay.
  Form Design can include them by explicit request.
- Confirmed local Windows offline compression, Save As and reopening.
  See [evidence](docs/DEV_15_VALIDATION.md) and [benchmarks](docs/DEV_15_BENCHMARK.md).
- Full local Foundation passed 343 TypeScript, 18 Rust and 143 Browser E2E
  tests. Target and cancellation workflows, lossless rendering and independent
  PDF checks passed. The delivery PR records the hosted checks.

## DEV-14 — 2026-12-13 JST

- Confirmed local and remote Main at `080484c`, created the DEV-14 branch,
  and measured 20,995,595,298 logical bytes with zero VM data.
- Added in-session editing on duplicate and generated pages, widget moves,
  inherited field hierarchy moves, standard comb text, passive calculation
  order, and scoped optional-content preservation.
- The 492-test Foundation gate, Windows bundled build and offline native
  test passed. QPDF, Poppler, PDF.js, Chrome PDFium round-trip editing and
  Edge rendering checked saved output. The normal first-frame p95 was 19.0
  ms. A larger 4× legacy timing tail and remaining viewer and hardware
  limits are tracked in the [validation record](docs/DEV_14_VALIDATION.md)
  and [benchmarks](docs/DEV_14_BENCHMARK.md).

## DEV-13 recovery — 2026-12-13 JST

- Preserved the 52 original changes in `df501f8`. Confirmed the remote
  Main remains at the merged DEV-12B baseline at the start of recovery.
- Added a shared structural form projection. Output pages refer to their
  own widgets, copies have independent field identities, and linked
  fields keep surviving widgets. Read the [architecture](docs/DEV_13_ARCHITECTURE.md)
  and [compatibility policy](docs/PDF_FORM_COMPATIBILITY.md).
- Fixed a regression from the first recovery gate. Existing page export
  clients can repeat a logical page identifier; the widget map now uses
  the newly allocated output page reference. The rerun passed all 481
  tests. The 474 earlier tests remain represented in the gate.
- Confirmed real native page duplication, offline PDF/JSON Save As and
  QPDF, Poppler and PDF.js validation. Chrome PDFium edits persisted and
  were re-edited in PDFNeko. Follow the
  [validation record](docs/DEV_13_VALIDATION.md) for remaining acceptance.

## DEV-13 — 2026-12-13 JST

- Verified the DEV-12B Main checkpoint, created `dev/dev-13-acroforms` and
  removed 4.56 GB of two reproducible Cargo Release profiles.
- Added bounded AcroForm discovery, form editing through shared history,
  standard appearances, local JSON exchange, and selective flattening.
  Browser and PDF round-trip evidence is in [DEV-13 validation](docs/DEV_13_VALIDATION.md).
- Consult the [storage audit and benchmarks](docs/DEV_13_BENCHMARK.md) and
  [compatibility matrix](docs/PDF_FORM_COMPATIBILITY.md) before delivery.
- Passed the final `pnpm check:all` with 319 TypeScript, 18 Rust and 137
  Browser E2E tests, and ran the latest bundled-assets Windows WebView2
  workflow. All 64 new control identities have combined direct execution
  evidence. The delivery gate stays open for structural form remapping,
  external-reader editing and normal-rate UI performance.
- Completed two scoped Cargo cleanups and rebuilt the active application.
  See `.dev/logs/dev13-latest-check-all.log` and the final storage inventory.
  No DEV-13 push or PR was made.

## DEV-12B — 2026-12-13 JST

- Confirmed clean local and remote Main at `5e84523` and measured
  28,206,665,620 logical project bytes at startup, with zero VM bytes.
- Reproduced cramped narrow commands with the 100-page synthetic fixture.
  Saved the exact DEV-12A Web build and recaptured 27 comparison scenes.
- Added a labeled workspace control for open documents on narrow screens,
  immediate pressed feedback, a fixed-size busy glyph and deferred rail work.
- The first browser pass caught the workspace control switching back to the
  desktop representation in narrow PDF-to-images mode. The same compact
  control now stays visible across both open-document modes.
- The corrected capture associated 177 active rendered variants with actions.
  Of the historical 118 unlinked rows, 116 gained a trace association and two
  represented inaccessible descendants of collapsed disclosures.
- A bounded thumbnail reuse interval improved rapid rail reversals. A separate
  resize batching trial increased the throttled tail and was dropped. The
  recorded legacy p95 and signature CPU remain performance limitations.
- Frozen install and the local delivery gate passed with 313 TypeScript,
  18 Rust and 129 Browser tests. The scoped Windows bundled build and actual
  WebView2 workflows, independent PDF checks and advisory audits passed.

## DEV-12A — 2026-12-12 JST

- Verified merged DEV-12 and captured the Web and Windows baseline from clean Main.
- Grouped the shared controls and added keyboard focus handling, responsive
  disclosures and resizable docks.
- Preserved zoom anchors, retained the active raster during repaint and
  coalesced on-page drag previews.
- Passed the full local gate with 313 TypeScript, 18 Rust and 121 browser tests
  and two benchmark suites. Ran actual Windows native editing, composition,
  conversion and file save checks. See the [validation](docs/DEV_12A_VALIDATION.md)
  and [performance record](docs/DEV_12A_BENCHMARK.md).
- Addressed the first hosted run's viewport races and native Undo label
  matching. Added a regression for reaching the document end during a dock
  resize. The final local gate and native smoke passed again.
- Stabilized the hosted narrow-layout screenshots by waiting for hydration
  and a paint opportunity before capturing the fixed viewport.

## DEV-12 — 2026-12-12 JST

- Confirmed Main and started the dedicated branch from `47f0ccc`.
- Reused the shared editor, managed output records, ink curves, font and image
  engines for visual signatures. Added explicit IndexedDB library operations.
- Exercised real detached CMS, changed bytes, malformed coverage, a certified
  PDF and an incrementally signed two-signature fixture. Existing editing
  protections remain active. Independent fixture verification used .NET.
- Windows native pickers, offline Save As and read-only certified PDF inspection
  passed. The 1/100/1,000-page benchmarks verified reusable stamp resources and
  runtime cleanup. See [validation](docs/DEV_12_VALIDATION.md) and
  [measurements](docs/DEV_12_BENCHMARK.md).
- Passed `pnpm check:all` with 311 TypeScript, 18 Rust and 115 browser tests.
  GitHub Actions and the delivery PR track the hosted checks and merge decision.

## DEV-11 — 2026-12-12 JST

- Verified DEV-10 Main and created the dedicated DEV-11 branch.
- Connected decoration groups and the existing image and font engines with
  shared history, on-page preview and local PDF Save As.
- Passed the local gate with 307 TypeScript, 18 Rust and 111 E2E tests. Real
  Windows Open and Save As passed with both synthetic and Cairo PDFs.
- Recorded [independent-reader results](docs/DEV_11_VALIDATION.md) and
  [1/100/1,000-page measurements](docs/DEV_11_BENCHMARK.md). The exact-head PR
  and Main checks record GitHub delivery.

## DEV-10 — 2026-12-12 JST

- Verified Main and started the dedicated branch from `d3c2f48`.
- Connected standard navigation PDF objects with shared local history and Save As.
- Passed the complete local gate with 302 TypeScript, 18 Rust and 108 E2E tests.
  Windows native Save As and reopen passed with both synthetic and Cairo PDFs.
- Recorded the 1/100/1,000-page benchmarks, compatibility scope and independent
  verification in [DEV-10 validation](docs/DEV_10_VALIDATION.md).

## DEV-09 — 2026-12-12 JST

- Confirmed the live Main SHA and Beta 2 tag. Fast-forwarded local Main and created
  `dev/dev-09-annotations-ink` in the existing checkout.
- Added bounded annotation parsing, selection geometry and pointer-captured ink. The
  shared page editor records committed annotation changes in existing Undo/Redo.
- Added an annotation-only export that keeps original page and object references, and
  passed PDF reparse, qpdf, Poppler and PDF.js validation on mixed and rotated output.
- The Windows Tauri debug build and native reopen verified the image-picker regression,
  annotation serialization, native Save As and language switching. Fixed the upright
  assumption in markup measurement after the four-rotation CJK test exposed it.
  All five focused browser workflows passed after the fix.
- Passed `pnpm check:all` with 296 TypeScript, 17 Rust and 106 browser tests. Verified
  the final bundled Windows app with the checked-in native picker, local-only proxy
  settings and independent PDF checks. The viewer and annotation benchmarks passed.
- The delivery PR and GitHub Actions retain the exact branch and Main gate results.
  See [DEV-09 validation](docs/DEV_09_VALIDATION.md) for acceptance and compatibility limits.

## Windows Desktop BETA-02

### Release acceptance and Windows development storage

- Rechecked the exact image-correction package and recorded Windows 10 native editing,
  lifecycle, independent PDF and Defender results. The retained candidate and source SHA
  are documented in [BETA-02 validation](docs/WINDOWS_BETA_HARDENING.md).
- Reused workspace caches and the existing tool installations. Windows development now uses
  the discovered Git root and manages session data and artifacts under ignored `.dev`.
  The completed-session cleanup and measurement commands are documented in
  [Windows development](docs/WINDOWS_DEVELOPMENT.md).
- On 2026-12-10 JST the owner approved public distribution limited to the verified
  Windows 10 Pro x64 host with existing WebView2 Evergreen. Windows 11 x64, Arm64,
  4/8 GiB, extended low-end use and clean offline setup without WebView2 move to
  compatibility follow-up. The LTSC trial failed activation and the Windows 11 IoT
  download failed Microsoft's published SHA-256 comparison. Preserve that evidence.
- Rechecked the 325,624,450-byte installer from `a1a5287` and its SHA-256. Subsequent
  storage, CI, browser test and documentation changes preserve the packaged inputs.
  The build helper validates checkout-relative paths and moves the completed installer.
  Publish after exact-head Push and PR checks, applicable GitHub rules, merge and Main checks.
- A hosted 390 px workspace test reported a scroll timeout after reopening the inspector
  and passed on retry. The browser test now waits for the resized viewport and virtual
  scroll height to settle before the scroll action. Existing page number and visible
  page assertions remain in the test.

### Image insertion correction — 2026-12-09 JST

- Reproduced the early page-click no-op against the published beta.1 NSIS install. The native
  chooser and read returned the expected PNG. A delayed Worker asset made the race deterministic.
- Reproduced the independent native JPEG rejection before decode using a 1.62 MiB image and
  separated the image job's device budget from the bounded per-request PDF read allowance.
- Replaced staged image placement with one commit at the center of the captured logical page.
  Added three-locale preparation and error messages and preserved the existing image asset pipeline.
- Passed 18 focused browser tests, including the delayed import, page navigation during decode,
  cancellation, retry, virtual scroll, geometry, resize, Undo/Redo and output checks.
- Updated the two audited dependency families and passed the existing npm and RustSec gates
  with their remaining warnings reported. The full locked source and exact package gates follow.

- Built the exact clean `41a6b24` installers. The offline installer retained the Microsoft
  standalone runtime hash. The online trial passed lifecycle checks with Evergreen present.
- Passed installed Windows 10 mixed PNG/JPEG/WebP, shape, CJK text and shared history
  workflows with QPDF, Poppler and PDF.js output verification.
- Passed `pnpm check:all` on repeat with 283 TypeScript, 17 Rust and 100 browser tests.
  The first run saw a text-preview timeout and eight traced focused repeats passed.
- Recorded the native 1/100/500/1000-page resource comparisons, a scoped 150% DPI layout
  simulation and Defender checks on the exact installers. Clean LTSC testing is pending.
- Confirmed the published beta.1 hash, extracted its solid NSIS stream and kept its resources
  and Windows delivery record intact.
- Tested binary Save As and Tauri's bounded JSON fallback. The paired installed-app 100-page
  trial completed 38 native chunk writes, reopened both outputs and produced the same digest.
- Updated the locked cookie patch after RustSec reported RUSTSEC-2026-0594. The subsequent
  audit retains the existing informational advisories.
- Preserved two guest runs that stopped inside Windows Setup before app execution. Created
  a fresh Windows LTSC Audit Mode base under E for the clean-runtime tests.
- Completed the new base's graceful shutdown. Its 4 and 8 GiB overlays reached the
  Windows boot sequence but shut down before either produced an installer result. The
  offline overlay displayed the expired Windows evaluation watermark. Preserved the
  disks and started a separate standard Windows activation probe to establish whether
  this evaluation can be used for a clean offline test.

## Windows Desktop Beta

- Fast-forwarded local `main` to the DEV-08 merge before creating `dev/windows-desktop-beta`.
- Built a per-user x64 installer with the existing brand mark, multilingual setup, Microsoft
  WebView2 offline media, Visual C++ files and third-party notices.
- Validated the Windows source suite and installation lifecycle on E. The installed viewer
  exercised 100-page mixed editing and 500- and 1,000-page scrolling. Independent output checks
  confirmed PNG/JPEG/WebP resources, vector paths, multilingual text and original page streams.
- The clean candidate from `443732a` passed local install, removal with the edited PDF
  preserved, reinstall and app relaunch. Hosted Windows Push CI verified Start menu
  registration and cleanup. Foundation Push CI passed for the packaging commit.
- A Windows run during VM setup exposed a race between text resize reflow and Undo.
  Pending text edits now gate shared history and saves until the reflow commits. A
  deterministic E2E test holds and resumes the layout Worker to verify the transaction.
  The focused text and Merge tests passed five runs each after the fix.
- The clean release candidate `9cf4bf4` passed the full Windows source gate and the installed
  Windows lifecycle, mixed edit, Save As, independent reopen and large-document checks.
  The exact candidate and verification reports are retained on E. Follow the Beta PR,
  Actions and prerelease for delivery status.
- See [Windows Desktop Beta](docs/WINDOWS_BETA.md) and the [release checklist](RELEASE_CHECKLIST.md)
  for the current evidence, release checks and remaining environment coverage.

## DEV-08 Windows continuation — 2026-11-22 and 2026-11-23 JST

- Recovered the Windows source changes and passed format plus 28 focused integration tests before
  backing them up to the existing DEV branch at `dbb5c0d`. The first full run then exposed a
  narrow JA/KO crop-dialog overflow from toolbar wrapping rules. The underlying CSS was corrected.
- Native Save As and reopening passed with user-assisted Windows pickers. QPDF, Poppler and PDF.js
  validated the second mixed output with three new vector rectangles, an existing transparent image
  and Japanese, Korean and English text. All 100 original streams and page boxes survived.
- Rust advisory fixes are scoped to `url`, its required `form_urlencoded` update and Tokio.
  See [dependency decisions](docs/DEPENDENCIES.md) for the remaining informational findings and
  npm reachability review. E-drive setup and evidence locations are documented.
- Hosted failure 45035142128 and its retry matched the original local JA/KO dialog overflow.
  A separate inspector-resize scroll race was corrected and passed 35 focused checks followed by
  the full Windows gate. The final native run passed on the rebuilt WebView2 application.
  Use the final-head Push, PR and Main runs for delivery status.

## DEV-08 workspace recovery — 2026-10-28 JST

This execution workspace differs from the prior session: the prior uncommitted DEV-08 edits,
local DEV07 stash and `/workspace/.toolchains/dev08-*` logs were not present. We did not delete
or reset them. The only recoverable DEV-08 checkpoint is remote branch
`dev/dev-08-image-shape-editor` at `cb7927d189f4926244fde9d00cd2e10308957c45`, based on
main `70b25c78fa0a668ffbbb5ab9da1193ff6966551d`; push CI 40183801297 passed for that
checkpoint only. No DEV-08 PR exists. Earlier local validation claims below cannot be repeated
from their missing logs; re-run and preserve new evidence before acceptance. The working tree
contains new recovery fixes and tests; inspect `git status` before continuing. Current work is
in progress: native image picker, image metadata safety, object selection and draft recovery,
independent PDF validation and memory-lifetime review. Full performance, browser/native,
security and final exact-head Push/PR CI gates remain open; do not merge yet. Actual Windows
GUI is unavailable in this Linux environment. Next: finish current focused fixes, run typecheck,
lint, focused TS and browser tests, followed by all required gates and documented benchmarks.

## DEV-08 — IN PROGRESS (2026-10-25 JST)

Branch dev/dev-08-image-shape-editor, base main70b25c78fa0a668ffbbb5ab9da1193ff6966551d.
DEV07 PR20/main CI40178090714 PASS, preserved; no prior DEV08 branch/PR/work at recovery.
Actual environment Linux: Node24.19.0/pnpm11.19.0/Rust1.94.0, CI Chromium153 and system Chromium154.
This is not Windows/WebView2. No environment initialization error; old DEV07 stash retained.

Implemented first shared slice: graphic objects + immutable image assets + mixed order, existing
PageEditor history/resize clips, PNG/JPEG/WebP local Worker admission, JPEG metadata removal without
DCT recompression, PNG metadata filtering/alpha, ICC output, vector rectangle/ellipse/line/arrows,
shared text/graphic selection/drag/resize/nudge/Inspector, endpoints/order/rotate/aspect/drafts.
Preview Blob URL sharing and bounded asset/preview budgets are being reviewed; no full PDF per drag.

Evidence: focused output/history5 + existing text-output12 PASS; full TS268/typecheck/lint/boundaries
and both production builds PASS before the last small preview ownership/budget correction. Four new
real-browser mixed/shape/JPEG/WebP save/reopen cases PASS, existing text10 passed during initial run.
Initial browser run2 failures exposed placement interception by existing objects; explicit tool-entry
placement priority corrected it. A second case needed reselecting a restored object after Undo;
no assertion was removed and no failed execution is counted as passing. Logs dev08-* in .toolchains.

NOT DONE: final coordinate/cross-renderer pixel/order/alpha proof; asset adversarial/error/cancel/retry/
close coverage; graphic pointer endpoint/resize and page operations matrix; JA/EN/KO/narrow/forced colors;
resource/1/100/500/1000-page matched benchmarks; full historical gates/E2E/native/security/dependency
review; final docs/requirements audit and Git delivery. No DEV08 PR/merge claim.

Next: finish focused edge/output/UI validation and self-review of asset lifetime/admission, then full
check:all/native/offline/benchmark/security; preserve verified checkpoints by normal commit/push.
Never discard current work or replay the older DEV07 stash. No future DEV/installer/updater/release.

## DEV-07 final hosted acceptance — 2026-10-25 JST

Implementation and required source validation DONE. Verified source
`42924e52aefb122206d354f6f856e3b045dae0d2` equals remote PR #20 head.
Push [39923962459](https://github.com/Raccoon26/Project-PDF/actions/runs/39923962459) and
PR [39923971350](https://github.com/Raccoon26/Project-PDF/actions/runs/39923971350) both passed on
attempt1:263 TypeScript /16 Rust /83 Browser, both production builds and bundled native build.
All four full job logs inspected: no failure/retry/flaky, Node20 warning or DEP0169. The visible pnpm
legacy-layout auto-repair notice and reviewed RustSec INFO findings remain classified in CI recovery.
PR is conflict-free with no requested review and main reports protected:false; no protection changed.

The prior cloud draft at9f7fb4b was preserved in Git stash and an external patch before a normal
fast-forward to the newer verified remote work. It is superseded by the committed stream/job/search
fixes, not silently discarded or applied over newer work. No feature was reimplemented.

This documentation checkpoint changes no product behavior. Final documentation-head Push+PR checks
must complete before the authorized Merge Commit; verify main/two parents/post-merge CI and retain
DEV branch. Current merge SHA/state is authoritative in [PR #20](https://github.com/Raccoon26/Project-PDF/pull/20)
and Git, rather than a predicted hash. No next DEV/installer/updater/release is started.

## DEV-07 final recovery checkpoint — 2026-10-23 JST (IN PROGRESS delivery)

Source2631b5ee11d7b6d657b542f5410968d1d271210e is pushed/remote verified. Push39920523885 and
PR39920528983 pass263 TS /16 Rust /82 Browser and all builds, no retry/flaky results. Full job logs
confirm Node20/DEP0169 gone, caches restored; pnpm's own legacy-layout notice remains visible.
The new readiness regression makes the final suite83: fresh local runs83/83 twice, core12,
post-edit10 and staged-readiness10 all pass without failures/retries/flakes. Final actual-output and
conservative4x CPU/repeated-cleanup benchmarks3 also pass. Current logs: dev07-final-83-browser-{1,2},
final-core-12, final-resource-benchmarks, resumed-source-263, resumed-post-edit-10, ready-stages-10
(all .log with dev07- prefix). No Playwright/native server is intentionally retained.

Compared original push/PR logs, traced legacy pnpm8 registry-auth url.parse, replaced the action with
Node24 v6.0.10@0977fd99725f1db4007ccb2928dbb4e90d06cc86, fixed PDF.js Error cancellation/acknowledgement
and owned-operation drain/admission. Keyboard focus/readiness, Windows LF/CRLF, page-local highlights,
progress budgets and independent render/edit-inspection readiness now have actual regressions.
No blanket exception suppression, fixed sleep, original timeout/assertion reduction or dependency sweep.

All failed experiments and superseded counts remain in docs/DEV_07_CI_RECOVERY.md. Security audit:
no npm vulnerabilities; RustSec no vulnerability entries/two reviewed INFO findings. Windows native
compile is environment-blocked; native GUI/WebView2/physical IME/manual screen reader stay unverified.
Earlier Linux92 GUI checks are historical. Next: final diff/checkpoint/push,83-case exact-head Push+PR
jobs/log/annotation audit, conditional merge commit, main SHA/CI verification and retained DEV branch.
DEV08/installers are not authorized by milestone completion.

Allowed states: NOT STARTED, IN PROGRESS, BLOCKED, DONE.

| DEV    | State       | Scope                                                                            |
| ------ | ----------- | -------------------------------------------------------------------------------- |
| DEV-00 | DONE        | Foundation, validation and tested Git checkpoint                                 |
| DEV-01 | DONE        | Local file pipeline and virtualized Viewer                                       |
| DEV-02 | DONE        | Page management, bounded undo and local export                                   |
| DEV-03 | DONE        | Merge/Split and compatibility Phase1                                             |
| DEV-04 | DONE        | Crop/Resize/blank and geometry; merged PR #9                                     |
| DEV-05 | DONE        | Image conversion/design/adaptive safeguards; merged PR #10                       |
| DEV-06 | DONE        | Text/copy/search/navigation/calibrated zoom; merged PR #11                       |
| DEV-07 | IN PROGRESS | Text insertion/editing/fonts; local acceptance complete, GitHub delivery pending |

DONE here records implementation and validation. Actual merge/main status is authoritative in the
linked PR and Git; final-head checks are mandatory before delivery. DEV-07 local acceptance is complete; hosted delivery is pending. No installer started.

## DEV-05 final hosted validation — 2026-10-13 JST

Implementation and validation DONE. Source 452cc1ecb5a0bf862bf81278cf272651bfc61961; pushed docs
checkpoint 0cb5a77c42aef3187e322204116078cd9e2a9022, remote SHA verified. PR #10 is mergeable/CLEAN.
Hosted push run 38320125968 and PR run 38320169097 both PASS Web/shared and Rust/Desktop;
PR browser result **53 passed, 0 failed/flaky**. First-head 56f40f5 failures are resolved without
weakening checks. Local 227 TS / 16 Rust / 53 browser, native builds, 69 offline GUI checks, audit
and five real workload benchmarks PASS. The final commit after this entry changes documentation only.
Next delivery action: verify final doc HEAD CI/remote, merge PR #10 using merge commit with matching
head, verify main ancestry/merge SHA and retain DEV branch. No implementation blocker remains.
Windows/physical low-RAM/HiDPI release checks are explicitly unverified. At this historical DEV-05 checkpoint DEV-06 was not yet authorized; the subsequent DEV-06 request supersedes this.

## DEV-05 final validation — 2026-10-13 JST

Branch `dev/dev-05-image-conversion-design`; pushed/verified checkpoint 56f40f5. Main still 15ff40d.
Current corrective work is preserved in Git diff: hydration guard, original-size landscape, drag/viewer
regression corrections, extra drop/password/quality/alpha/HiDPI tests, native cancel/close checks and
full docs/evidence. Latest full gate PASS 227 TS / 16 Rust / 53 browser; both production builds and
bundled native build PASS. Frozen install/advisory audit PASS. Matched before(4)/after(5) workloads PASS.
Final rebuilt native rerun passed all 69 checks; raw reports are preserved in docs/validation. Hosted first checkpoint
CI failed 2 + 1 flaky browser cases; causes/fixes are detailed in DEV_05_VALIDATION.md. No assertion disabled.
Next: inspect final native log, preserve reports, commit/push corrections/docs, verify remote SHA,
create/find PR, wait exact-head CI, then conditional merge commit. Actual Windows release checks remain
unverified. Follow-up policy now in AGENTS/master/request/release docs; DEV-06 was not yet authorized at that historical checkpoint; it is implemented under the later request.

## DEV-05 recovery — 2026-10-13 JST

Preserved the uncommitted implementation after interruption. Fixed partial intake rollback,
native image-workspace close guard and dirty-document-preserving Viewer/image-export navigation.
Added actual RGB ICC/color, cropped/rotated/UserUnit output and localized narrow UI tests.
Last successful checks: 226 TS; lint/boundary/typecheck; 10 conversion and 3 design E2E.
Corrected benchmark harness to use local paths; ordinary/CPU-throttled repeated conversion passed.
No source data is uploaded. Actual Windows GUI unavailable, not claimed passed.
Working tree includes image engine/contracts, native I/O, UI/performance, fixtures/tests and docs.
Next: final screenshots, full gate/native/benchmarks/security/docs, verified checkpoint and delivery.
Use Git for current HEAD/remote; preserved main baseline is 15ff40d. No reset/rebase/force push.

## DEV-00 log — 2026-10-06

- Audited clean README-only repository at `a69fbff`, branch `work`; created `dev/dev-00-foundation`.
- Established pnpm/Turbo, static Astro/React Web, Vite/React Tauri 2 Desktop and isolated shared packages.
- Added pure local PDF/job contracts and Rust domain; kept ads/updater separate and unimplemented providers explicit.
- Added ja/en/ko resources, locale preference/detection, configurable origins and static SEO/CSP output.
- Prepared Rust 1.94.0 and signed Debian GTK/WebKit dependencies outside repository; resolved native linking.
- Added all master/status/architecture/agent/release/resume/testing/coverage documents and CI.
- Fixed issues found by actual compilation/tests; see `docs/VALIDATION.md` for diagnosis and evidence.
- Passed format, lint/boundaries, strict types, 40 Vitest tests, both builds, Rust fmt/clippy/check and 3 Rust tests.
- Passed 6 browser tests, policy microbenchmark, native Tauri executable build and JavaScript advisory audit.
- Executed README dev commands; confirmed translated pages, manual language changes and `.env`/explicit origin override.
- Reviewed historical requirements R00–R27 and future scope. No PDF engine, real ads/updater or mobile implementation added.
- Saved tested cloud installation/start instructions as an unpublished draft; future processes must restart.
- Final staged diff/secret/artifact review passed; source checkpoint `c723fa6` created after the full green gate.
- Normal push to `origin/dev/dev-00-foundation` succeeded; remote SHA matched the source checkpoint.
- DEV-00 marked DONE only after successful checks and checkpoint. Final documentation records delivery/DEV-01 handoff.

## Historical DEV-01 completed handoff

DEV-01 **DONE** on `dev/dev-01-pdf-viewer`. Verified source checkpoint:
`2d2b65ce0663c8591c1496ea463c54da66ed9706`, pushed to origin and remote SHA matched.
Final documentation checkpoint follows it; Git log is authoritative for that hash.
All required local gates passed: 78 TS / 5 Rust / 12 browser tests, both frontend builds,
real native executable and actual Linux GUI in an external-network-disabled namespace.
Final benchmark and evidence are in docs/VIEWER_BENCHMARK.md and docs/DEV_01_VALIDATION.md.
No unfinished DEV-01 implementation or failing required check. No owned development/test server remains.
Next: audit Git/docs normally and start only the next agreed DEV-02 scope. Preserve the completed viewer.
Cloud startup instructions now select the available Chromium; saved environment draft is not yet published.

The logs below are historical milestones; the latest DEV-02 entry supersedes earlier handoffs.

## DEV-01 log — 2026-10-07

- Read full user request and all required architecture/handoff documents.
- Verified local/remote foundation at f20596c, c723fa6 exists, main remains a69fbff.
- Created dev/dev-01-pdf-viewer directly from verified foundation; no history/main changes.
- Baseline frozen install, pnpm check:all (40 TS / 3 Rust / 6 browser), native Tauri build all passed.
- Implemented additive viewer contracts, bounded range source/scheduler, layout/controller and PDF.js Worker adapter.
- Resume audit preserved partial code; 75 unit tests passed. UI/native input/real PDF validation remain.
- Last known-good commit f20596c. Typecheck/full build pending for DEV-01; do not infer completion.

### Viewer integration checkpoint — 2026-10-07

- Shared controls, virtualized pages/thumbnails, password dialog, ja/en/ko and Web/native inputs implemented.
- Fixed zoom-context regression found by actual Worker E2E; 11 browser tests passed.
- Native read-only grant checks compile and debug executable built. Native WebKit GUI is running under Xvfb
  for real picker validation (environment requires a read-only path overlay for user-space WebKit helpers).
- Added watchdog regression and opt-in browser benchmark; latest full gate and benchmark pending.
- Next: finish native GUI/offline evidence, performance run, component/security regression additions,
  docs/coverage audit, full check:all and native rebuild, then checkpoint/push. Do not mark DONE yet.

### Re-audit and validation — 2026-10-07

- Re-read status/diff/branch/HEAD/log/master/architecture/AGENTS after the user's resume instruction.
- Kept existing implementation; fixed useful-thumbnail cancellation and initial render priority ordering.
- Added watchdog/StrictMode/same-fit regressions; full gate passed: 78 TS, 5 Rust, 12 browser tests.
- Native packaged Tauri/WebKit passed real picker, IPC/render/navigation/multilingual/password/close tests
  in a loopback-only namespace with an empty route table (no external network).
- No DEV-01 commit yet. Pending: final performance report, dev-start evidence, documentation audit and checkpoints.
- PDFNeko direction is future work; no wholesale viewer redesign or unsupported invented design requirements.

### Final verification before source checkpoint — 2026-10-07

- Final `pnpm check:all` passed: format/lint/types, 78 TS tests, 5 Rust tests, 12 browser tests,
  Web/Desktop builds and native Rust checks. Native executable rebuilt with the final assets.
- Verified dev-mode real Worker/multilingual rendering; stopped owned development servers.
- Final benchmark passed; first 1000-page display 382.3ms on this runner; raw aggregate and fixture
  hashes retained in docs/benchmarks/dev-01-baseline.json. Read caveats before comparing hardware.
- Historical requirements/security/local-only boundaries and all requested DEV-01 groups reviewed.
- No large build artifact, credential or customer PDF belongs in the source checkpoint. Small synthetic
  encrypted fixture and licensed font subset are intentional test sources; auto-generated Tauri command
  permission declarations are small required ACL inputs. Compiled/generated corpus assets are ignored.
- Documentation is prepared. Remaining: source commit, final DONE handoff commit, normal push and clean-tree verification.

### DEV-01 completion

- Source checkpoint `2d2b65c` created after the full green gate, final native build and staged review.
- Normal push to `origin/dev/dev-01-pdf-viewer` succeeded; remote source SHA matched. Main remains `a69fbff`.
- DEV-01 changed to DONE only after the tested checkpoint existed. This final documentation commit records
  verified completion, limitations, PDFNeko follow-up and DEV-02 readiness. Final remote/clean-tree check follows.

## DEV-02 log — 2026-10-07

- Audited clean DEV-01 HEAD `5e59bcd261313b737c30e53ca2a0693749d28688`, both required commits, remote and all required documents.
- Re-ran baseline: 78 TS / 5 Rust / 12 browser tests, Web/Desktop frontend builds, native Tauri build PASS.
- Created `dev/dev-02-page-management` from that exact HEAD; main/history unchanged.
- Scope is the user's DEV-02 sections 0–40: actual local page management and export, bounded undo, dirty protection, preservation gates, native offline parity, JA/EN/KO UX, security/performance and historical regression audit.
- Next: implement pure page model/contracts and isolated export adapter, then shared UI/native Save As.
- DEV-02 checks not run yet; no DEV-02 completion claim. Last verified checkpoint remains `5e59bcd`.

## DEV-02 resume audit — 2026-10-08 JST

- Branch `dev/dev-02-page-management`; HEAD `5e59bcd261313b737c30e53ca2a0693749d28688`.
  Remote DEV-01 matches; no remote DEV-02 yet. Work is uncommitted, retained and audited.
- A: pure logical model selection/range/reorder/delete/rotate/duplicate/history/dirty/name tests passed.
  Resume gates: 87 TS, strict typecheck, clippy, 8 Rust tests. DEV-01 full baseline was green before changes.
- B: Worker adapter and native output grants now have real preservation/no-clobber tests; latest TS suite 98 PASS.
  Fixed empty annotation-array rejection and early encrypted-object-stream error classification.
- C: shared management controller, toolbar, selection/DnD, unsaved modal and browser/native output adapters
  added to existing viewer. Integration/browser/native checks pending; do not assume production behavior.
- D: expanded fixtures, E2E export/reopen, native offline Save As, stress/resources, security/historical audit,
  documentation finalization and all final gates, commit/push/clean tree remain.
- Intermediate filename sanitization lint/types failure corrected; latest rerun is in progress.
- Key files: packages/viewer/src/{editor,management,controller}.ts, packages/mutation/src/_,
  packages/ui/src/viewer/_, apps/desktop/src/{native-output,main}.tsx/ts, src-tauri/src/output.rs.
- Next exact step: inspect /workspace/.cache/dev02-ui-{types,lint,build}.log, restore any failures;
  run current real adapter tests and browser regression; then add focused page-management E2E.
- Current environment: activate /workspace/.toolchains/activate.sh; no owned persistent server required.
  Four DEV-02 docs now exist as explicit work-in-progress, benchmarks not yet measured. No DONE claim.

## DEV-02 second interruption recovery — 2026-10-08 JST

- Current branch `dev/dev-02-page-management`; HEAD `5e59bcd261313b737c30e53ca2a0693749d28688`.
  Git status: modified tracked sources/docs plus new mutation/editor/output/test/docs files; none discarded.
  No DEV-02 commit or remote branch. Origin DEV-01 still matches; main unchanged.
- Read all required docs, detailed changed UI/controller/native code and current log files. Reconciled
  outdated handoff claims into docs/DEV_02_VALIDATION.md with each requested item classified A–E.
- Verified records: latest pnpm check passed 108 TS + format/lint/types + Web/Desktop builds;
  six page-management browser cases pass; original viewer regression passes; both benchmarks pass;
  actual Linux loopback-only edit/extract/native Save As/qpdf/original protection/reopen passed.
- E/B: last extended native run failed with WebDriver connection reset before OS window-close assertion.
  Do not call the new native-close test passed. No demonstrated app-close regression yet; investigate.
- C: benchmark report and status/progress/historical coverage still need final synchronization/retained results.
  D: final checkpoint commits, remote push/SHA, clean tree. No missing page operation is being reimplemented.
- New current reruns: /workspace/.cache/dev02-resume3-{tests,types,rust}.log and native-build.log.
- Exact next step: read rerun results; run freshly built native tests in existing offline namespace harness,
  diagnose any disconnect; then visual/coverage review and final validation/Git delivery.
- Relevant implementation: packages/viewer/src/{editor,management,controller}.ts, packages/mutation/src/_,
  packages/ui/src/viewer/_, apps/desktop/src/native-output.ts, src-tauri/src/output.rs.
- Current incomplete evidence: tests/native/page_management.py OS close/exact output order extension;
  docs/PAGE_MANAGEMENT_BENCHMARK.md final results. Latest native failure log: dev02-native-offline.log.

## DEV-02 final verification / source checkpoint preparation — 2026-10-08 JST

- Branch dev/dev-02-page-management; HEAD still 5e59bcd261313b737c30e53ca2a0693749d28688.
  Work remains uncommitted; no original changes discarded, no main/history rewrite.
- All requested page operations, guards, isolated real export and Web/native parity are implemented
  and tested. No partial/unimplemented DEV-02 functional operation or product regression remains.
- New edge regressions: suffix deletion, base negative/multi-turn rotations, combined undo/redo
  memory bound, retained drag source while virtual scrolling. 110 TS / 9 Rust / 18 browser PASS.
- Frozen install, format/lint/types, Web/Desktop production builds, Rust checks and native Tauri
  bundled executable PASS. Audit reports no known JS vulnerabilities. Current native build is final.
- Both actual Linux offline GUI suites PASS, including exact output order/count/rotation, native
  Save As/extract/qpdf/reopen/original preservation, password, OS window-close cancel and dirty close.
  Test proxy connection resets resolved by direct WebKit backend transport; no application-security change.
- Both real benchmarks PASS; retained docs/benchmarks/dev-02-* reports and synthetic fixture hashes.
  1000-page edit-ready 851.7ms/export1132.4ms; not a scan-heavy capacity claim. Visual review completed.
- Required docs and historical coverage updated; preservation/platform/resource limits explicit.
- Exact next step: format final docs, rerun assembled check:all, inspect staged diff/artifacts/secrets,
  create tested source checkpoint, normal push/remote verification, then DONE documentation checkpoint.
  Relevant files: docs/DEV_02_VALIDATION.md, PROJECT_STATUS.md, DEV_PROGRESS.md and staged DEV-02 sources.
- Last failed gate was only port4321 occupied by our screenshot server; stopped it and reran browser
  suite successfully. No failing product test remains. No owned persistent server is required.
- Native reports retained in docs/validation; harness /workspace/.cache/dev02-offline-run.sh is tested.
  Current native tests also document the optional direct backend flag in docs/NATIVE_TESTING.md.

## DEV-02 completion — 2026-10-08 JST

- Source checkpoint `3875a1be80815fd105209b3bf733732ad7797e3b` created after final
  `pnpm check:all` PASS: 110 TS / 9 Rust / 18 browser tests, format/lint/types/both builds/Rust checks.
- Final bundled native Tauri build and both real Linux offline GUI suites PASS; two benchmark suites PASS.
  All A–E audit functional rows are now A; no partial/unimplemented DEV-02 core item or unresolved blocker.
- Reviewed all 72 staged files, diff whitespace, generated artifacts and secret patterns. Only source,
  small ACL declarations, tests, docs and non-sensitive aggregate evidence committed; no generated PDFs/builds.
- Normal push to origin/dev/dev-02-page-management succeeded; remote SHA matched the source checkpoint.
  Working tree was clean. Main remains a69fbff and DEV-01 history is unchanged.
- DEV-02 is DONE after all required implementation/verification/source-delivery conditions passed.
  This documentation handoff commit follows the source checkpoint; final push/remote/clean-tree check
  applies to its exact hash from Git log. No unfinished source edits or failed tests remain.
- PROJECT_STATUS and DEV_02_VALIDATION reflect actual implementation and explicit limits. See native,
  mutation and benchmark docs; Windows/macOS distribution and unsupported structures are not claimed supported.
- Reusable cloud start_skill saved with activation, regression, services and native/offline instructions;
  install_script retained. Draft save does not publish or prove fresh-task restoration.
- No owned server is required/running. Next: start the user's agreed DEV-03 after the standard audit;
  do not recreate DEV-02 selection/editor/export. Future feature scope needs its own request.

## DEV-03 start — 2026-10-08 JST

- Verified clean local/remote DEV-02 tip 4c1fe3a6c6fce1d907fa0a47f6d304e9f335b4f3 and source 3875a1be.
- Created dev/dev-03-merge-split from that exact tip; original instruction retained in docs/dev/DEV-03_REQUEST.md.
- Required docs and Git audit complete. Frozen install succeeded; full baseline and native build running.
- No DEV-03 feature implementation yet. Next: complete baseline incl native offline save regression, then additive composition model and compatibility adapters.
- Logs: /workspace/.cache/dev03-baseline-{install,all,native-build}.log; activate /workspace/.toolchains/activate.sh.

### DEV-03 baseline and first implementation slice — 2026-10-08 JST

- Baseline PASS: frozen install, full check:all (110 TS / 9 Rust / 18 browser), both frontend builds,
  native bundled Tauri build, actual Linux offline viewer + page-management GUI flows.
- Added independent composition contracts and pure source/page plan + strict Split parser/filename
  logic; 20 focused tests initially passed. Source/page reorder, duplicates, aggregate limits, overlap
  policy and Unicode naming are explicit. Existing single-document editor is unchanged.
- Implementing bounded PDF compatibility inspection: annotations/actions/catalog/named destinations,
  outlines/page labels, detailed forms/signature capability reasons. Not connected to export yet:
  DEV-02 preservation gates must stay until destination/annotation copy/remap is tested.
- First compatibility run exposed a missing class brace (no tests executed); corrected immediately,
  focused tests/types currently rerunning. Do not treat that initial run as evidence.
- Remaining: remapping/composition serializer + Worker/backpressure transport, Web ZIP/native folder
  transactions, shared Merge/Split UI/preview/i18n, full regression/native/performance/docs/Git delivery.
- Current HEAD 4c1fe3a; all DEV-03 edits uncommitted. Active files: pdf-core/{composition,compatibility},
  viewer/composition-plan, mutation/compatibility, integration/compatibility.test and DEV-03 docs.
- Next exact step: inspect dev03-compat-{test,types}.log, resolve failures, then implement output
  remapping/validation before enabling expanded capability in existing page export.

### DEV-03 first green foundation checkpoint — 2026-10-08 JST

- Current branch dev/dev-03-merge-split; checkpoint follows verified base 4c1fe3a.
- `pnpm check` PASS: 147 TS tests, format/lint/boundaries/strict types, Web/Desktop production builds.
  Baseline Rust9/browser18/native/offline PASS before additive changes; final DEV-03 regression still pending.
- New backend tests independently reopen composition via PDF.js: exact equal-sized-page text ordering,
  rotations, named/internal/URI links, duplicated annotation ownership, missing-target warnings,
  outline hierarchy and original page labels. Forms distinguish real normal appearances from missing ones.
- First-slice code remains additive: existing mutation backend/gate/UI have NOT been changed yet.
  No Merge/Split production UI or multiple-save workflow is claimed implemented.
- Next exact implementation: connect the tested serializer/inspector to mutation backend with typed
  reason/warning propagation; add composition Worker with sequential reads/output acknowledgments;
  then registry/controller, local ZIP/native folder targets and shared UI. Read PDF_COMPOSITION_ARCHITECTURE.
- Primary files: packages/pdf-core/src/{composition,compatibility}.ts,
  packages/viewer/src/composition-plan.ts, packages/mutation/src/{compatibility,composition-backend}.ts,
  tests/integration/{compatibility,composition}.test.ts. Latest gate: dev03-first-check.log.
- No current test/build failure. Earlier syntax/type-only-import/control-regex issues corrected.
  Remaining requirements listed in docs/DEV_03_VALIDATION.md; DEV-03 stays IN PROGRESS.

### DEV-03 resume audit / checkpoint preparation — 2026-10-08 JST

- Actual HEAD remains 4c1fe3a on dev/dev-03-merge-split: prior “checkpoint” heading described
  preparation, not an existing commit. Sixteen staged files preserved; unstaged diff empty.
- No DEV-03 upstream/remote branch yet. Remote DEV-02 = 4c1fe3a. Remote main now 32aac6f
  (external PR #1 merge); current ancestry is correct and retained.
- A–E requirement classification added to DEV_03_VALIDATION. No confirmed product regression.
- Last successful complete source check: 147 TS tests, lint/types/format and both frontend builds.
  Native/Rust/browser evidence remains baseline only. New workflow tests are unimplemented.
- Next: green foundation checkpoint + normal push, then composition Worker transport, runtime
  compatibility integration, controller/intake, batch save targets and UI. No owned servers running.

### DEV-03 runtime integration checkpoint preparation — 2026-10-08 JST

- Foundation commit b5a91a98fcaa576feb0c7045747abe9549747998 pushed normally; remote matched,
  working tree was clean at that checkpoint. Main/DEV-02 history untouched.
- Continued only unfinished items: new bounded composition Worker/session/transport, source-owning
  composition controller, and shared compatibility serializer wired to existing page management.
- Added detailed localized capability refusals and internal-link policy/warnings; no PDF bytes reach UI.
- New tests: nine actual-parser transport tests, ten controller transaction/ownership tests.
  Existing browser suite: 18 PASS with supported links/annotations saved/reopened and password regression.
- Working files: mutation composition-{protocol,session,worker,engine}, load-pdf/backend/worker;
  viewer composition-controller/management, pdf-core mutation contracts, i18n JA/EN/KO and PageTools;
  integration/browser regressions and status docs. No Rust source changes in this slice.
- Next: finish running check:all (dev03-runtime-check-all.log), inspect staged diff, checkpoint this
  integrated slice; implement real browser ZIP/native folder targets and multiple intake, then Merge/Split UI.
- No known failing test; DEV-03 IN PROGRESS. Native composition/offline/benchmarks and final docs pending.

- Runtime slice full gate finished: `pnpm check:all` PASS (164 TS / 9 Rust / 18 browser),
  format/lint/boundaries/types, Rust fmt/clippy/test/check and Web/Desktop production builds.
  Log: /workspace/.cache/dev03-runtime-check-all.log. No failing checks or owned servers remain.
  This is an intermediate checkpoint, not DEV-03 completion.

### DEV-03 recovered interruption — 2026-10-09 JST

- Branch dev/dev-03-merge-split; HEAD and actual remote both
  279cd538a47e352a138c72a77cc553cca4247ff1. Previous source foundation b5a91a9.
  Verified DEV-02 final 4c1fe3a is an ancestor; main remains external merge 32aac6f.
- Twenty tracked files modified plus new batch/output/UI/test/ACL files; nothing staged.
  All interrupted edits preserved. Remote tracking fetch mapping needs repair (no history rewrite).
- Implemented since HEAD: real Merge/Split shared UI, one-canvas preview/virtual page list,
  multiple native picker/drop, browser ZIP Worker, native staged folder outputs/no-clobber/partial-output
  error, JA/EN/KO and tool-switch dirty guards. These are not yet a completed DEV-03 checkpoint.
- Last checks: pnpm check 175 TS PASS (dev03-ui-check.log), Rust fmt/clippy/test/check 14 PASS
  (dev03-intake-rust.log), new composition browser suite 4 PASS (dev03-composition-browser.log),
  bundled Tauri native build PASS (dev03-native-build.log). Later UI fixes were built and the four
  browser tests rerun; final full gate remains required. No tests were disabled.
- E: actual offline native composition suite failed at tests/native/composition.py:71, waiting
  for Split success after folder selection. Earlier native multi-picker/Merge Save As/reopen
  assertions passed in that same incomplete run. Determine whether the folder chooser was
  actually accepted before modifying product logic. Log: dev03-offline-composition.log.
- A: backend preservation/content validation and checkpoint runtime tests; new Web Merge/Split
  focused scenarios and ZIP independent CRC/name/content tests passed.
- B: integrated UI/platform paths need final full regression, native offline acceptance, expanded
  cancellation/cleanup/DnD/locale/a11y cases and exact independent content mapping evidence.
- C: native offline test diagnosis, compatibility corpus coverage, full UX/security review and docs.
- D: DEV-03 performance/stress runner/results (2/10/50 files, 100/500/1000 pages), complete
  PDF_MERGE_SPLIT and MERGE_SPLIT_BENCHMARK docs, final requirements audit and delivery.
- Active file groups: apps/desktop native-source/native-batch/main, src-tauri batch/files/lib/build/ACL;
  packages/platform-browser batch-save/zip/save, pdf-core output-names; shared UI composition/*,
  AppShell/Viewer/styles, composition-controller dirty tracking, JA/EN/KO, fixture generator,
  tests/e2e/composition, integration/zip, native/composition and security boundaries.
- Next exact step: diagnose native folder selection in tests/native/composition.py, using
  /workspace/.cache/dev03-offline-run.sh (composition only) and screenshot/window evidence.
  Then checkpoint only when relevant gates are green; continue remaining scope without reimplementation.
- No known external blocker. Offline harness ended and cleaned owned Xvfb/driver processes.
  Status remains IN PROGRESS; no claim of offline Split success or DEV-03 DONE.

### DEV-03 recovered benchmark evidence — 2026-10-09 JST

- New real composition benchmark PASS: 2/10/50 files with 100/500/1000 pages, plus every-10/custom/
  per-page Split at 100/500/1000 pages, ZIP CRC/output reopen, bounded DOM, zero Workers after clear.
  Raw evidence preserved at docs/benchmarks/dev-03-composition.json and reviewed in MERGE_SPLIT_BENCHMARK.
  Do not recreate this benchmark. This changes performance/stress from D to A for these measured cases.
- Native folder automation still under diagnosis; screenshot proves GTK chooser remained open.
  Removing a trailing slash alone did not resolve it. Current test exits Recent mode before location
  entry and uses the Open mnemonic. Product save code is unchanged by this diagnosis.
- Remote tracking fetch mapping repaired additively; HEAD == upstream == actual remote 279cd53.
- Added accurate workflow/save/collision/limits documentation and durable historical product obligations.

### Native blocker resolved — 2026-10-09 JST

- Actual Linux offline composition GUI PASS (14 checks): multiple picker, source reorder, Merge
  Save As, exact output/qpdf and Viewer reopen; Split folder selection, five outputs, cleanup,
  collision refusal, originals unchanged and ungranted write rejection. Route table has no external route.
- Cause was GTK chooser automation staying in Recent mode. Alt+Home before location entry and
  Alt+O to confirm resolved it; no PDF/native-save product code workaround or weakened assertion.
- Evidence: docs/validation/dev-03-native-composition.json and dev03-offline-composition.log.
  E entry is resolved. Final full gate and all native regression suites run next.

### DEV-03 final acceptance gate — 2026-10-09 JST

- Preserved HEAD/remote 279cd538a47e352a138c72a77cc553cca4247ff1 on dev/dev-03-merge-split;
  verified 4c1fe3a ancestor and unchanged remote main 32aac6f. All workflow edits retained.
- Fixed final-suite native HTML drag test positioning: reveal both endpoints before pointer-down,
  avoiding outer-page auto-scroll changing screen coordinates. Exact output order/Undo assertions
  remain. Focused test PASS, then complete browser suite PASS; no Viewer rewrite or weakened check.
- Self review: retain the native drag source within the virtual page-list bound while scrolling;
  clamp the virtual range after source removal; clear/prune stale selections; one primary action;
  distinct local native save vs browser download feedback and localized folder chooser title.
- Added Office-like generated fixture and real UI Merge/Split independent PDF.js content/link/outline/
  label validation plus qpdf checks. The fixture is synthetic, not a Microsoft Office export.
  Added multi-file drop/native HTML page drag/add-remove/scrolled-list, cancel-without-download and
  PDF/ZIP Worker cleanup, Japanese/Korean mixed unsupported/password intake and keyboard-save tests.
- Expanded tests initially found a qpdf PATH setup omission (verified existing binary exposed) and
  an incorrect simple-form expectation (pdf-lib fixture has hierarchical Kids, correctly classified
  complex). Corrected the environment/fixture expectation without weakening capability detection.
- Full final gate: frozen install PASS; format/lint/boundaries/strict types PASS; 175 TS / 14 Rust /
  26 browser PASS; Web/Desktop builds PASS; bundled Tauri native build PASS; pnpm audit:deps clean.
  Logs: dev03-final-install.log, dev03-final-check-all.log, dev03-final-native-build.log,
  dev03-final-audit.log under /workspace/.cache. No failing test remains at this point.
- Prior actual offline run passed Viewer10/Page16/Composition14. The final bundled build is now
  rerunning all three suites with the new native folder-cancel case (dev03-final-offline.log).
- Benchmark already PASS with retained raw evidence; serializer/export algorithm unchanged by the
  later UX/tests/docs. Do not recreate the measured workload. Current page-list cap is 12+1 pinned drag.
- Historical coverage, architecture, workflow, compatibility, release, README and testing docs updated.
  No processing/network fallback, source overwrite, automatic watermark or promotional modal added.
- Next exact step: finish current offline validation, retain JSON reports, review/stage workflow slice,
  create a tested source checkpoint and normal push; then final status/documentation checkpoint.
  DEV-03 remains IN PROGRESS until final Git delivery. No known product/external blocker.
- Current changes are unstaged tracked/untracked code/docs/tests/ACL files (git status authoritative).
  No binaries/build outputs/customer fixtures are intended for commit. Main and DEV-02 unchanged.

- Final native offline run completed PASS: Viewer10 + Page16 + Composition15 (including native
  folder cancellation). Fresh bundled executable; no external routes. Retained reports refreshed in
  docs/validation/dev-03-native-{viewer,pages,composition}.json. All owned GUI/driver processes exited.
  Full gates are green; source checkpoint and final delivery are next. No unresolved DEV-03 product blocker.

### Latest resume / LOCAL-ONLY clarification — 2026-10-09 JST

- Rechecked actual branch/HEAD/upstream/remote: dev/dev-03-merge-split, all 279cd538a47e352a138c72a77cc553cca4247ff1.
  main 32aac6f, DEV-02 4c1fe3a ancestor unchanged. All code/docs were unstaged; nothing discarded.
- A: complete workflows/compatibility, 175 TS/14 Rust/26 browser, both frontend/native builds,
  actual offline Viewer10/Page16/Composition15, independent output validation and benchmarks PASS.
- B: final source/documentation commits, normal push, remote SHA and clean-tree delivery. C/D/E: no
  remaining required implementation or known failure; only these delivery steps remain.
- New user clarification applied to master/architecture/AGENTS/workflow/coverage/release docs:
  LOCAL-ONLY processing; no PDF backend/storage server/job DB/external OCR or Office API; no forced
  ads, ad feature gates/free-user watermark; functional settings required. Reviewed existing code/data
  boundaries; no implementation change or reimplementation needed. Original request kept intact.
- Last full gate remains current: dev03-final-check-all.log (175/14/26), native-build/offline logs;
  only documentation changed afterward. Precommit format check passed. No running test/server needed.
- Next: format/boundary/docs check, staged secret/artifact/large-file review, tested source checkpoint,
  normal push/SHA, final status checkpoint and clean equality verification. DEV-03 not yet DONE.

### DEV-03 DONE / final handoff — 2026-10-09 JST

- Source checkpoint `957def22f039bbc55c63cd17e0ecf4f1f6b1df78` (`feat(composition): add local-only merge and split workflows`)
  committed after full green gates and staged review. Normal push succeeded; local HEAD == upstream ==
  actual origin/dev/dev-03-merge-split SHA verified and working tree clean at this checkpoint.
- DEV-03 all functional DONE criteria satisfied: Merge/Split end-user flows, exact output/preservation,
  Web/native outputs, cancellation/cleanup, existing regression, actual offline, performance, privacy,
  accessibility/localization, historical requirements and LOCAL-ONLY architecture review. Audit table:
  docs/DEV_03_VALIDATION.md. No C/D/E required item remains; no failing tests or unresolved blocker.
- Last successful gate: frozen install; format/lint/boundaries/types; 175 TS / 14 Rust / 26 browser;
  Web/Desktop builds; bundled native build; actual offline Viewer10/Page16/Composition15. Benchmark
  and independent PDF.js/qpdf/Python ZIP results retained. No source changed after those gates.
- Source-stage review: 64 files / ~394 KB total, no >1 MiB file, no secret-pattern finding, no compiled
  artifact/customer PDF/build directory. Generated small Tauri ACL text files are intentional source.
- This final documentation checkpoint synchronizes DONE/status/coverage/benchmark references. Recheck
  format and staged diff, commit and normal-push it; final Git SHA is obtained from Git (not embedded
  in its own content). Delivery verifies HEAD == upstream == actual remote SHA and clean tree again.
- Branch remains dev/dev-03-merge-split; main remains 32aac6f; DEV-02 final 4c1fe3a remains ancestor.
  No PR/merge/history rewrite. No owned servers/tests remain running.
- Next exact step for a future session: audit Git/status/docs, then start the user's DEV-04 scope from
  this final DEV-03 tip. Do not reimplement Merge/Split or repeat existing benchmarks without cause.
  Keep documented form/signature/tagged/large-file/filesystem/OS release limits and local-only policy.
- DEV-04 ready as a development baseline; production signing/installers/updater/ads/mobile are not
  claimed complete. User review/Publish of saved environment configuration is separate from Git.

### DEV-04 starting audit — 2026-10-09 JST

- Clean starting DEV-03 HEAD 49631e0. Fetched origin; main is da738fe5ba7a716016de67efad70cf4f69a74430,
  merge of PR #8, with an identical tree to verified DEV-03 final. No previous DEV-04 changes existed.
- Created local main tracking origin/main (no local main existed), then dev/dev-04-page-geometry from it.
  HEAD da738fe; DEV-04 has not yet been pushed. No reset/rebase/force operation.
- Read complete original request and required architecture/status/history/compatibility/testing docs.
  DEV-02 historical docs still describe old conservative gates; update their current-scope pointers
  during DEV-04 documentation, preserving history and the newer authoritative compatibility matrix.
- Baseline frozen install/full check:all/native build executing sequentially. Logs:
  /workspace/.cache/dev04-baseline-{install,check-all,native-build}.log. No feature code started yet.
- GitHub CLI read access verified: no open DEV-04 PR exists. User explicitly authorizes automatic PR
  and merge-commit only after all gates/checks/expected-head/mergeability pass; no protection bypass.
- Next: finish baseline; add canonical physical-point/page-box/coordinate utilities and bounded PDF
  dictionary resolver tests, then connect logical edits/generated pages to history/render/export.

### DEV-04 geometry foundation checkpoint — 2026-10-09 JST

- Baseline completed PASS: frozen install, full check:all 175 TS/14 Rust/26 browser, both builds and
  bundled native build. Initial main is da738fe; working branch dev/dev-04-page-geometry.
- Added physical-point units/presets, all Page Boxes and explicit/default optional-box provenance,
  nonzero-origin/UserUnit/rotation mapper, validated crop margins and fit/canvas affine plans.
  Bounded PDF inheritance resolver handles MediaBox/CropBox/Rotate separately from non-inherited fields.
- New focused geometry tests: 26 PASS, including independent PDF.js viewport checks. Full pnpm check:
  201 TS / 22 test files PASS, format/lint/boundaries/types and both frontend builds PASS.
  Logs dev04-geometry-{tests,types,check}.log. No production UI/engine behavior has been changed yet.
- Initial test failures were incorrect manually calculated 90/270 expected margins; exact equations and
  independent PDF.js validated the corrected expectations. A test-only tuple spread type error fixed.
- A: latest-main base/baseline; implemented geometry utilities/resolver validation.
  C: overall geometry feature (domain foundation only). D: generated-page/history integration,
  actual geometry serialization/rendering, annotation/destination transforms, UI/i18n/a11y, geometry
  E2E/native offline/performance/final gates and automatic PR/merge. E: no current failing check.
- Files: packages/pdf-core/src/geometry{,.test}.ts/index.ts; mutation/src/page-geometry.ts;
  tests/integration/page-geometry.test.ts; original DEV-04 request and geometry/validation/status docs.
- Next exact step: add explicit source/generatedBlank logical-page variants and geometry inspection
  payload, preserve history/dirty semantics, then integrate shared serializer and Viewer preview.
  Do not reimplement the validated coordinate helpers; use them for content/annotation transforms.
- This is a green intermediate checkpoint, NOT DEV-04 DONE. Normal branch push follows; PR/merge
  must wait until all actual feature and final acceptance criteria are satisfied. No outside blocker.

## DEV-03 download report update — 2026-10-11 JST

The user confirmed that DEV-03 Merge and download work on another physical PC. The earlier
Chrome/Edge report from one PC (localhost or local IP) is unconfirmed and is not a mandatory
DEV-04 release blocker. Browser settings, download policies, extensions or the local environment
are possible causes; the cause is unknown. Existing automated Merge download/reopen regression
passed on resume. No download redesign is justified by this report. Any independently reproducible
defect remains a separate issue to diagnose and fix.

### DEV-04 resumed workflow checkpoint — 2026-10-11 JST

- Branch dev/dev-04-page-geometry, current HEAD and last remote checkpoint
  2770611786c36267484537e037179d669baceb3a; origin/main da738fe5ba7a716016de67efad70cf4f69a74430.
  Current source/docs are uncommitted; no resets/discards/force pushes. Existing foundation reused.
- Implemented Crop handles/numeric/multi/all, exact Resize modes/presets/units/orientation, generated
  blanks, preview/thumbnail/history/dirty and shared local output. Original streams/resources remain;
  annotation/appearance/destination geometry transforms have conservative localized refusals.
- Verified before final gate: 212 TS/full JS gate; latest geometry integration 12 PASS; 6 initial geometry
  E2E PASS plus five rotation/appearance pixel comparisons and export cancellation PASS. Native bundled
  build and actual offline Linux Viewer10/Page16/Composition15/Geometry15 PASS. 100/500/1000 benchmark
  PASS with zero Workers/canvases after close. Raw reviewed aggregates retained under docs/.
- Fixed test-only exact label selectors, small canvas text-outside expectations and excessive pixel-array
  transport; fixed actual rounded annotation-border radius axis mapping. No assertions disabled.
- User confirmed DEV-03 download on another PC; original report is not a mandatory blocker. Download
  implementation unchanged. Native setup needed a temporary helper-path overlay and Tauri's direct
  WebView automation flag; no app security settings/permissions were relaxed.
- Current remaining work: final pnpm check:all, final native rebuild/regression after review changes,
  advisory/security/final diff review, docs final counts, conventional commit/normal push/exact SHA,
  PR + GitHub check evaluation + conditional merge commit + final main verification.
- Logs in /workspace/.toolchains/dev04-*.log. Activate . /workspace/.toolchains/activate.sh each shell.
  Final gate log dev04-final-gate.log; current offline helper dev04-offline.sh. No external blocker known.
- Next exact step: read final-gate log and active process state before retrying anything. Repair any actual
  failures, finish documentation, then checkpoint/push. Windows/macOS GUI not run and must remain explicit.

### DEV-04 final local gate / source delivery checkpoint — 2026-10-11 JST

- Final pnpm check:all PASS: 213 TS / 14 Rust / 37 browser, format/lint/types/Web/Desktop builds.
  Bundled native final build PASS; final offline Viewer10/Page16/Composition15/Geometry15 PASS;
  JS dependency audit no known vulnerabilities. Reports/docs synchronized after actual exits.
- All requested local implementation and validation criteria complete; no known unresolved local blocker.
  Actual Windows/macOS release GUI remains documented per request section 34. No DEV-05 additions.
- Source checkpoint is the conventional feature commit containing this entry; read its exact hash from
  Git. Previous HEAD/remote 2770611, starting main da738fe. Next: stage review, commit, normal push,
  verify actual remote SHA, create/check single PR, evaluate hosted checks/protection/mergeability.
  Use expected head SHA and merge commit only if every gate passes. Do not reset/force/delete branch.
- If GitHub fails or remains pending, keep DEV-04 IN PROGRESS and record the exact outside blocker;
  the verified source must remain safely pushed for the next session. No test/build processes remain.

### DEV-04 final documentation and delivery — 2026-10-12 JST

- Resume audit: clean dev/dev-04-page-geometry at 84d2f0e457d5cba89fe11aa7505169649bfa98f2,
  HEAD == upstream == actual remote; main da738fe5ba7a716016de67efad70cf4f69a74430. No edits lost.
  Existing PR #9 is OPEN, MERGEABLE, CLEAN; no duplicate PR is needed.
- Source implementation, local acceptance and hosted source CI are complete. Push run 38140537921
  and PR run 38140572225 both SUCCESS: Web/shared and Rust/Desktop, all four check runs passed.
  Existing final evidence remains 213 TS / 14 Rust / 37 browser / 56 actual offline native checks,
  both frontend/native builds, independent output checks, benchmark and dependency/local-only audits.
- No remaining implementation or required local verification. Windows/macOS GUI and the documented
  broader production release matrix are explicitly unrun; request section 34 leaves them for release.
  DEV-05 remains NOT STARTED. No new investigation of the unconfirmed one-PC download report.
- This documentation-only checkpoint records implementation/validation DONE without pre-claiming
  GitHub merge. Its exact SHA is obtained from Git; no application source has changed since 84d2f0e.
- Exact next step: normal push, verify final HEAD against actual remote, update existing PR #9 body,
  await final-head hosted checks (no failed/pending), recheck mergeability/expected head, then perform
  MERGE COMMIT. Fetch origin/main, confirm merged PR/merge SHA/two parents and source ancestry; fast-forward
  local main only if safe. Preserve the DEV branch. Never force push, rewrite history or bypass rules.
- If a final-head check or merge fails, record the precise blocker and do not report DONE + MERGED.
  GitHub PR state and final command results are authoritative for delivery, not an anticipated merge.

## Verified DEV-05 source checkpoint

`452cc1ecb5a0bf862bf81278cf272651bfc61961` contains the final source/test corrections. Full local gate, native build,
69 offline native checks and matched benchmarks passed against this source. Later documentation-only
commits do not change that source evidence. Remote 0cb5a77 is verified and hosted checks passed; final documentation and merge metadata are
authoritative in Git/PR #10.

## Historical DEV-06 implementation checkpoint — 2026-10-13 JST

Branch `dev/dev-06-text-search-navigation`; starting HEAD/remote main
`dc401089ff12e193327a92025cb0306a11cfdeb5` (DEV-05 PR #10 merged, main CI passed).
DEV-06 is authorized and now IN PROGRESS; older “no DEV-06” entries describe earlier milestones.
Initial Git clean; no prior DEV-06 work/PR; existing implementations preserved.

Implemented first text/search/precision-zoom slice in pdf-core/text.ts, pdfjs/text.ts, ViewerController,
search.ts, print-size.ts, TextPage/ReadingTools and shared locale/CSS resources. Request preserved in
docs/dev/DEV-06_REQUEST.md; architecture/validation docs describe ownership and remaining gates.
Baseline frozen install + 227 TS + same-host Viewer benchmark passed. First changed suite 232 TS passed.
Focused browser checks are actively running (logs `/workspace/.toolchains/dev06-*.log`).
Not DONE: final regression/native/performance/security/coverage/delivery remain. Current source is
uncommitted; inspect actual Git/status and active sessions before resuming. Do not discard/reimplement.
Next: finish `tests/e2e/reading.spec.ts` geometry/Unicode/edits/cancel/HiDPI checks, then full gates.
Activate `. /workspace/.toolchains/activate.sh`; serialize Playwright runners. No outside blocker known;
physical Windows and display-ruler accuracy remain explicitly unverified.

DEV-06 continuation: user reconfirmed Web PDF drag/drop works; retain regression tests, no unconfirmed
input blocker/redesign. Current DEV-06 first full browser gate: 66 PASS, Rust 16 PASS, native build PASS;
82 actual offline Linux GUI checks (13 reading + 69 existing) PASS. Minor cleanup/focus refinements
followed and require final affected checks. Same-host Viewer before/after and new reading benchmark
passed. No DEV-06 remote branch/PR yet; main/HEAD still dc40108 before the first source checkpoint.

## DEV-06 final local acceptance checkpoint — 2026-10-13 JST

Branch `dev/dev-06-text-search-navigation`; base/last committed HEAD and origin/main at checkpoint
`dc401089ff12e193327a92025cb0306a11cfdeb5`. No DEV-06 remote branch/PR yet at that read; subsequent
Git commits/PR state supersede these pre-delivery values. Working tree contains the complete DEV-06
source/tests/docs, not unfinished experimental code. See `git status --short` for the exact file list.

Implemented/verified: TextLayer/native copy/Unicode/search/highlights/edit invalidation, navigation,
precision zoom/calibration, shared localized design, bounded queue/cache/DOM, all prior-feature regressions.
Final local PASS: frozen install, format/lint/boundaries/types,233TS/16Rust/70Browser (no retries), both
frontend builds and bundled native build,82 actual offline Linux GUI checks, advisory/local-only audit,
Viewer before/after + reading100/500/1000 + four existing-feature benchmarks. No known local error or
mandatory partial/unimplemented feature; physical Windows/ruler/assistive technology remains unverified.
Latest docs and CSS attribution are documentation-only after these behavioral checks.

Exact next action: final format/diff/staged review, conventional source commit, normal push and remote
SHA verification, create the sole DEV-06 PR, inspect all final-head GitHub checks including flaky output,
then merge commit only if green/mergeable/no blocker. Verify final main/two-parent merge/ancestry and
post-merge CI; retain DEV branch. Do not mark delivery complete while hosted checks remain pending.
Activate `. /workspace/.toolchains/activate.sh`; logs dev06-final-*.log; no local test/server left running.
GitHub permission works. DEV-07/installers/updater are not authorized. Prior partial entries are historical.

## Verified DEV-06 source and final delivery handoff — 2026-10-13 JST

Recovered clean branch `dev/dev-06-text-search-navigation` at `19928c128872691c865ba13c0d2918b388c2013e`;
local HEAD matched actual remote. Base/main remains dc401089ff12e193327a92025cb0306a11cfdeb5.
[source CI 38376547534](https://github.com/Raccoon26/Project-PDF/actions/runs/38376547534) is SUCCESS for Web/shared and Rust/Desktop. Downloaded job logs confirm
233 TS /16 Rust /70 Browser, no flaky/retry result. Sole delivery PR is [PR #11](https://github.com/Raccoon26/Project-PDF/pull/11).

Requirements classification: implemented/directly verified features A; no mandatory partial/unimplemented
or reproducible error remains. Final GitHub delivery B until its actual completion. Real Windows/physical
ruler/manual assistive technology remain explicitly allowed release follow-ups, not invented passes.
No source/tests/dependencies changed after19928c1; final docs correct the missing DEV-06 progress row,
historical unauthorized/not-started wording and recovery state. Reused passed full local and hosted
source evidence; documentation format/diff checks run again. Final-head hosted CI still runs all gates.

Next: commit/push these docs normally, verify remote, await exact-head push/PR CI and inspect flaky logs,
then authorized Merge Commit only if mergeable/no blocker. Fetch/verify origin/main and two-parent merge,
retain DEV branch, confirm post-merge CI. Do not report merged before GitHub confirms. No force/rewrite.

## DEV-07 recovery and vector text foundation — 2026-10-14 JST

Recovered existing `dev/dev-07-pdf-text-editor` with uncommitted request/design/font/dependency work.
Local HEAD and verified origin/main: `bedc6b7d403dec37651b11a9fed2419eec0aa0a0`.
No remote DEV-07 branch or PR exists at recovery. DEV-06 PR #11 is merged; post-merge
main CI38413928202 SUCCESS. Older pre-merge DEV-06 handoffs below are historical.

- A: original request/design and unchanged DEV-06 baseline preserved; current environment restored.
- B: local TrueType font subset proof reopens in qpdf/Poppler with JA/KO/EN text; full fonts/UI not certified.
- C: immutable logical text objects/shared history, affine placement, glyph layout and vector output adapter
  now under focused tests. No production editor UI is wired yet.
- D: contextual Web/Desktop UI, Worker layout/cancellation, pre-save search/copy/raster integration,
  all acceptance/regression/native/performance/accessibility/locales and final Git delivery remain.
- E: recovered CFF WOFF crashes fontkit (`Unknown op: 9`); CFF OTF subset raises Poppler invalid-font
  warning. These experimental assets are retained outside checkout under `.toolchains/dev07-font-probes`.
  Official Noto TrueType instances pass initial output proof; test/asset review continues before shipping.

No DEV-07 DONE/merge claim. Prior 233 TS /16 Rust /70 Browser /82 Linux are DEV-06 evidence only.
Current checks and exact next actions: [DEV-07 validation](docs/DEV_07_VALIDATION.md).

## DEV-07 integration and independent-render recovery — 2026-10-14 JST

Existing work preserved on `dev/dev-07-pdf-text-editor`; HEAD/base/origin/main at recovery:
`bedc6b7d403dec37651b11a9fed2419eec0aa0a0`. No DEV-07 remote branch/PR at last remote check.
Terminal, repository, attached DEV-07 request and GitHub preflight succeeded; no workspace-init error.
DEV-06 PR #11 and main CI38413928202 are historical PASS evidence, not DEV-07 validation.

- A: focused output/history/geometry tests; real PDF.js extraction and qpdf/Poppler subset/font/pixel
  validation; 19 reading/editor browser regression tests and subsequent 5 editor scenarios passed.
- B: shared Web/Desktop editor, local font/layout Worker, preview, pre-save search/copy, image output,
  affine source coordinates and unified page history implemented; final full regression still needed.
- C: acceptance coverage, contextual sidebar UX, native text suite, benchmarks, limits/user docs,
  historical coverage audit and Git delivery in progress.
- D: actual Windows/WebView2/physical IME/low-spec hardware/manual screen reader remain unverified.
- E: corrected a real CJK subset defect: odd glyph byte offsets were truncated by fontkit short-loca
  serialization. Bundled assets now use lossless four-byte glyph padding; independent actual-render
  checks catch the prior defect. Reading selection was pushed offscreen by a new toolbar row; entry
  now reuses Reading Tools. Non-document rendering status is excluded from selection.

Latest focused integration: 11 PASS; Worker lifecycle 3 PASS. Earlier full TS 242 PASS predates added
checks. Current full gate first stopped at formatting (2 files); fix and rerun, not a product failure.
After the sidebar and final reproducible fonts, rerun browser gates; previous results are not final.
No DEV-07 DONE/merge claim. Details and next actions: [validation](docs/DEV_07_VALIDATION.md).

## Current DEV — DEV-07 (local acceptance complete; GitHub delivery pending, 2026-10-15 UTC)

Existing work is preserved on `dev/dev-07-pdf-text-editor`. Base/last committed HEAD and remote main
at this pre-delivery checkpoint: `bedc6b7d403dec37651b11a9fed2419eec0aa0a0`.
Terminal, files, attached instruction and GitHub preflight PASS. No DEV-07 remote branch/PR yet;
new unrelated Dependabot PRs are not DEV-07 evidence and were not modified.

- A: shared Web/Desktop real vector text editor, licensed embedded/subset fonts, JA/KO/EN/Unicode,
  coordinates, page/history/search/raster integration, local resource limits and actual output checks.
- A: frozen install; full format/lint/types/boundaries/build gate; **248 TypeScript /16 Rust /80 browser**
  PASS (no retries); bundled native build and **92 offline Linux native checks** PASS.
- A: final inspector focus correction verified by lint/types/build, all10 text browser cases and rebuilt
  offline native text10; same-host benchmarks, screenshots, security/dependency and requirements audit.
- B: conventional commit/push, remote SHA, PR, exact-head hosted CI and conditional Merge Commit remain.
- C/D/E: no known mandatory partial/missing feature or failing test. Actual Windows/WebView2, physical
  OS IME, low-spec hardware and manual screen reader remain explicitly unverified release follow-up.

CJK subset glyph loss was caught by independent rendered-pixel tests and fixed with lossless glyph
padding; output extraction alone was insufficient. No rasterization or test weakening was used.
See [validation](docs/DEV_07_VALIDATION.md), [benchmark](docs/DEV_07_BENCHMARK.md),
[coverage](docs/REQUIREMENTS_COVERAGE.md) and [guide](docs/PDF_TEXT_EDITING.md).
Next: final staged artifact/secret review, commit/push, exact-head CI/PR review and authorized conditional
merge; retain DEV branch and verify main CI. DEV-08/installers/updater remain outside scope.

## DEV-07 first hosted CI and correction — 2026-10-15 UTC

Source23bbeea normally pushed and remote verified; PR #20 created. Initial push38661750407 and
PR38661779417 passed TS/Rust/builds but failed a test assuming offscreen page2 existed under zero
prefetch. PR also had two flaky hydration intake cases. Reproduced both on CI Chromium153; preserved
all output assertions, navigated explicitly under forced conservative hints, and reused AppShell's
interactive state for file controls. Added delayed-script readiness regression; intake helpers await
enabled controls. Focused4×3=12 PASS; full format/lint/types/boundaries/248 TS/16 Rust/builds/81 E2E
PASS without retries. Native rebuild and offline viewer10 + text10 PASS; corrected-head hosted CI follows. No force/merge bypass.

### Recovery work and validation (2026-10-28 JST)

- HEAD and remote: `cb7927d189f4926244fde9d00cd2e10308957c45`; main
  `70b25c78fa0a668ffbbb5ab9da1193ff6966551d`. New recovery changes are uncommitted; use
  `git status --short` for the precise list. No PR or merge.
- Restored native local picker with pre-read limits, unified placement and draft recovery, image
  asset history reachability, JPEG private APP2 filtering, and collision-safe output verification.
- Frozen install, format/lint/typecheck/boundary/build and 283 TS tests passed; Rust checks and
  16 tests passed. Focused Chromium 15 passed before a final locale-string change; independent
  qpdf/Poppler geometry/alpha/order and metadata/lifetime tests passed. pnpm audit initially found
  13 issues, then passed after targeted compatible transitive fixes; see `pnpm-workspace.yaml`.
- Same-host benchmark normal and 4x CPU repeat passed; raw evidence and caveats are in
  `docs/DEV_08_BENCHMARK.md`. Full Browser E2E was running when this record was written; inspect
  `/workspace/.toolchains/dev08-recovery-full-e2e.log` before claiming its result.
- Remaining: full E2E result, bundled native build and offline GUI (Windows remains unverified),
  additional coverage/accessibility/memory/security and historical audit, documentation, final
  review, normal commit/push and exact-head Push+PR CI. No automatic merge until all pass.

### Latest recovery verification

Full Browser E2E 88/88 passed on system Chromium; six additional graphic-specific regressions
passed separately after that run. Tauri debug native build passed. Linux offline native graphic
flow passed 10 checks and evidence is in `docs/validation/dev08/`. The following existing native
text-editing suite failed its Poppler text assertion; root cause remains under investigation and
all subsequent native suites have not yet run. Initial graphic native test failed at a button
selector including an icon; the selector was corrected without weakening the output assertions.
Do not merge until the native text failure is resolved and required verification is complete.
