# Project status

## BETA-04 — Limited public release

**READY_WITH_LIMITATIONS / LIMITED_RELEASE_PUBLISHED** following acceptance on
`dev/beta-04-release-preparation`, based on Main
`32b9517715c8e0806967c15abfa0e7c56066f91e`. The desktop version and localized
OCR review and batch guidance have been updated for `0.1.0-beta.4`.
The exact offline Beta 4 installer, Beta 3 upgrade, 608 foundation tests,
actual installed PDF and OCR regression, independent PDF and reader checks,
31-minute OCR lifecycle, repeated performance and security checks passed
within the verified Windows 10 Pro x64 scope with existing WebView2.
Difficult OCR, reader-specific reading order, slow-CPU feedback, physical
hardware and clean-runtime installation retain documented limitations.
PR [#52](https://github.com/Raccoon26/Project-PDF/pull/52) merged at
`7b2281f4b5270e90f013a31506b775d13dbfdec7` with all applicable hosted checks
passing before and after merge. The owner approved limited publication on
2026-12-21. [Beta 4](https://github.com/Raccoon26/Project-PDF/releases/tag/v0.1.0-beta.4)
was published at 10:51:14 UTC with the verified offline setup, checksums,
SBOM, notices and manifest. All five public downloads matched their local
sizes and digests. Beta 1–3 remain available. Website deployment and DEV-25
require separate authorization. See [validation](docs/BETA_04_VALIDATION.md),
[storage audit](docs/BETA_04_STORAGE.md) and
[localized installation and release record](docs/WINDOWS_BETA_04.md).

## DEV-24 — Advanced OCR layout and batch

**READY_WITH_LIMITATIONS for local acceptance** on
`dev/dev-24-advanced-ocr-layout` from Main `e537528`.
The shared OCR workspace has an opt-in layout Worker, region review,
cell recognition, mixed-direction font output and a sequential local
batch workflow. The original DEV-23 recognition and Save As path remains
available. The final foundation gate passed 608 tests. Independent table
extraction, irreversible OCR redaction, repeated normal-condition UI
performance and the final offline Windows installed workflow passed.
Automatic classification and difficult scan recognition, external-reader
whole-copy order, 4× CPU-throttled feedback and untested hardware remain
limited. Hosted checks and applicable repository rules govern delivery.
See [DEV-24 record](docs/DEV_24_OCR_LAYOUT.md).

## DEV-23 — Searchable PDF text layer

**READY_WITH_LIMITATIONS** for local acceptance on
`dev/dev-23-searchable-pdf` from Main `9610b9c`. The OCR viewer exports a
verified searchable copy through Save As. All 583 local tests, the offline
Windows installed workflow, independent PDF validation, permanent redaction
and normal-rate UI performance passed. Chrome reverses the full-copy order
of Japanese vertical columns. Difficult scan recognition, protected source
structures and untested viewer or hardware combinations remain limited.
See [DEV-23 searchable PDF](docs/DEV_23_SEARCHABLE_PDF.md) for evidence.
Hosted checks and applicable repository rules govern the Main merge.
PR #50 initially failed Linux Poppler reading-order extraction. The
original-space row correction at `a362228` passed both hosted Foundation
runs, PR Windows Packaging, the final local gate and the installed QA
workflow. PR #50 was merged as `e537528` and is the DEV-24 base.

## DEV-22 — OCR preprocessing and region recognition

**READY_WITH_LIMITATIONS** for local acceptance on
`dev/dev-22-ocr-preprocessing` from Main `1ff80e9`. Automatic, original and
custom preparation, before/after preview and region OCR passed 569 tests
and an offline Windows 10 Pro x64 installed run. The benchmark met the
normal CPU feedback gate. Difficult ruby and automatic whole-page reading
order on mixed-direction scans remain limited. Hosted checks and repository
rules still apply before merge. See [DEV-22 OCR](docs/DEV_22_OCR.md).

## DEV-21 — Multilingual and vertical OCR

**READY_WITH_LIMITATIONS** on `dev/dev-21-multilingual-ocr` from `286fbe5`.
The implementation includes pinned Fast models, horizontal presets,
vertical Japanese and result invalidation. The Fast/Best comparison,
559-test foundation gate, installed Windows offline run and package
integrity check completed. The 42-batch performance matrix met the normal
UI gate. Difficult Japanese print, mixed writing directions and ruby
remain recognition limits. Hosted checks and repository rules apply
before merge. See [DEV-21 OCR](docs/DEV_21_OCR.md).

## DEV-20 — Local OCR foundation

Local acceptance passed on `dev/dev-20-local-ocr` from Main `a9fb32c`.
The shared viewer recognizes English text in scanned PDF pages and supported
local images, shows page regions and copies the result. All 552 foundation
tests passed. A focused rerun verified the corrected scan notices and the
final Windows installer completed the offline OCR workflow. See
[scope](docs/DEV_20_OCR.md), [validation](docs/DEV_20_VALIDATION.md) and
[benchmarks](docs/DEV_20_BENCHMARK.md) for the delivery status.

## DEV-19 — Beta 3 preparation and stabilization

**READY_WITH_LIMITATIONS for local acceptance** on
`dev/dev-19-beta-03-release-preparation` from Main `f517643`. The local
gate passed 541 tests. The exact Beta 3 Windows setup passed the offline
product suites, Beta 2 upgrade, setup recovery, Defender scan and digest
verification. The verified scope is Windows 10 Pro 22H2 x64 with WebView2
Evergreen already installed. The approved offline installer is available
in the limited public Beta 3 prerelease. The delivery PR records the
same-package soak, final storage and hosted checks. [GitHub prerelease](https://github.com/Raccoon26/Project-PDF/releases/tag/v0.1.0-beta.3) ·
[Delivery PR](https://github.com/Raccoon26/Project-PDF/pull/45) ·
[Installation guide](docs/WINDOWS_BETA_03.md)

## DEV-18 — Performance and resource optimization

**READY_WITH_LIMITATIONS for local acceptance** on
`dev/dev-18-perf-01` from DEV-17 Main `1126683`. The shared product
batches eligible large Redaction edits, limits scroll and progress
updates and reduces redundant security and image work. All 540
Foundation tests and the native Windows offline workflows passed. The
1,000-page Redaction median was 24.79 → 5.51 seconds. CPU-throttled
UI challenge targets and hardware coverage are documented in
[validation](docs/DEV_18_VALIDATION.md) and the
[matched benchmarks](docs/DEV_18_BENCHMARK.md). The delivery PR records
the GitHub and merge results.

## DEV-17 — Permanent redaction and sanitization

**READY_WITH_LIMITATIONS for local acceptance** on
`dev/dev-17-redaction-sanitization` from DEV-16 Main `08f6739`.
The shared workspace removes marked page content, offers selective cleanup
of hidden data and verifies the fresh PDF before Save As. The local
Foundation gate passed all 537 tests. Bundled Windows WebView2 and
independent PDF checks passed in their documented scope. See the
[validation record](docs/DEV_17_VALIDATION.md) for evidence, limitations
and the hosted delivery gates.

## DEV-16 — PDF security and metadata

**READY_WITH_LIMITATIONS for local acceptance** on
`dev/dev-16-encryption-permissions-metadata` from DEV-15 Main `056d8eb`.
The shared security workspace implements local AES-256, owner-authorized
protection changes and document Info/XMP editing. All 518 local tests passed.
The [validation record](docs/DEV_16_VALIDATION.md) captures Windows, independent
reader and performance results. The delivery PR records the hosted checks
and merge decision. See [resume commands](docs/RESUME.md).

## DEV-15 — PDF compression

**READY_WITH_LIMITATIONS for local acceptance** on `dev/dev-15-pdf-compression`,
based on merged DEV-14 `67cbeaf` (PR #38). The shared Web and Desktop
workspace offers lossless optimization, optional image compression,
target sizes, verified preview and file saves. All 504 local checks passed,
including the existing regression suite. Real Windows and independent PDF
checks are recorded in the [validation record](docs/DEV_15_VALIDATION.md).
The delivery PR records hosted checks and the merge decision. See
[resume commands](docs/RESUME.md).

The post-merge HiDPI follow-up preserves the compression preview's visible
page size at the selected zoom. Its 505-test local gate and Windows rerun
passed. See the [follow-up evidence](docs/DEV_15_VALIDATION.md#post-merge-hidpi-recovery).

## DEV-14 — Advanced AcroForms

**READY_WITH_LIMITATIONS for local acceptance** on `dev/dev-14-advanced-forms-compatibility`,
based on merged DEV-13 recovery `080484c` (PR #37). Page copies and new pages
can be edited before saving. Widget moves, inherited field attributes and
appearance preservation now use the same output graph. The 492-test local
gate, real Windows WebView2 workflow and independent PDF checks passed.
The delivery PR records the hosted checks and merge outcome. See the
[validation record](docs/DEV_14_VALIDATION.md) and
[resume commands](docs/RESUME.md) for the current evidence and delivery gates.

## DEV-13 — AcroForms

**READY_WITH_LIMITATIONS for local acceptance** on `dev/dev-13-acroforms`, based on merged DEV-12B
`a974f8437beb3a4a50f5d73408d4b1d6dae0b47d` (PR #36). Standard form
filling, creation, local data exchange, and selective flattening use the
shared viewer and the preserving mutation path. The recovery adds field
and widget remapping for ordinary AcroForm page edits and composition.
The earlier BLOCKED status recorded absent structural remapping and
incomplete interoperability and performance evidence. The local
Foundation gate now passes 481 tests. The
[validation record](docs/DEV_13_VALIDATION.md) tracks cross-reader,
Windows and performance acceptance and the remaining device limits.
The delivery PR records the required hosted CI and merge results.

## DEV-12B — Interface polish and control verification

**Local acceptance passed** on `dev/dev-12b-ui-completion`, based on Main `5e84523`
(DEV-12A, PR #35). The compact document workspace has a labeled workspace
selector. The viewer measures the viewport before creating render tickets and
isolates unchanged page surfaces from scroll updates. The 460-test local gate,
native Windows workflows and active capture audit passed. Performance tails
and physical-device coverage are recorded in the [validation record](docs/DEV_12B_VALIDATION.md).
The delivery PR records exact-head hosted checks and merge status.

## DEV-12A — Shared interface and interaction quality

**Local acceptance passed** on `dev/dev-12a-global-ui-ux` from `ddcbcc2`
(DEV-12). The shared interface passed 313 TypeScript, 18 Rust and 121 browser
tests plus native Windows verification. See the
[validation record](docs/DEV_12A_VALIDATION.md). The delivery PR records
exact-head hosted checks and the merge status.

## DEV-12 — Visual signatures and digital signature protection

**Local acceptance passed** on `dev/dev-12-signatures` from `47f0ccc`
(DEV-11, PR #33). Visual signature groups, the optional local library and
read-only digital signature reports passed 311 TypeScript, 18 Rust and 115
browser tests. The [verification record](docs/DEV_12_VALIDATION.md) covers
independent PDF, Windows and performance checks. The delivery PR records
exact-head hosted checks and the merge status.

## DEV-11 — Page decorations

**Local acceptance passed** on `dev/dev-11-watermarks-page-numbers` from DEV-10
merge `f4995fa`. Watermarks, printed page numbers and running fields support
local save, reopen and shared Undo/Redo. The local gate passed 307 TypeScript,
18 Rust and 111 browser tests. The [validation record](docs/DEV_11_VALIDATION.md)
covers Windows, independent readers and resource measurements. The delivery PR
records the exact-head hosted checks and merge status.

## DEV-10 — PDF navigation

**Local acceptance passed** on `dev/dev-10-links-outlines-labels`, based on
DEV-09 merge `d3c2f48`. Link editing, bookmarks, named destinations and page
labels share the local Save As and Undo/Redo paths. The
[DEV-10 record](docs/DEV_10_VALIDATION.md) records local checks, including
Windows, independent PDF parsing and resource measurements. GitHub records
the exact-head checks and subsequent merge decision.

## DEV-09 — PDF annotations and freehand ink

**Local acceptance passed.** Branch `dev/dev-09-annotations-ink` starts at the published BETA-02
Main merge `a2df0200071801a350490ecf2e2d57cee7148523`. The shared editor creates all
five annotation types, supports property edits, note and ink movement and shared
history, and writes standard PDF appearances through the local mutation Worker.
Local `pnpm check:all` passed with 296 TypeScript, 17 Rust and 106 browser tests.
Windows native acceptance, independent PDF checks and resource measurements are
recorded in [DEV-09 validation](docs/DEV_09_VALIDATION.md). GitHub Actions and the
delivery PR record the hosted checks and merge outcome.

## Windows Desktop BETA-02

The published beta.1 image-placement failure was reproduced in the Windows NSIS install with a
delayed codec Worker. A second reproduction found that the native intake rejected ordinary JPEGs
by using a PDF chunk-read allowance as the whole image budget. The corrected flow uses the device
memory policy, inserts one image on the page captured at import start
and selects it for editing. The exact `a1a5287` candidate passed the Windows 10 installed-app
test, independent PDF validators and the source and hosted workflow gates. It is retained under
`.dev/artifacts/beta02/offline`. Workspace setup and cleanup now follow the Git root.

On 2026-12-10 JST the owner approved a limited public prerelease for Windows 10 Pro x64
(22H2, build 19045) with WebView2 Evergreen already installed. Reuse the verified offline
installer. Windows 11 x64, Windows Arm64, first offline installation without WebView2,
4/8 GiB and extended low-end use remain follow-up compatibility items. The online and
Portable trials stay outside this release.

Delivery uses [PR #27](https://github.com/Raccoon26/Project-PDF/pull/27). Check exact-head
Push and PR CI, applicable GitHub merge requirements, and the merged Main workflows before
publishing. The installer manifest records its original source commit.

`dev/windows-beta-hardening` starts at Main `754d6e6`. The published beta.1 remains the
baseline. The clean `41a6b24` checkpoint produced a 309.96 MiB offline installer and a
27.43 MiB online trial. Local Windows 10 installation, installed mixed editing, independent
PDF checks and the repeated full source gate passed. The 9.76 MB paired exports were
byte-identical. The first 4 and 8 GiB LTSC overlays stopped before recording
installer execution. The offline guest showed an expired Windows evaluation.
[BETA-02 evidence](docs/WINDOWS_BETA_HARDENING.md) · [Release gates](RELEASE_CHECKLIST.md)

## Windows Desktop Beta

Windows packaging is on `dev/windows-desktop-beta`, based on DEV-08 merge `8ce207b`.
DEV-08 merged through [PR #25](https://github.com/Raccoon26/Project-PDF/pull/25) and
[Main CI](https://github.com/Raccoon26/Project-PDF/actions/runs/45059998654) passed.
The first `0.1.0-beta.1` x64 NSIS candidate uses the PDFNeko identity, local assets and the embedded
Microsoft Evergreen offline installer. Windows installation, removal and reinstall, mixed native
PDF editing, output validation and the Windows foundation gate passed. The remaining release
evidence and delivery gates are tracked in [Windows Desktop Beta](docs/WINDOWS_BETA.md) and the
[release checklist](RELEASE_CHECKLIST.md).

The packaging source `9cf4bf4` also fixes the shared-history race found during text resize
reflow. Its rebuilt installer and Windows source gate have been verified on the local host.

## DEV-08 Windows continuation — 2026-11-22 and 2026-11-23 JST

The existing DEV branch is recoverable at `dbb5c0d`. The workspace expands the virtualized page
viewport, preserves object selection during scrolling, and supports local image drops. Windows
WebView2 opened, edited, saved and reopened a 100-page synthetic document with user assistance
at the native dialogs. Independent validators confirmed its image, vector and multilingual text
output and the original page streams. See [validation](docs/DEV_08_VALIDATION.md) and
[Windows development](docs/WINDOWS_DEVELOPMENT.md) for what was exercised. Delivery stays
in progress until the final source, hosted checks and merge are confirmed.

The final Windows candidate passed the full browser and Windows Tauri build gates. The
independent WebView2 run used the actual Windows open and save dialogs, exercised mixed object
editing, reopened the saved PDF and restarted the app. The scroll fix preserves page position
when the contextual inspector resizes the workspace. Exact hosted acceptance and the merge SHA
are tracked through the DEV-08 pull request and GitHub Actions.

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

Updated: 2026-10-25 JST. Git and the live PR are authoritative.

## DEV-07 — local acceptance complete; final delivery IN PROGRESS

Existing branch `dev/dev-07-pdf-text-editor`, PR #20. Source `2631b5ee11d7b6d657b542f5410968d1d271210e`
is normally pushed/remote verified; push39920523885 and PR39920528983 both pass263 TS /16 Rust /82
Browser plus Web/Desktop/native builds. Node20/DEP0169 are absent and pnpm/Rust caches restore.
The final readiness regression adds one browser case; its83-case head still requires both hosted events.

Fresh local acceptance: full263 TS/format/lint/types/boundaries/both production builds;83 Browser E2E
passed twice independently (166 cases, no failures/retries/flakes). Final core12, post-edit10 and
stage-readiness10 repetitions pass. Real PDF/font/Unicode/pixel/reopen, DEV00–06 regression, large-page
virtualization, actual output benchmarks and4x CPU/repeated resource cleanup pass. Failed attempts
and their causes remain in [CI recovery](docs/DEV_07_CI_RECOVERY.md); they are not counted as passes.

Fixes cover Node24 action/bootstrap, Error-reason stream acknowledgement/session drain, hydration/
keyboard readiness, stable page-local highlights, bounded search work and distinct render/edit-check
readiness. No feature, existing assertion/deadline, dependency, permission, lockfile or privacy boundary
was removed or relaxed. Final diff/docs/checkpoint and exact-head Push+PR CI precede conditional normal
merge; verify main CI and preserve the DEV branch. DEV08/installers/releases are not started.

Local Windows native compilation remains environment-blocked by missing MSVC link.exe. Hosted Linux
Rust16/Tauri bundled debug build pass. Fresh native GUI is unrun; prior92 offline Linux checks are
historical. Windows/WebView2, physical IME/manual assistive technology remain unverified. Visible
nonblocking upstream bootstrap notice, RustSec INFO2 and tool diagnostics are classified in recovery.

## Historical DEV-07 checkpoint — 2026-10-15 UTC

Existing work is preserved on `dev/dev-07-pdf-text-editor`. DEV-06 base and remote main
at recovery: `bedc6b7d403dec37651b11a9fed2419eec0aa0a0`.
Terminal, files, attached instruction and GitHub preflight PASS. Source `23bbeeae94f5e821bcb3b5e452b24d32c7ff3105` pushed/verified; PR #20 exists;
new unrelated Dependabot PRs are not DEV-07 evidence and were not modified.

- A: shared Web/Desktop real vector text editor, licensed embedded/subset fonts, JA/KO/EN/Unicode,
  coordinates, page/history/search/raster integration, local resource limits and actual output checks.
- A: frozen install; full format/lint/types/boundaries/build gate; **248 TypeScript /16 Rust /81 browser**
  PASS (no retries); bundled native build and **92 offline Linux native checks** PASS.
- A: final inspector focus correction verified by lint/types/build, all10 text browser cases and rebuilt
  offline native text10; same-host benchmarks, screenshots, security/dependency and requirements audit.
- B/E: first hosted CI failed one offscreen-page DOM assertion and two intake cases were flaky.
  Both causes reproduced and fixed; focused12 and full248/16/81 local gates now PASS.
  Rebuilt native viewer10 + text10 also PASS offline; exact-head hosted CI remains conditional.
- C/D: no missing implementation requirement known. Actual Windows/WebView2, physical
  OS IME, low-spec hardware and manual screen reader remain explicitly unverified release follow-up.

CJK subset glyph loss was caught by independent rendered-pixel tests and fixed with lossless glyph
padding; output extraction alone was insufficient. No rasterization or test weakening was used.
See [validation](docs/DEV_07_VALIDATION.md), [benchmark](docs/DEV_07_BENCHMARK.md),
[coverage](docs/REQUIREMENTS_COVERAGE.md) and [guide](docs/PDF_TEXT_EDITING.md).
Next: final staged artifact/secret review, commit/push, exact-head CI/PR review and authorized conditional
merge; retain DEV branch and verify main CI. DEV-08/installers/updater remain outside scope.

## Historical DEV-06 completion record

DEV-06 **DONE (implementation and validation)** on `dev/dev-06-text-search-navigation`, based on
DEV-05 PR #10 merge `dc401089ff12e193327a92025cb0306a11cfdeb5`. Source `19928c128872691c865ba13c0d2918b388c2013e` is normally pushed and remote verified;
[source CI 38376547534](https://github.com/Raccoon26/Project-PDF/actions/runs/38376547534) passed (233 TS /16 Rust /70 Browser, no retry/flaky result).
Delivery is tracked by [PR #11](https://github.com/Raccoon26/Project-PDF/pull/11); its final documentation head must pass CI before Merge Commit. DEV-07 is now explicitly authorized; see current status above.

- Official virtual PDF.js TextLayer: real native selection/copy, multilingual and original Unicode.
- Local progressive/cancellable full-document search, precise highlights/scroll, edit-generation cleanup.
- First/last and existing navigation; fit/manual/100% and separate calibrated Actual Print Size.
- Shared compact Web/Desktop reading UI, JA/EN/KO, keyboard/focus/forced-colors/narrow-screen checks.
- Final local gate PASS: frozen install, format/lint/boundaries/types, **233 TS /16 Rust /70 Browser**,
  Web/Desktop production and bundled native build; **82 actual offline Linux GUI checks**. No local flake.
- Same-host before/after and 100/500/1000-page search benchmarks; costs/limitations recorded. Dependency
  audit found no known vulnerabilities; unchanged permissions/dependencies and local-only boundaries.
- Real Windows/WebView2/low-spec hardware, physical ruler accuracy and manual screen-reader matrix
  remain unverified, explicitly separated from Linux/browser evidence. No known mandatory local blocker.

Evidence: [validation](docs/DEV_06_VALIDATION.md), [architecture](docs/DEV_06_ARCHITECTURE.md),
[benchmark](docs/DEV_06_BENCHMARK.md), [reading guide](docs/PDF_READING.md),
[coverage](docs/REQUIREMENTS_COVERAGE.md), [UI comparison](docs/design/evidence/README.md).

## Historical DEV-05 completion record

DEV-05 **DONE (implementation and validation)** on
`dev/dev-05-image-conversion-design`, based on merged main/PR #9 `15ff40d`. First implementation
checkpoint `56f40f5894dc956821df65f7d039d0a7fe93ccf2` is pushed and remote verified; corrective
changes address its CI failures without dropping assertions. Validated source: `452cc1ecb5a0bf862bf81278cf272651bfc61961`. Hosted push/PR CI at `0cb5a77c42aef3187e322204116078cd9e2a9022` is fully green; final delivery is tracked in [PR #10](https://github.com/Raccoon26/Project-PDF/pull/10).

- Local JPG/PNG/WebP → PDF: picker/drop/order/add/remove, EXIF, supported color/alpha, exact
  paper/margins/orientation/fit/cover preview, progress/cancel and real validated Save As/download.
- PDF → PNG/JPEG/WebP: page scopes, quality/DPI, Crop/Rotate/UserUnit, transparent output, local
  ZIP/native folder, original/history preservation and existing password flow.
- Official shared design on Home/Viewer/Merge/Split/conversion/Desktop; actual before/after images,
  JA/EN/KO narrow/keyboard/HiDPI/forced-colors verification; isolated hidden NullAdProvider slot.
- Adaptive bounded cache/queue/prefetch and image workers; first preview priority; pressure and cleanup.
  Same-host/identical-input benchmarks record both increases and reductions, not a universal speedup.
- Latest full local gate: **227 TS / 16 Rust / 53 browser**, frozen install/format/lint/boundaries/types,
  Web/Desktop builds and bundled Tauri native build PASS. Dependency audit: no known vulnerabilities.
- Final actual offline Linux suite **69 checks** (10/16/15/15/13) PASS; reports preserved in docs/validation. Hosted Web/shared and Rust/Desktop checks passed on both push and PR. Actual Windows/WebView2/low-spec hardware is unverified.
- CI at 56f40f5 failed drag viewport and off-screen-page assumptions, plus an early pre-hydration task
  click. Fixes preserve actual output/drag/geometry checks; latest local suite passes all 53 tests.

Evidence: [validation](docs/DEV_05_VALIDATION.md), [architecture](docs/DEV_05_ARCHITECTURE.md),
[benchmarks](docs/DEV_05_BENCHMARK.md), [conversion guide](docs/PDF_IMAGE_CONVERSION.md),
[UI comparison](docs/design/evidence/README.md). This historical checkpoint preceded DEV-06 authorization. DEV-05 is now merged as PR #10 at dc401089ff12e193327a92025cb0306a11cfdeb5; current DEV-06 status is above.

Merge is a milestone, not permanent feature retirement. Required safety/functionality/CI are pre-merge
gates; nonblocking color compatibility, large-image soak, usability and physical Windows refinements
remain tracked in PDFNEKO_FOLLOWUP.md and RELEASE_CHECKLIST.md. Urgent post-merge safety issues use
fix/hotfix reproduction, impact analysis, regression and PR/CI without waiting for a future DEV.

## Historical DEV-04 completion record

DEV-04 **DONE (implementation and validation)** on `dev/dev-04-page-geometry`, based on verified
merged DEV-03 main `da738fe5ba7a716016de67efad70cf4f69a74430` (PR #8). Original request:
docs/dev/DEV-04_REQUEST.md. Source checkpoint `84d2f0e457d5cba89fe11aa7505169649bfa98f2` is committed,
normally pushed and verified against the actual remote SHA. The foundation `2770611` and all prior work
were preserved. Final Git delivery is tracked in [PR #9](https://github.com/Raccoon26/Project-PDF/pull/9);
this document does not pre-claim a merge. Final-head CI and merge-commit verification remain mandatory.

- Visual/keyboard/numeric Crop for current/selected/multiple/all pages; non-destructive content/MediaBox.
- Exact A3/A4/A5/Letter/Legal/custom Resize, mm/in/pt and orientation; uniform Fit or centered canvas-only.
- Generated blanks at before/after/start/end; shared reorder/rotate/extract/history/Undo/Redo/dirty guards.
- All Page Boxes, inherited defaults, nonzero origins, every rotation and UserUnit; vector-safe output,
  supported annotation/appearance/link/bookmark transforms and localized refusals for unsafe structures.
- JA/EN/KO accessible/responsive controls, local Web download and native Save As, output reparse,
  independent PDF.js/qpdf and preview/output pixel comparisons.
- Final local gate PASS: **213 TS / 14 Rust / 37 browser**, format/lint/types/Web/Desktop builds,
  bundled Tauri native build and JavaScript advisory audit with no known vulnerabilities.
- Actual offline Linux **56 checks**: Viewer10/Page16/Composition15/Geometry15. Real chooser, Save As,
  cancellation, qpdf, reopen and original protection. Actual Windows/macOS GUI remains unverified.
- Real 100/500/1000-page geometry benchmark PASS; bounded DOM, no Workers/canvases after close.
  Synthetic measurements and memory caveats are retained in docs/PAGE_GEOMETRY_BENCHMARK.md.
- Hosted CI for source 84d2f0e: both push/PR Web/shared and Rust/Desktop jobs PASS; no local blocker.
  Source did not change after those gates. This final documentation checkpoint records the result.
- DEV-03 download works on another physical PC according to the user; original one-PC cause remains
  unknown, not a mandatory DEV-04 blocker. Working download adapters were not rewritten.

This was the DEV-04 handoff; DEV-05 has since merged and current DEV-06 status is above.
Detailed evidence and remaining release-platform limits: docs/DEV_04_VALIDATION.md.

DEV-03 **DONE** on `dev/dev-03-merge-split`, verified DEV-02 base `4c1fe3a`.
Scope: `docs/dev/DEV-03_REQUEST.md` (sections 0–64), with the confirmed **LOCAL-ONLY PDF PROCESSING** policy.
Source checkpoint `957def22f039bbc55c63cd17e0ecf4f1f6b1df78` passed all final gates, was pushed normally,
and local HEAD == actual remote SHA with a clean working tree was verified. This final documentation
checkpoint records completion; its exact final hash is authoritative in Git and verified after delivery.

- Merge multiple picker/drop, add/remove/source reorder, cross-document page order/removal and bounded preview.
- Split ranges/per-page/every-N/custom/selected pages, output preview, local Web ZIP and native folder save.
- Validated output before success, exact content/reference remapping, explicit unsupported reasons,
  progress/cancel/cleanup, dirty guards and JA/EN/KO. Existing Viewer/page management/Undo remain intact.
- Frozen install/full final gate PASS: **175 TS / 14 Rust / 26 browser**, format/lint/boundaries/types,
  Web/Desktop production builds and bundled Tauri Linux native build. JS advisory audit clean.
- Actual offline native PASS: **Viewer 10 / Page 16 / Composition 15** checks, including folder cancel,
  collisions, original protection and qpdf/reopen. No external network routes.
- Benchmark PASS: Merge 2/10/50 sources and Split 100/500/1000 pages, including per-page outputs,
  bounded DOM and zero Workers after clear. Independent PDF.js/qpdf Office-like output checks PASS.
- Local-only/security/privacy/historical requirements audits and all DEV-03 documents synchronized.
  No unresolved DEV-03 blocker. Production release limitations remain below; DONE is not release approval.

DEV-02 **DONE** on `dev/dev-02-page-management`, based on verified DEV-01 `5e59bcd`.
Implementation, self review, integration/regression, security/resource validation and documentation are complete.
Tested source checkpoint `3875a1be80815fd105209b3bf733732ad7797e3b` was pushed normally; remote SHA matched
and the working tree was clean. This final documentation checkpoint records completion; Git log is
authoritative for its hash and final delivery verifies its remote tip. No unresolved DEV-02 blocker.
DEV-00 and DEV-01 remain DONE. At DEV-02 completion main was `a69fbff`. On DEV-03 resume,
remote main is `32aac6f` (external PR #1 merge of DEV-02); DEV-03 retains its verified base without history changes.
The requirement-by-requirement audit is in `docs/DEV_02_VALIDATION.md`.

## Implemented

- Preserved DEV-01 local Web/native PDF viewer, password handling, zoom/navigation, bounded Worker
  scheduling, page/thumbnail virtualization and source lifecycle.
- Real single/multi/range selection, virtualized group drag with autoscroll and keyboard move,
  confirmed delete/last-page protection, rotation, predictable duplication and selected extraction.
- Shared immutable logical page model, generic bounded Undo/Redo, saved-snapshot dirty tracking,
  close/replacement/drop/OS-close Cancel/Discard/Save protection and browser unload warning.
- Isolated pdf-lib module Worker behind mutation contracts, source fingerprint check, cancellable
  generation, conservative preservation capability checks and validated output before saving.
- Local Web download and native Save As with opaque grants, bounded writes, private temp files,
  atomic no-clobber publication and original protection. No cloud processing or upload.
- JA/EN/KO labeled contextual tools, primary open/drop, progress/cancel/error/success, focus and
  narrow-layout behavior, subtle PDFNeko cat mark. Existing static SEO/noindex/CI preserved.
- Ads/updater/network remain independent placeholders; future native/mobile engine boundaries intact.

## Verified DEV-02 baseline

- Frozen install PASS; format/lint/boundaries/types PASS; **110 TypeScript / 9 Rust / 18 browser tests PASS**.
- Web static and Desktop frontend production builds PASS; Rust fmt/clippy/test/check PASS;
  Tauri Linux native debug executable with bundled assets PASS.
- Actual Linux GUI in an external-network-disabled namespace PASS: ten viewer flows and sixteen
  page-management flows, including native chooser/Save As, extraction, qpdf checks, original unchanged,
  exact output order/count/rotation, reopen, password retry, OS-close warning and revoked-grant rejection.
- Both real benchmarks PASS; 100/500/1000-page export/reopen and Worker cleanup verified. At 1,000
  lightweight pages: first display 844.1ms, editing ready 851.7ms, export/download 1132.4ms.
  See benchmark report for raw measurements, host, memory method and caveats.
- JavaScript advisory audit reports no known vulnerabilities. Local-only/network/CSP/permission
  boundaries and historical DEV-00/01/02 scope were reviewed; no outstanding product regression found.
- Native test proxy connection resets were isolated to automation transport; direct WebKit backend
  passes without changing application permissions. README documents the tested setup.
- A final gate initially found our temporary screenshot server on port 4321; it was stopped and
  the browser suite passed. No product failure was suppressed.

## Known limitations / release readiness

DEV-03 is a tested development milestone, not a production release approval. Viewer cap remains 512 MiB;
mutation uses whole-buffer parsing with 64 MiB input / 128 MiB output / 20,000 pages / 120s limits.
Lightweight synthetic tests do not prove scanned/GB capacity. DEV-03 now preserves supported annotations/links and basic bookmarks/page labels. Forms,
tagged/layered/unknown catalog structures, signatures and encryption remain view-only with a clear reason;
unsupported structures are refused rather than silently flattened or damaged. pdf-lib releases are
infrequent; adapter boundaries and audits are deliberate. Passwords never enter the mutation backend.

Native Save As requires a new destination and a filesystem supporting hard links. A hard crash may
leave a private temporary file; automatic crash recovery is not implemented. Browser download success
means handoff, not proof of disk persistence. OS save dialogs require user dismissal when canceled.
Windows/macOS GUI/signing/installers, physical native OS drop and hosted CI results remain release
matrix checks. Canvas labels do not provide full PDF text accessibility/PDF-UA. Text selection/search,
OCR/Office conversion/editors, real ads/updater, mobile and
offline Web PWA remain future scope.
No production domain or final distribution identity is configured. Preview remains noindex.

## DEV-04 readiness / resumption

Shared editor/selection/history/export contracts remain the verified DEV-02 foundation. Preserve the current limitation gates until an engine safely supports more structures.
Read page management/mutation/validation/benchmark docs and `docs/PDFNEKO_FOLLOWUP.md` first.
Broader toolbar density/design changes can follow without reimplementing working domain logic.

Activate `. /workspace/.toolchains/activate.sh`; this snapshot uses system Chromium via its activation
script. No app secrets/services are required. Native GUI setup is in `docs/NATIVE_TESTING.md`.
Processes do not survive snapshots. Follow `docs/RESUME.md` and the latest DEV_PROGRESS entry.
DEV-02 final checkpoint: `4c1fe3a6c6fce1d907fa0a47f6d304e9f335b4f3`. DEV-03 is complete; do not
reimplement it on the next resume. Read the final validation/coverage and the next DEV instruction before
branching. Future priorities include safe AcroForm appearances/widget remap/name collisions, broader
compatibility, physical print calibration and crash recovery; none is implicitly implemented here.
Apply the agreed automatic PR/conditional merge policy starting with DEV-04 only.
Updated reusable environment configuration remains an unpublished draft;
publication/fresh-task restoration is not claimed and is not a code-validation blocker.

Native multi-output publication is atomic per file, not per batch. A late collision reports partial-output
and preserves already published validated files; staging is cleaned without unsafe deletion rollback.
Composition limits: 100 sources, aggregate 64 MiB input / 128 MiB output, 20,000 page references,
2,000 outputs. Office-like synthetic evidence is not universal Office/Acrobat/Preview certification.
There is no PDF backend, user-document server/database or external OCR/Office fallback. Ads/updater/
analytics cannot access document data or gate core work; no forced viewing or automatic watermark.

## DEV-03 download report update — 2026-10-11 JST

The user confirmed that DEV-03 Merge and download work on another physical PC. The earlier
Chrome/Edge report from one PC (localhost or local IP) is unconfirmed and is not a mandatory
DEV-04 release blocker. Browser settings, download policies, extensions or the local environment
are possible causes; the cause is unknown. Existing automated Merge download/reopen regression
passed on resume. No download redesign is justified by this report. Any independently reproducible
defect remains a separate issue to diagnose and fix.

## Verified DEV-05 source checkpoint

`452cc1ecb5a0bf862bf81278cf272651bfc61961` contains the final source/test corrections. Full local gate, native build,
69 offline native checks and matched benchmarks passed against this source. Later documentation-only
commits do not change that source evidence. Remote checkpoint 0cb5a77 was verified and its four hosted checks passed. The final documentation
checkpoint records that evidence; verify its exact-head CI and PR/Git merge state during delivery.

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
