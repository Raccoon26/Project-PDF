# DEV-07 validation

## Final recovery acceptance — 2026-10-23 JST

Local source gate PASS263 TS/33 files, format/lint/boundaries/strict types and Web/Desktop production
builds, with independently verified Python/QPDF/Poppler. Final Browser E2E83/83 twice independently
(166 cases), core12, post-edit10 and render/edit-readiness10 repetitions PASS; zero failure/retry/flaky
results. Actual output/font/Unicode/colored-pixel/geometry/reopen and all DEV00–06 assertions remain.
Final viewer/text/output and4x CPU repeated cleanup benchmarks3 PASS. Saved-output checks preserve
original text/links/page structures; no rasterization or document upload was introduced.

Pushed source2631b5e passed both Push39920523885 and PR39920528983:263 TS /16 Rust /82 Browser,
all builds and warm caches, no deprecated Node API/runtime or flaky result. New readiness test83 and
final documentation require exact-head Push+PR verification before merge. See [complete recovery
record](DEV_07_CI_RECOVERY.md) for actual failing logs/negative controls, fixes, final delivery and warnings.

Windows Rust/Tauri compilation is environment-blocked by absent MSVC link.exe; hosted Linux bundled
native debug build/Rust16 PASS. Fresh offline native GUI is UNRUN, previous92 Linux checks are
historical. Windows/WebView2/physical IME/manual screen reader remain UNVERIFIED. npm audit has no
vulnerabilities; RustSec INFO2 reachability/upstream maintenance remains explicit, without ignore lists.

## Historical local acceptance — 2026-10-15

Branch `dev/dev-07-pdf-text-editor`; base/HEAD at recovery
`bedc6b7d403dec37651b11a9fed2419eec0aa0a0`. All existing uncommitted work preserved.
Remote main still matches the base; source23bbeea was pushed and PR #20 created (2026-10-15 UTC).
Terminal/files/attached request/GitHub preflight succeeded. No workspace initialization failure.

## Historical executed evidence — 2026-10-15

- Frozen install PASS using pnpm11.19.0/Node24.19.0 and pinned lockfile.
- Full `pnpm check:all` PASS: format, lint/boundaries, strict types, **248 TypeScript tests**,
  Web/Desktop production builds, Rust fmt/clippy/check and **16 Rust tests**, **81 Browser E2E**
  without retries. New focused coverage:12 output/history/geometry and3 Worker lifecycle tests.
- Final inspector focus correction: lint/types/build and all10 text Browser E2E PASS; native executable
  rebuilt successfully and offline text10 rerun PASS. Other production engines were unchanged.
- Native build PASS: `tauri build --debug --no-bundle --ci` (bundled executable, no installer).
- **92 actual offline Linux Tauri/WebKitGTK checks PASS**: text10, reading13, viewer10, pages16,
  composition15, geometry15, conversion13. Reports in `docs/validation/dev07/`; external routes empty.
- Independent qpdf structure, PDF.js Unicode/baseline coordinates and Poppler UTF-8/font/subset/ToUnicode
  plus actual rendered colored pixels PASS for CJK/Serif regular/bold/italic combinations. Original
  content remains; source bytes unchanged; saved text can be searched/copied/reopened.
- Browser covers real clipboard, synthetic IME, Apply/Cancel, pointer move/resize/cancel, keyboard
  history/focus, page/geometry edits, dirty protection, explicit image output and three narrow locales.
- Dependency audit PASS: no known vulnerabilities. Fixed local font asset URLs; no document network,
  clipboard permission or CSP/Tauri capability expansion. Privacy assertions and offline native PASS.
- Same-host/same-byte before/after and100/500/1000-page text workloads PASS. Five conservative CPU-hint
  sessions return owned Workers/fonts/Canvas/TextLayer to zero. Details/limits in DEV_07_BENCHMARK.
- Actual browser JA/EN/KO and Linux native screenshots: `docs/design/evidence/dev07/README.md`.

Logs outside Git: `/workspace/.toolchains/dev07-full-gate.log`, `dev07-final-lint.log`,
`dev07-types.log`, `dev07-build.log`, `dev07-text-e2e.log`, `dev07-native-build.log`,
`dev07-native-offline.log`, `dev07-final-native-text.log`, `dev07-audit.log` and benchmark logs.
Sanitized durable reports, fixtures hashes, tests and benchmark sources are committed as evidence.

## Defects found and corrected

1. CFF WOFF fontkit subset crash / CFF OTF invalid font: rejected assets, no production fallback.
2. TrueType WOFF outline parsing stall: uncompressed TrueType retained for reliable preview access.
3. **CJK output glyph loss despite passing text extraction**: FontTools instantiation produced odd
   glyph record lengths; fontkit1.1.1 chose short-loca offsets and truncated them. Static preparation
   now pads records losslessly to four bytes. Independent Poppler pixel checks caught and verify this
   correction. Source SHA, preparation script, licenses and distributed checksums are recorded.
4. New toolbar row moved first-page source text outside the initial viewport: mode entry now uses
   the existing reading row; contextual inspector is beside the page (below it on narrow windows).
5. Rendering status leaked into cross-page selection: non-document status is not selectable.
6. Save/reopen test attempted intake while output was still busy and treated a download UUID path as
   the suggested filename. It now waits for ready/clean and reopens actual downloaded bytes with the
   downloaded filename. Actual PDF checks remain intact.
7. Many-object preview used one concurrent request per object: visible pages now process outlines
   sequentially under a per-page byte cap. Duplication/export cannot bypass aggregate object budgets.

Earlier lint/type/format/test failures were fixed and rerun; no tests were disabled. Independent Poppler
on this host emits fontconfig cache-directory warnings for system font lookup; embedded font pixel and
text checks pass. This warning is not classified as a PDF output failure or concealed.

## Historical requirements / final review

DEV00–06 foundation, viewer, page management, composition, geometry, conversion and reading coverage
remains in the full248/80 regression and native suites. DEV07 extends existing contracts/history/gates;
no advanced original-text rewrite or future milestone was substituted for a mandatory requirement.
All20 request sections map to implementation/evidence in REQUIREMENTS_COVERAGE. Licensed font binaries
are intentional static inputs, not generated customer documents; provenance/checksums are included.
No real document data, secrets, build directories or temporary output PDFs belong in this change.

## Delivery and explicit limits

Local acceptance complete; source commit/push and PR #20 exist. Corrected exact-head GitHub CI and
conditional merge remain pending at this write. Remote checks supersede this dated state. Do not infer hosted success from
local logs. The final Git delivery record will be appended after exact-head CI inspection.

Actual Windows/WebView2/low-spec Windows/manual OS IME/physical ruler/manual screen reader are unverified.
Synthetic composition and Linux native are not Windows hardware proof. Further script/vertical text,
regional Han and reading-order refinement, longer memory soaks and real hardware testing are tracked
follow-ups. Missing glyphs and unsupported PDF structures are explicitly refused; no silent loss.

## First hosted CI correction (2026-10-15 UTC)

Source23bbeeae94f5e821bcb3b5e452b24d32c7ff3105 was normally pushed, remote SHA matched, and
[PR #20](https://github.com/Raccoon26/Project-PDF/pull/20) created. Push38661750407 and PR38661779417
passed TS248/Rust16/builds but failed one browser case; the PR run also had two flaky intake cases.
No merge was attempted. Both causes were reproduced locally using CI's Playwright Chromium153:

- The duplicate-page test assumed page2 was mounted while still viewing page1. Conservative2-core/
  2GiB policy intentionally has zero prefetch. The test now explicitly navigates to page2, retaining
  the object-count, geometry/history, search and independent saved-PDF checks. Conservative hints are
  forced in this test so the invalid offscreen-DOM assumption cannot return.
- Server-rendered file controls were enabled before hydration attached handlers. A delayed-JavaScript
  regression test proves the old button remained enabled. Viewer now reuses AppShell's existing
  interactive state to disable chooser/file input until ready; intake tests wait for that observable
  state before programmatically selecting a file. No arbitrary sleep or reduced assertion was added.

Correction verification: all4 affected scenarios passed3 times each (12/12, no retries) on CI Chromium153.
Full `pnpm check:all` then passed248 TS/16 Rust/**81 browser**, all builds/types/format/lint/boundaries.
First-head CI failures remain historical evidence; the corrected HEAD still requires hosted CI.

Rebuilt native executable after readiness correction PASS; offline viewer10 + text10 rerun PASS.
Logs: `dev07-ci-fix-{full-gate,focused,native-build,native}.log`; reports refreshed in docs/validation/dev07.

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

Fresh Linux delivery verification, 2026-10-25 JST: frozen install and rebuilt Tauri executable PASS.
All seven actual offline GUI suites PASS92/92 (text10, reading13, viewer10, pages16, composition15,
geometry15, conversion13), with empty external routes and independent saved-output checks. Reports
refreshed in docs/validation/dev07; logs dev07-delivery-{install,native-build,offline}.log. This
updates the earlier historical-only Linux note; Windows/WebView2/physical hardware remain unverified.
