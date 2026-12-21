# Historical requirements coverage

## BETA-04 integrated release verification

| Requirement                                        | Evidence                                                                                                                        |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Consistent Beta 4 identity, offline setup, upgrade | Version displayed in JA/EN/KO; exact Beta 3 predecessor upgrade, cancellation and reinstall on actual Windows 10 Pro x64        |
| OCR in the installed product                       | Native layout, TSV, batch, searchable output, three encoded-CID redaction checks, 12 business scans and 70 sustained OCR cycles |
| Critical-text and batch review                     | Localized guidance; existing 10-file, 64 MiB and 100-page per-file limits; unchanged review and explicit correction             |
| Privacy, integrity and dependency checks           | Preserved CSP and protection gates, exact artifact checksums, SBOM, model asset checks and Defender                             |
| Existing product regression                        | All 608 foundation tests, strengthened offline version check and installed PDF/OCR regression passed                            |

The owner-approved limited Beta 4 GitHub prerelease was published with the
verified Main tag and five exact assets. All public downloads passed independent
byte-count and SHA-256 validation. Beta 1–3 remain available.

See [validation](BETA_04_VALIDATION.md), [storage audit](BETA_04_STORAGE.md)
and [localized installation and release record](WINDOWS_BETA_04.md).

## DEV-24 advanced OCR layout and batch

| Requirement                                             | Implementation and verification scope                                                                                                       |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Local layout, document regions, mixed writing direction | Bounded sampled raster Worker, geometry/reading-order tests and actual mixed Japanese/English OCR                                           |
| Table detection, cells, blank cells, merged cells       | Intersecting-rule grid and horizontal span detector, conservative aligned numeric borderless inference, per-cell recognition and correction |
| Reading order and review                                | Stable region IDs, reordering, area split/merge, explicit per-region model, raw and reviewed text, apply/cancel, safe TSV copying           |
| Searchable PDF and privacy                              | Existing DEV-23 source/protection gates, mixed CID fonts, verified independent text, original pixels, targeted redaction regression         |
| Basic sequential batch                                  | Existing native/browser file grants, one reader/viewer/recognizer at a time, verified separate Save As, skipped/failed/cancelled states     |

See [DEV-24 validation](DEV_24_OCR_LAYOUT.md) for the actual acceptance results and limitations.

## DEV-23 searchable PDF

| Requirement                                            | Evidence                                                                                                                      |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Standard invisible Unicode text and coordinate mapping | Real CID/ToUnicode output, PDF.js and Poppler extraction, native selection and search tests                                   |
| Preserve source PDF and avoid duplicate text           | Source fingerprint, original page plan, PDFium glyph checks, object/stream identity checks, repeated OCR and mixed-page tests |
| Protection and permanent removal                       | Refusal of encrypted, signed and tagged files, actual hidden-text redaction and re-extraction tests                           |
| Offline Save As and performance                        | Scoped Windows package and production browser verification, see the [acceptance record](DEV_23_SEARCHABLE_PDF.md)             |

## DEV-22 OCR preprocessing and region recognition

| Requirement                                    | Coverage                                                                                                |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Automatic and custom scan preparation          | Worker unit tests, existing multilingual E2E and four-way accuracy comparison                           |
| Reversible geometry                            | Bounded raster/affine tests, rotated CropBox E2E and independent QPDF and Poppler checks                |
| Compare and recognize a region                 | Production Web tests for side-by-side tasks, keyboard input, image rotation and cropped PDF recognition |
| Original integrity, number and symbol fidelity | Exact comparisons of recognition strings and source PDF/image bytes                                     |
| Offline operation and cleanup                  | Native offline scenario, browser worker/URL instrumentation and cancellation/retry                      |

See [DEV-22 OCR](DEV_22_OCR.md) for observed results and remaining limitations.

## DEV-21 multilingual OCR

- The local Tesseract Worker, manifest, model hashes and Windows SBOM
  cover EN, JA, KO, three ordered mixed presets, and vertical Japanese.
- Focused tests cover real model runs, mixed-script text, native clipboard,
  right-to-left column geometry, rotated CropBox, zoom and stale results.
- The benchmark distinguishes clear print, difficult text, model order and
  segmentation behavior. See [DEV-21 OCR](DEV_21_OCR.md) for scope and evidence.

## DEV-20 local OCR

The [user-facing scope](DEV_20_OCR.md) records English recognition
from PDF and local image inputs, structured regions, low-confidence
feedback, supported page coordinates and the read-only processing model.
The [validation ledger](DEV_20_VALIDATION.md) and
[engine comparison](DEV_20_BENCHMARK.md) record actual security,
accuracy, performance and platform evidence.

## DEV-19 Beta 3 preparation

The [acceptance record](DEV_19_VALIDATION.md) maps the installed Windows
workflows, immutable installer digest, document preservation, offline
operation and device coverage to the [request](dev/DEV-19_REQUEST.md).
The [security record](DEV_19_SECURITY.md) tracks the dependency advisories
and distinguishes the Microsoft runtime signature from the unsigned app.
The [matched performance](DEV_19_BENCHMARK.md) and [storage record](DEV_19_STORAGE.md)
cover resource limits, retained evidence and unverified environments.

## DEV-18 performance and resource optimization

| Requirement                                                                 | Evidence                                                                                |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Same-machine performance, throttled UI and extended use                     | Original interaction protocol and [matched measurements](DEV_18_BENCHMARK.md).          |
| Real redaction with preserved surroundings, protected inputs and no residue | Standard-font batch integration, production E2E, QPDF, Poppler and PDF.js.              |
| Unchanged resource admission and local job ownership                        | [Engine audit](DEV_18_PERFORMANCE_AUDIT.md) and [architecture](DEV_18_ARCHITECTURE.md). |
| Windows, output and storage records                                         | [Acceptance](DEV_18_VALIDATION.md) and [storage](DEV_18_STORAGE.md).                    |

## DEV-17 permanent redaction and sanitization

The [redaction guide](PDF_REDACTION.md) describes the selectable text,
region and batch search workflows. The [sanitization policy](PDF_SANITIZATION.md)
lists recognized metadata, forms, comments, attachments, thumbnail and
action data. The [validation record](DEV_17_VALIDATION.md) maps recorded
independent evidence to the supported PDF scope.

## DEV-15 PDF compression

| Requirement                                                               | Evidence                                                                  |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Lossless and lossy optimization, presets and target sizes                 | Real PDF integration and production browser tests with output byte checks |
| Existing forms, text, links, layer settings, digital-signature protection | Graph verification and PDF.js/QPDF/Poppler checks                         |
| Offline Web and Desktop, cancellation, preview, bounded batch, Save As    | Browser tests and the Windows native bundled-assets workflow              |
| File size and page scale, storage lifecycle, test and CI status           | [Benchmarks](DEV_15_BENCHMARK.md) and [validation](DEV_15_VALIDATION.md)  |

## DEV-14 advanced AcroForms

In-session copy and blank-page authoring, widget ownership, display states
and layered and tagged fixtures are tracked in the
[DEV-14 validation record](DEV_14_VALIDATION.md). The
[compatibility matrix](PDF_FORM_COMPATIBILITY.md) distinguishes supported
page edits, passive references and retained structural restrictions.

## DEV-13 forms

See the [form capability matrix](PDF_FORM_COMPATIBILITY.md) and
[validation record](DEV_13_VALIDATION.md) for read, write, configure and
preservation evidence. [DEV-13 architecture](DEV_13_ARCHITECTURE.md)
documents the shared page and widget remapping and its pre-export
ownership checks. Signed or certified PDF protection, local-only
processing, existing form-free page management and unaffected DEV-00–12B
workflows remain requirements.

## DEV-12B interface polish

See the [control inventory](design/DEV_12B_CONTROL_COVERAGE.md) for source
identities and observable outcomes, the [visual comparison](design/DEV_12B_VISUAL_COMPARISON.md)
for narrow layouts, and the [validation record](DEV_12B_VALIDATION.md) for PDF,
platform and remaining coverage.

## DEV-12A shared interface audit

The common controls apply across the viewer, composition and conversion tools.
Each uses the existing local operation, security gate and output semantics.
See [control coverage](design/DEV_12A_CONTROL_COVERAGE.md) and
[layout and regression evidence](DEV_12A_VALIDATION.md).

## DEV-12 signature audit

| Requirement                      | Implementation and evidence                                                                                                                                   |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Handwritten and typed signatures | Shared stroke curves with pen pressure, bounded brush geometry, vector output, existing local fonts and Unicode. Focused visual and byte-level tests pass.    |
| Image signatures and stamps      | Existing local PNG/JPEG/WebP intake, opacity, orientation and reversible crop. Windows native PNG intake and offline stamp output passed.                     |
| Group placement and editing      | Page placement, crop-aware preview, rotation, shared Undo/Redo and managed reopen. Only owned signature records enter the editing list.                       |
| Local signature library          | Explicit save, reuse, rename and deletion in the app profile. Document editing and library deletion are independent.                                          |
| Digital signature protection     | Local detached CMS verification and separate byte coverage, certificate, policy and trust results. Signed documents remain viewable while rewrite is blocked. |

See [DEV-12 validation](DEV_12_VALIDATION.md) for evidence and remaining gates.

## DEV-11 page decorations audit

| Requirement                            | Implementation and evidence                                                                                                                                                                                                                                  |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Text and image watermarks              | Shared licensed fonts and local PNG/JPEG/WebP intake, foreground/background, alpha, rotation, repeated forms. Native PNG, Web drop and PDF object counts verified. Existing image tests cover the format-specific intake.                                    |
| Page scope, numbers and running fields | Physical ranges, selection, parity, exclusions, printed counters and labels, six running fields, explicit metadata values. Browser and byte-level checks cover range, CJK and independent rendering.                                                         |
| Shared history and group management    | In-place draft preview, apply, edit, duplicate, remove and compare. Valid owned groups recover on reopen. Foreign watermark annotations and unknown content are preserved.                                                                                   |
| Original PDF compatibility             | Stream bytes, nested form values, external artifacts and links checked. Page identity survives rotation, reorder and duplication. Merge/Split retains the printed marks. Existing navigation, annotation, geometry and viewer suites cover the shared paths. |
| Local processing and performance       | No new service, Tauri capability, CSP allowance or dependency. Offline native run observed zero external requests. Benchmarks inspect real output and verify closure of Workers, canvases and Object URLs.                                                   |

See [DEV-11 validation](DEV_11_VALIDATION.md) for executed checks and
[measurements](DEV_11_BENCHMARK.md) for workload and resource limits.

## DEV-10 navigation audit

| Requirement  | Current path                                                                                         |
| ------------ | ---------------------------------------------------------------------------------------------------- |
| R01–R06, R15 | Local navigation inspection and Save As. Explicit, scheme-checked external browser activation.       |
| R03–R04      | Standard Link, outline, destination and label objects with shared logical page identity and history. |
| R09–R11      | Focused byte-level and browser regression tests and JA/EN/KO controls.                               |
| R14          | Virtual page overlays, bounded list windows and document history budget.                             |

See [DEV-10 validation](DEV_10_VALIDATION.md) for the executed evidence and
[PDF navigation](PDF_NAVIGATION.md) for the support matrix.

## DEV-09 annotation audit

| Requirement     | Implemented path and verification                                                                                                                         |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R01–R06 and R15 | Local Worker admission/serialization, original-preserving Save As, no network adapter or new native grant. Tests reject signatures and unsafe actions.    |
| R03–R04         | Five standard annotation subtypes, shared logical page history, bounded inspection and a restricted export that retains opaque document objects.          |
| R09–R11         | Real byte integration and browser tests, PDF.js/qpdf/Poppler, Windows native acceptance and JA/EN/KO interface. Consult the latest recorded check status. |
| R14             | Virtual page overlays, bounded annotation list pages, no per-pointer React update and measured 1/100/1000-page export/cleanup.                            |

See [DEV-09 validation](DEV_09_VALIDATION.md) for observed checks and
[annotation compatibility](PDF_ANNOTATIONS.md) for per-subtype support and limits.

## Windows Desktop BETA-02 audit

The final validation and Git-root storage update preserves the exact NSIS artifact and
the application source used to produce it. The local installer helper checks its writable
paths and existing WebView2 Runtime before it runs Setup. Workspace cleanup acts on completed
temporary sessions and preserves release artifacts and recovery evidence. The approved
limited public release covers Windows 10 Pro x64 with WebView2 Evergreen already present.
Windows 11, Arm64, clean-runtime and low-memory cases remain in the follow-up checklist.

The image-insertion regression also checks R01–R06 local image admission and R09–R11 error,
locale and recovery behavior against a delayed Worker. Its logical page and graphic transaction
preserve shared history and the existing file privileges. Exact installed acceptance and release
coverage are recorded in the BETA-02 evidence.

R05–R06 and R15 keep the existing local PDF engine, native access grants and CSP.
R08–R10 cover the measured offline and online packaging paths and Windows acceptance gates.
R11 covers the existing Japanese, Korean and English interface. R14 tracks the paired
resident-memory, Worker, canvas, file-handle and binary save measurements. The historical
DEV-00–08 feature inventory and test assertions remain in place.
The exact local candidate passed the source and browser gates, and the installed app exercised
viewer navigation, page geometry and management, composition, conversion and mixed editing.
Independent PDF structure and text validators passed. The delivery checklist tracks
exact-head CI, applicable GitHub rules and verification of the public assets.
[BETA-02 packaging and validation](WINDOWS_BETA_HARDENING.md)

## Windows Desktop Beta audit

R01–R06 and R14–R15 follow the existing DEV-00–08 local pipelines, resource limits and narrowly
scoped Tauri capabilities. The packaging delta changes desktop identity and bundled resources.
R08–R11 delivery adds an x64 NSIS package, localized installer and an exact-version checksum
manifest. The Windows foundation gate, native mixed output and install lifecycle passed locally.
The remaining clean-runtime, hosted and publishing gates are tracked in the
[Windows Beta checklist](../RELEASE_CHECKLIST.md).

## DEV-08 Windows continuation — 2026-11-22 and 2026-11-23 JST

| Requirement                                           | Windows continuation evidence                                                                                                                                                                                                          |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R01–R06 local processing and shared architecture      | Object image drops use existing browser files and native read grants. No document endpoint or runtime network capability was added. Page links and streams remain covered by the historical regression suite.                          |
| R07–R08 and R13 future milestones                     | Existing advertising, signed updater, release and mobile obligations remain in the master specification. DEV-09 and installers remain outside this milestone.                                                                          |
| R09–R12 and R20 testing, localized UI and environment | E-drive Windows setup, real Rust and WebView2 compilation, Chromium regressions and JA/EN/KO keyboard and modal checks. Delivery and exact-head CI are tracked in the validation record.                                               |
| R14 processing budgets and UX                         | Existing bounded page rendering, image-worker admission, shared history and cleanup. The open document owns its viewport and object selection survives virtual scrolling and property panel changes. See the Windows paired benchmark. |
| R15 security and preservation                         | Unchanged production CSP and Tauri permissions. Targeted audited Rust versions, no suppressed advisories, and QPDF, Poppler and PDF.js checked the assisted Windows output. Its original 100-page streams and boxes match.             |
| R16–R27 delivery and original foundation scope        | Windows setup, requirements, validation and performance records are recoverable. The prior implementation and Git history were retained on the existing DEV branch.                                                                    |

The user-assisted Windows workflow tested local PDF and image selection, mixed image, vector and
multilingual text output, Save As, reopening and application restart. See
[DEV-08 validation](DEV_08_VALIDATION.md) for the native and automated coverage split and any pending
delivery gates.

The final WebView2 automation additionally verified image transforms and undo/redo, shape
property edits and ordering, and the inspector-resize scroll regression against the bundled
Windows build. The unchanged full Chromium tests cover the distinct historical DEV-00–07
privacy, locale, worker, page management, composition, conversion, reading and text workflows.

## DEV-07 final correction audit — 2026-10-23 JST

Implementation inventory DEV00–07 below is preserved. Latest local gates PASS263 TS, both production
builds,83 Browser twice, core12/post-edit10/readiness10 and real output/resource benchmarks. Hosted
source2631b5e passes263/16/82/native on both events; the final83-case head still needs both events.
Delivery remains B until exact-head checks/merge/main CI complete; live PR #20/Git are authoritative.

No core feature, fidelity/Unicode/geometry/count assertion, JA/EN/KO copy, privacy boundary, supported
format or future inventory was removed. New regressions cover Error-reason cancellation/ack/drain,
closed-session admission, delayed hydration/keyboard focus, stationary-clock cached-search cancellation,
page-local highlights and independently delayed render/edit readiness. Existing duplicate objects,
Crop/Resize/Rotate/UserUnit, native copy, save/image output/reopen and1000-page virtualization pass.
No remaining mandatory DEV00–07 implementation omission was discovered in this audit. Future Office/
OCR/original-text-rewrite requirements remain in their planned milestones; they are not relabeled done.
Actual native Windows/WebView2/IME/manual assistive technology remain unverified. Historical Linux
GUI evidence is separated from fresh Windows Chromium and hosted Linux build/tests.

Review and update this map on **every DEV**, including regressions to prior requirements.
Master spec IDs preserve the original DEV-00 request sections. “Foundation” never means the final
PDF feature works. Track actual completion and evidence in status/progress and validation records.

| Requirement                | DEV-00 implementation / source                             | Future obligation                                     |
| -------------------------- | ---------------------------------------------------------- | ----------------------------------------------------- |
| R00 initial audit          | DEV log, branch, initial commit                            | Repeat Git/state audit every task                     |
| R01 promise                | i18n brand copy, master spec                               | Verify every shipped function stays free/private      |
| R02 Web/Desktop            | apps/web, apps/desktop, shared UI                          | Device-aware workload advice, batch/multicore         |
| R03 full feature inventory | Master feature table                                       | All listed tools, Office/text Beta if needed          |
| R04 architecture           | packages, Rust crate, engine contracts                     | Implement adapters without coupling                   |
| R05 local processing       | boundary lint + security tests                             | Negative data-flow tests with actual documents        |
| R06 offline                | no external assets, offline frontend test                  | Real offline tools/models/cache policy                |
| R07 ads                    | NullAdProvider, timeout tests, footer slot                 | AdSense/Playwire isolation + approval                 |
| R08 updates                | contracts/policy, release design                           | Signed GitHub updater from v1.0                       |
| R09 CI                     | .github/workflows/ci.yml                                   | Windows/macOS signed release jobs                     |
| R10 testing                | Vitest, Playwright, Rust, fixtures/benchmark policy        | Real PDF regression/large-file corpus                 |
| R11 locales                | ja/en/ko resources + detection/persistence tests           | New catalogs, plurals, translated tool errors         |
| R12 SEO                    | static localized routes/meta/sitemap + SEO contracts/tests | Actual localized tool content and launch indexability |
| R13 mobile                 | Architecture future boundary                               | No current implementation; later authorization        |
| R14 performance            | budgets/range I/O/cancellation contracts + tests           | Enforced worker/native limits and benchmarks          |
| R15 security               | empty capabilities, CSP, escaping/boundary tests           | Parser/temp/ad isolation/updater verification         |
| R16 documents              | All required root docs + docs/                             | Keep synchronized with code                           |
| R17 agent rules            | AGENTS.md                                                  | Apply every task                                      |
| R18 interruption           | docs/RESUME.md, status/log                                 | Record honest failure/next-action checkpoints         |
| R19 Git                    | DEV branch, conventional checkpoints                       | Preserve main, tested normal pushes                   |
| R20 developer experience   | Root scripts, README, pins and lockfiles                   | Keep fresh install reproducible                       |
| R21 quality                | strict TS, ESLint, Rust forbid unsafe/clippy               | Dependency/API review on additions                    |
| R22 foundation scope       | Shared shells/contracts only                               | No implied PDF capabilities                           |
| R23 self review            | docs/VALIDATION.md review record                           | Repeat before DONE                                    |
| R24 validation             | Required local gates in validation record                  | Hosted CI/target release validation separate          |
| R25 status                 | PROJECT_STATUS.md, DEV_PROGRESS.md                         | Evidence before DONE                                  |
| R26 checkpoint             | git log, final delivery evidence                           | No secrets/generated outputs; no force push           |
| R27 final report           | User delivery summary and status                           | Actual hashes, results, blockers                      |

## Change procedure

For each DEV: enumerate touched IDs, inspect unaffected historical invariants, add regression cases
where behavior changes and record any unsatisfied acceptance criteria. Requirements may be added;
removal or narrowing requires explicit user direction with rationale. Do not silently mark future
features as completed because an interface or placeholder exists.

## DEV-01 historical audit — 2026-10-07

Reviewed R00–R27 against the original master inventory; no feature removed or future requirement
marked implemented merely because it has an interface. Full DEV-01 request is retained at
`dev/DEV-01_REQUEST.md` (sections 0–49 and acceptance criteria).

| DEV-01 requirement group                  | Evidence / implementation                                                                            |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 0–3 verified base/audit                   | f20596c branch ancestry, DEV-00 gate rerun before changes, resume audit log                          |
| 4–10 local pipeline/architecture          | pdf-core additive contracts, viewer/controller, browser source, native grant commands, i18n          |
| 11–19 rendering/navigation/virtualization | DocumentView, CanvasPage, layout/policy/scheduler unit and real Worker E2E                           |
| 20–23 lifecycle/password/errors           | controller/adapter cleanup, password E2E, error fixtures, StrictMode canvas regression               |
| 24–28 warning/offline/responsive/a11y     | central policy, mobile browser/keyboard/drop tests, dialog, native offline smoke                     |
| 29–34 performance/tests/stress            | fixture generator, opt-in real benchmark, 1000-page/open-close/zoom tests                            |
| 35–39 workspace/i18n/SEO/security/mobile  | shared toolbar/sidebar/canvas, JA/EN/KO, unchanged static SEO tests, safe actions, no mobile targets |
| 40–49 coverage/docs/resume/gates/Git      | this audit, viewer docs, status/progress, full gate and final checkpoint evidence                    |

R05/R06/R10/R14/R15 now have real viewer evidence. R07/R08 remain isolated placeholders; AdSense,
Playwire and signed GitHub Releases updater-from-v1.0 obligations are unchanged. R03 full long-term
feature list remains future scope except read-only viewing. R12 retains environment-derived origins,
canonical/hreflang/sitemap and noindex pending launch. R13 has no native mobile implementation.
Native file permissions are the intentional minimal expansion of DEV-00's empty capability, covered
by explicit allowlist/Rust validation tests. No server PDF processing, external document data flow,
ad/updater coupling or arbitrary path/shell command was introduced. Unexecuted release matrix checks
are listed as limitations, not silently passed. DEV-01 completion requires the final Git checkpoint.

## DEV-02 historical audit — 2026-10-08 JST

The accepted original request is indexed in `dev/DEV-02_REQUEST.md` (all sections 0–40 and resume
requirements). DEV-00 R00–R27 and DEV-01 groups were reviewed again. Shared core/network isolation,
static SEO/noindex/env origins, native least privilege, password viewing, 512 MiB source policy,
virtualization/scheduler/cancellation and packaged offline assets remain. No historical feature
was removed and no future master requirement was marked implemented by a placeholder.

| DEV-02 requirements                    | Implementation and evidence                                                                                                                       |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0–2 base/local/baseline                | Verified 5e59bcd ancestry and remote; prior full gate/native baseline before code; no main rewrite                                                |
| 3–5 architecture/non-destructive       | pdf-core mutation contracts; pure editor/management; Worker adapter; original read-only source                                                    |
| 6–11 selection/operations/extract      | editor unit tests; labeled toolbar, modifier/keyboard/DnD tests; real download/reopen and native output                                           |
| 12–14 history/dirty/save               | bounded 50/200000 references, semantic saved snapshot; Cancel/Discard/Save; native/browser targets; cancellation tests                            |
| 15–17 preservation/password/errors     | PDF.js independent embedded-text reopen; geometry/rotation/metadata tests; safe unsupported gates; localized safe error taxonomy                  |
| 18–19 UX/a11y                          | incremental PDFNeko branding, primary open, icon+text, contextual disabled states, extra move disclosure, dialogs/keyboard/contrast/narrow screen |
| 20–21 performance/resources            | 100/500/1000 real benchmark, UI latency/process RSS caveats, pinned drag source within cap, worker lifecycle tests                                |
| 22–24 parity/offline/security          | actual loopback-only Linux native picker/edit/Save As/reopen; read/output grants, no-clobber race tests, CSP and boundary regression              |
| 25–29 fixture/test levels              | synthetic generator + unit/integration/18 browser/native/benchmark suites; independent PDF.js/qpdf validation                                     |
| 30–34 historical/i18n/SEO/mobile/scope | this audit, JA/EN/KO catalogs, unchanged static SEO tests, no mobile/ad/updater/other-tool implementation                                         |
| 35–40 docs/resume/Git/DONE             | four DEV-02 docs, accurate progress/status, final gates and delivery checkpoints (Git log/validation record authoritative)                        |

Known release boundaries: Windows/macOS GUI/signing/installers; heavyweight/scanned/GB capacity;
PDF-UA/text-layer accessibility; automatic hard-crash temp recovery; currently unsupported PDF
structure remapping. These do not masquerade as completed functionality. R03 remaining tools,
R07 AdSense/Playwire isolation and R08 GitHub Releases signed updater from v1.0 are unchanged.

## DEV-03 historical audit — 2026-10-09 JST

Original accepted request: `dev/DEV-03_REQUEST.md`, sections 0–64. This audit preserves DEV-00 R00–R27
and DEV-01/02 obligations. Final executed gate/delivery state is authoritative in DEV_03_VALIDATION
and DEV_PROGRESS; this mapping alone is not a DONE claim.

| DEV-03 sections                                   | Implementation / acceptance evidence                                                                                                                                   |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0–2 privacy/base/baseline                         | 4c1fe3a ancestor; baseline 110 TS/9 Rust/18 browser plus real offline; no history rewrite                                                                              |
| 3–7 architecture/intake/Merge                     | pdf-core composition contracts, CompositionPlan/Controller, Workspace/PagePlan; multiple picker/drop, source/page reorder/add/remove, save/reopen E2E                  |
| 8–10 Split/presets/preview                        | strict custom grammar, per-page/every-N/selected modes, output counts/names, pagination and high-output warning; planner/E2E/stress                                    |
| 11–16 output/naming/jobs/validation               | Worker-based local ZIP or native scoped folder; portable names/collisions; progress/cancel, fingerprints, output reparsing/hash validation; exact PDF.js/qpdf reopen   |
| 17–23 compatibility/catalog/links/outlines/labels | compatibility inspector and composition serializer; Office-like fixture, exact destinations/annotations/labels/hierarchy tests; absent target warning                  |
| 24–29 forms/signatures/reasons/password/metadata  | explicit capability codes, AP presence/classification, signature/ByteRange/Perms safety, JA/EN/KO explanations; existing password viewer remains; Info/XMP policy      |
| 30–34 everyday UX/notifications                   | primary open then save, simple source flow, advanced page disclosure, labeled controls, contextual states, no promotional/rating/review/login modal                    |
| 35–37 Actual Size/autostart/distribution          | Viewer zoom regression retained; Actual Print Size future, autostart OFF, associations explicit opt-in, Setup.exe + Portable in master/follow-up/release gates         |
| 38–43 a11y/responsive/performance/limits          | keyboard reorder/selection, focus/dialogs/contrast/reduced motion, 390px layout test; 2/10/50-source and 100/500/1000-page benchmarks, Worker cleanup; limits retained |
| 44–45 security/attachments                        | CSP/exact native ACL/boundary checks; bounded malformed traversal, unsafe action/attachment refusal, no-overwrite private staging; no document network data            |
| 46–49 fixtures/unit/integration/Office            | generated public corpus + parser/controller/ZIP tests; Office-like common catalog/link regression, independent content/destination mapping                             |
| 50–53 browser/native/offline/i18n                 | real Worker E2E, native multi-picker/Save As/folder/qpdf/collision/cancel; actual isolated Linux network; JA/EN/KO typed catalogs                                      |
| 54–56 SEO/claims/recovery                         | static env-derived localized SEO/noindex unchanged; no launch claim, no fake Desktop URL; crash recovery explicitly future                                             |
| 57–61 audit/scope/docs/resume/Git                 | this coverage map, five DEV-03 docs, accurate interruption log; tested normal DEV branch checkpoints; no main changes                                                  |
| 62–64 acceptance/report/quality                   | final gate and delivery ledger in DEV_03_VALIDATION/DEV_PROGRESS; no DONE before all criteria                                                                          |

No core entitlement limits, cloud fallback, document upload, ad/updater coupling, mobile app, auto-start,
file association, unsolicited popup or automatic watermark was introduced. Future watermark is explicit
user action only. Ordinary usefulness/clarity better than Acrobat is a design objective, not a measured
marketing claim. AdSense/Playwire isolation and signed GitHub Releases updater from v1.0 remain required.

Forms remain view-only until widget/page/inherited-field remapping, appearance streams and field-name
collision handling are independently verified. Tagged PDFs, layers/attachments, complex catalog features,
heavy scans/GB/native streaming, print calibration, crash recovery and Win/macOS distribution remain
explicit future work. The supported compatibility range expanded without deleting earlier functionality.
DEV-04 automatic PR + conditional merge policy is not retroactively applied to DEV-03.

### Confirmed local-only/settings audit — 2026-10-09 JST

- R01/R05/R06: **LOCAL-ONLY PDF PROCESSING** is explicit in master/architecture/AGENTS/workflow docs.
  No processing backend, document upload/storage server, PDF-job database, external OCR/Office API or
  remote signing fallback. Future engines remain local; own processing-server cost target is zero.
- R07/R15: network providers have no document imports/handles; no PDF bytes/objects/content/filename/
  metadata/thumbnail access, no ad-view requirement, feature gate or free-user watermark. Current
  providers are inert; network failures cannot block the actual offline Desktop tests.
- Current controls are functional: locale detection/switch/persistence, zoom and Split mode/ranges/
  count/name are tested through resulting behavior/output. Future settings require equivalent tests,
  not inert UI. Settings persistence is only promised where documented; no PDF persistence was added.
- Rechecked code for PDF upload/API/network entry points and broad native permissions; no new route,
  processing server or document network path found. Existing boundary/CSP/privacy tests stay enforced.

DEV-03 final acceptance: DONE. Source 957def2 pushed with remote SHA equality and clean tree; full
175 TS/14 Rust/26 browser gate, bundled native build, actual offline 10/16/15 checks and composition
benchmarks PASS. Final documentation checkpoint records completion without changing tested source.
No unresolved DEV-03 requirement blocker; the explicit future/release obligations above are preserved.

## DEV-04 historical and scope audit — 2026-10-11 JST

Reviewed DEV-00 R00–R27, DEV-01 Viewer, DEV-02 page management/history/output and DEV-03 Merge/Split
against the complete original DEV-04 request. No master feature inventory was removed. Current
acceptance evidence is in DEV_04_VALIDATION.md, with geometry architecture and raw benchmark/native reports.

| DEV-04 request groups                     | Implementation / evidence                                                                                                                                                     |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0–6 state recovery, reuse, geometry model | Existing 2770611 foundation preserved; Git/status/remote audit; raw box inheritance, physical units, rotation/origin/UserUnit tests                                           |
| 7–11 Crop                                 | Visual/keyboard corners, numeric margins/reset/preview, current/selected/multiple/all; atomic mixed-size validation; non-destructive CropBox output                           |
| 12–17 Resize, annotations, destinations   | Exact presets/custom/units/orientation; uniform contain or centered canvas-only; affine content/appearance geometry, coordinate links/bookmarks, precise unsafe-case refusals |
| 18–24 generated pages/integration         | Source/generatedBlank discriminant, bounded count and positions, dimensions, reorder/rotate/duplicate/extract/history/dirty, shared rendering/output                          |
| 25–30 output and correctness              | Local Web download/native Save As; all boxes/content/annotations reparse, PDF.js/qpdf, original protection and preview parity across four rotations                           |
| 31–34 tests and native                    | TS/Rust/full browser gate, bundled native build, actual offline Linux Viewer/Page/Composition/Geometry; actual Windows/macOS GUI retained in release matrix                   |
| 35–37 performance/resources               | 100/500/1000 real geometry/export/reopen benchmark, bounded DOM, heartbeat/heap/RSS caveats, export cancel and zero Workers/canvases after close                              |
| 38–44 UX/i18n/security/compatibility      | JA/EN/KO, keyboard/focus/error associations/narrow/high-contrast, same output adapters/CSP/grants; local-only audit; supported prior structures retained                      |
| 45–47 historical docs/resume              | Living documents updated; original request retained; checkpoint commands/results/remaining delivery recorded                                                                  |
| 48 onward Git delivery                    | Normal DEV branch commit/push, exact remote SHA, one PR, all checks/no conflicts then merge commit; no forced push or protection bypass                                       |

R01/R03/R05–R08/R12/R13/R15 invariants remain: no backend/upload/storage server, no account/paywall,
no forced watermark or promotional/rating popup, no ads/updater/telemetry access to documents; static
SEO/noindex preserved, no mobile implementation. Future Actual Print Size/calibration, crash recovery,
forms appearance expansion, signature preservation, Setup.exe + Portable, autostart OFF, explicit file
association and signed GitHub Releases remain obligations, not newly claimed features. DEV-05 design,
adaptive performance and low-spec Windows policies are deferred as instructed. The user-confirmed
DEV-03 download success on another physical PC removes the unconfirmed one-PC report as a mandatory
DEV-04 blocker; newly reproducible regressions remain actionable.

## DEV-05 historical and current requirement audit

Authoritative request: [DEV-05 request](dev/DEV-05_REQUEST.md). Previous DEV-00–04 entries above
are historical evidence; their future inventory is retained. DEV-05 supersedes only the previously
deferred image-conversion/design/adaptive-policy scope, not Office/OCR/compression/content editing.

| Request group                      | Implementation and evidence                                                                                                                    | State                                       |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Recovery and original requirements | Existing branch preserved; actual main 15ff40d; all three reference documents/five images retained with provenance                             | A                                           |
| Image → PDF                        | Local Worker, JPG/PNG/WebP, picker/drop, order/add/remove, original/A4/Letter/custom, orientation/margins/fit/cover, exact preview/output      | A focused                                   |
| Orientation/color/originals        | EXIF 1–8 pixel fixtures, JPEG byte preservation + RGB ICC, PNG alpha, lossless decoded WebP, explicit unsupported-color refusals               | A focused                                   |
| PDF → image                        | Exact DPI/quality/codec, current/selected/range/all, physical Crop/Rotate/UserUnit and blanks, original editable history retained              | A focused                                   |
| Local output                       | Existing Web download/CRC ZIP and scoped native Save As/folder/no-clobber; actual decoded output and independent PDF reparsing                 | A, 69 offline native checks                 |
| Errors/cancellation/lifecycle      | Worker abort/deadline, invalid/animated/oversized input, batch intake rollback, cleanup/cache invalidation, retry/native close guard           | A focused                                   |
| Official design                    | Shared calm blue/white controls, clear open/drop and save, contextual panels; Home/Viewer/Merge/Split/conversion/Desktop comparison evidence   | A focused                                   |
| Accessibility/localization         | JA/EN/KO typed catalogs, real keyboard, focus, 390px no-overflow, existing narrow/forced-colors/zoom regression                                | A focused                                   |
| Adaptive performance               | Bounded scheduler/queue/cache/prefetch, first preview, serial decode, pressure reduction, unchanged-page reuse, explicit resource errors       | A, five benchmarks and matched before/after |
| Security/privacy                   | Local engine boundaries, no runtime dependency/ad SDK/telemetry, narrow blob preview CSP and native picker grant, no document network requests | A, boundaries/offline/advisory audit        |
| Existing features                  | Viewer/password/history/page tools/Merge/Split/geometry preserved; legacy suite retained, drag automation updated for taller toolbar           | A, 227 TS / 16 Rust / 53 browser            |
| Delivery                           | Source 452cc1e / docs 0cb5a77 pushed/verified; four hosted checks pass, PR #10 CLEAN; final documentation CI and merge checked at delivery     | C                                           |
| Physical Windows/HiDPI/low-RAM     | No suitable Windows GUI supplied; reproducible manual matrix in TESTING.md and RELEASE_CHECKLIST.md                                            | D release hardware gate                     |

The audit found and corrected partial image-intake rollback, image-workspace OS close confirmation
and dirty PDF mode-switch integration. The existing one-PC DEV-03 download report remains unconfirmed;
user-confirmed success on another PC and current download tests stand. No download redesign was added.
R00–R27 local-only/free/no-promotion/no-watermark/network isolation/SEO/static build/desktop principles
are retained. No missing prior feature was removed to make this milestone green. Forms/signatures/
unknown catalogs remain explicit mutation refusals; future Office/OCR, Actual Print Size calibration,
crash recovery, signed Setup.exe/Portable and updater requirements are still future release obligations.

## DEV-06 acceptance map — 2026-10-13

A = implemented and directly verified; B = implemented, final gate pending; C = partial; D = absent;
E = reproducible defect. Current feature evidence is A below; final local whole suite passed; hosted delivery status remains
in DEV_06_VALIDATION.md. No known C/D/E mandatory feature remains. Hardware limitations are explicit.

| Request                       | State / implementation                                                          | Evidence                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Recovery / preserve DEV-05    | A; base dc40108 / PR10; one existing checkout, no reset/rewrite                 | Git log/status, request and resume docs                                                              |
| Real selection/copy           | A; official PDF.js 6.4 TextLayer, canvas-identical transforms, native selection | Mouse drag + actual clipboard, multiple lines/adjacent mounted pages, exact ToUnicode strings        |
| JA/KO/EN, Unicode, no text    | A; source strings preserved, match-only NFKC/case/whitespace mapping, no OCR    | CJK real fonts, fullwidth/ligature/decomposed ToUnicode fixture, vector-only PDF                     |
| Whole-document search         | A; progress/current/count, previous/next, highlight/scroll, close/cancel        | Real 100/500/1000-page count/results; item boundaries, multiline, no-match                           |
| Search lifecycle/memory       | A; bounded cache/queue/results/page extraction, abort on edit/replace/close     | Async cancellation unit/E2E, bounded DOM/heap/Workers benchmark, native cleanup                      |
| Navigation/edit integration   | A; first/last/previous/next/input/thumb, reused logical pages                   | Reorder/delete/duplicate/rotate/Crop/Resize/blank/Undo/Redo and stale-result tests                   |
| Precision zoom                | A; fit-width/page, legacy100%, manual, print modes                              | Real geometry/selection/HiDPI, invalid input math, available viewport layout                         |
| Actual Print Size             | A for implementation/calculation; physical hardware unverified                  | A4/A3/Letter/custom/UserUnit/rotation tests, ruler persist/reset/environment change; honest warning  |
| Design/JA/EN/KO/accessibility | A for automated/shared UI; real screen reader unverified                        | 390px locale/forced-colors, focus/scoped shortcuts, aria live, screenshot/reference comparison       |
| DEV00–05 preservation         | A on executed local regression; final full local gate passed                    | Legacy unit/browser/native output tests, qpdf/reopen/CRC/image tests, dirty/original unchanged       |
| Local-only/security           | A; no new permission/library/network path, calibration numbers only persisted   | Boundary lint, no external requests/document persistence, offline native isolation, dependency audit |
| Docs / performance            | A; architecture/user guide/validation/benchmark/request and raw evidence        | Same-host before/after, costs as well as gains, coverage and release checklist                       |
| GitHub delivery               | B until final commit/remote/CI/merge verification                               | PR and Git authoritative; no bypass or premature merge                                               |

Historical DEV00–05 audit: foundation local-only/ad/updater separation and future inventory preserved;
DEV01 viewer/password/virtualization, DEV02 edit/history/save protection, DEV03 Merge/Split/ZIP, DEV04
geometry/annotations/links/bookmarks and DEV05 image conversion/design/adaptive policy retain their
existing regression suites and fail-safe compatibility rules. No processing engine was replaced.
Prior download and Web drop reports are not assumed global bugs. Real input/output assertions remain.
No newly discovered data corruption, security defect or required feature regression is deferred.
OCR, broader PDF/UA, signing, Office, installers/updater and other inventory items remain separately
authorized milestones; this audit does not assert those future features are implemented.

DEV-06 source19928c1 hosted CI38376547534 also passed all233TS/16Rust/70Browser checks without flakiness.
Final documentation and conditional delivery are tracked in PR #11; no source behavior changed on resume.

## DEV-07 final local requirements audit

The complete20-section [request](dev/DEV-07_REQUEST.md) is preserved. A means implemented and
locally verified; B means delivery awaits remote evidence. No mandatory C/D/E item remains known.
Platform limitations are explicit release follow-up, not passed tests.

| Request                         | State | Implementation / executed evidence                                                                                                                   |
| ------------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1–2 recovery/reuse              | A     | Preserved diffs, original main/PR baseline, attached instructions; shared contracts/adapters/history                                                 |
| 3–4 addition/edit/style/wrap    | A     | Click placement, Apply/Cancel, selection, pointer/keyboard move/resize/delete/duplicate; exact glyph preview/output; browser10 and integration12     |
| 5–6 fonts/languages/IME         | A     | Licensed local CJK/Serif subsets; PDF.js and Poppler Unicode/fonts/pixels; synthetic composition; physical OS IME unverified                         |
| 7–9 coordinates/UX/page history | A     | Source affine mapping, four rotations, nonzero Crop origin, UserUnit, Resize, blank/reorder/extract/duplicate/delete, shared undo and dirty guard    |
| 10 vector output/compatibility  | A     | Existing streams/reference gates; reparsed fonts/content; qpdf, PDF.js and Poppler independent checks; native Save As/reopen                         |
| 11 design/locales/accessibility | A     | Shared contextual inspector, labeled controls/focus, JA/EN/KO narrow screenshots, pointer and keyboard tests; manual assistive-tech follow-up        |
| 12 performance/budgets          | A     | Queue16, one parser Worker, preview/history budgets, virtual DOM;100/500/1000 pages and5 conservative repeat sessions; same-host baseline documented |
| 13 local-only/dependencies      | A     | Fixed local font allowlist, no document transfer or permission expansion; audit clean, browser privacy assertions and native empty routes            |
| 14–16 integration/gates         | A     | 248 TS /16 Rust /81 browser; builds;92 offline Linux native; existing Merge/Split/geometry/conversion/reading regressions retained                   |
| 17–18 audit/docs                | A     | Historical coverage below retained; architecture/provenance/guide/design/benchmarks/validation/resume updated                                        |
| 19–20 hosted delivery/report    | B     | Source normally pushed; PR #20 exists. CI correction locally verified; exact-head CI, conditional merge/report pending; no premature DONE claim      |

DEV00 foundation/local-only boundaries, DEV01 file/password/viewer lifecycle, DEV02 pages/history,
DEV03 Merge/Split and compatibility, DEV04 geometry, DEV05 conversion/design and DEV06 reading/search/
calibration remain represented in full regression sources and native reports. No discovered prior
corruption/security failure is deferred. Advanced source-text rewrite, installer/updater and DEV08
remain outside this request. Platform/corpus/soak enhancements are tracked in PDFNEKO_FOLLOWUP.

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

## DEV-16 security coverage

| Requirement                                       | Evidence location                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Standard AES-256 and permission round trip        | `tests/e2e/document-security.spec.ts` and [DEV-16 validation](DEV_16_VALIDATION.md)   |
| Authenticated metadata editing and scoped removal | `tests/integration/document-security.test.ts` and [metadata support](PDF_METADATA.md) |
| Signed and special-document protection            | [Compatibility scope](PDF_ENCRYPTION.md) and [security review](DEV_16_SECURITY.md)    |
| Actual native open and Save As                    | `tests/native/windows_security.mjs`                                                   |
| Browser resources, cancellation and scale         | [DEV-16 benchmark](DEV_16_BENCHMARK.md)                                               |
