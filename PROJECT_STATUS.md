# Project status

Updated: 2026-10-09 JST. Repository state and executed checks are authoritative.

## Current DEV

DEV-03 **IN PROGRESS** on `dev/dev-03-merge-split`, base `4c1fe3a`.
Scope: `docs/dev/DEV-03_REQUEST.md` (original sections 0–64), with the confirmed LOCAL-ONLY policy. Baseline fully passed, including native offline.
Committed foundation/runtime checkpoint: `279cd538a47e352a138c72a77cc553cca4247ff1`, matching remote.
Current workflow implementation includes Merge/Split UI, bounded preview, multiple intake, local ZIP and
native folder save. Final frozen install/check:all PASS: **175 TS / 14 Rust / 26 browser**, format,
lint/boundaries/types and Web/Desktop builds. Bundled Tauri native build and JS advisory audit PASS.
Viewer drag automation was corrected without weakening order/Undo/output assertions; no known failing test.
Final Linux offline suites PASS: Viewer10/Page16/Composition15, including native folder cancellation. Composition benchmark PASS: 2/10/50 inputs and 100/500/1000-page Split,
including per-page ZIP and zero Workers after clear. Exact PDF.js/qpdf Office-like output checks PASS.
Remaining: stage/review source checkpoint, synchronize final completion
records and normal push/SHA/clean-tree delivery. DEV-03 is NOT DONE until these steps complete.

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

DEV-02 is a development foundation, not a production release approval. Viewer cap remains 512 MiB;
mutation uses whole-buffer parsing with 64 MiB input / 128 MiB output / 20,000 pages / 120s limits.
Lightweight synthetic tests do not prove scanned/GB capacity. DEV-03 now preserves supported annotations/links and basic bookmarks/page labels. Forms,
tagged/layered/unknown catalog structures, signatures and encryption remain view-only with a clear reason;
unsupported structures are refused rather than silently flattened or damaged. pdf-lib releases are
infrequent; adapter boundaries and audits are deliberate. Passwords never enter the mutation backend.

Native Save As requires a new destination and a filesystem supporting hard links. A hard crash may
leave a private temporary file; automatic crash recovery is not implemented. Browser download success
means handoff, not proof of disk persistence. OS save dialogs require user dismissal when canceled.
Windows/macOS GUI/signing/installers, physical native OS drop and hosted CI results remain release
matrix checks. Canvas labels do not provide full PDF text accessibility/PDF-UA; text selection/search,
Merge/Split is current unfinished DEV-03 work. OCR/conversion/editors, real ads/updater, mobile and
offline Web PWA remain future scope.
No production domain or final distribution identity is configured. Preview remains noindex.

## DEV-03 resume

Shared editor/selection/history/export contracts remain the verified DEV-02 foundation. Preserve the current limitation gates until an engine safely supports more structures.
Read page management/mutation/validation/benchmark docs and `docs/PDFNEKO_FOLLOWUP.md` first.
Broader toolbar density/design changes can follow without reimplementing working domain logic.

Activate `. /workspace/.toolchains/activate.sh`; this snapshot uses system Chromium via its activation
script. No app secrets/services are required. Native GUI setup is in `docs/NATIVE_TESTING.md`.
Processes do not survive snapshots. Follow `docs/RESUME.md` and the latest DEV_PROGRESS entry.
DEV-02 final checkpoint: `4c1fe3a6c6fce1d907fa0a47f6d304e9f335b4f3`. DEV-03 source changes are
partial implementation, recorded in DEV_PROGRESS and DEV_03_VALIDATION; inspect actual Git state. Updated reusable environment configuration remains an unpublished draft;
publication/fresh-task restoration is not claimed and is not a code-validation blocker.
