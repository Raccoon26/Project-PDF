# DEV-07 validation — local acceptance complete

Branch `dev/dev-07-pdf-text-editor`; base/HEAD at recovery
`bedc6b7d403dec37651b11a9fed2419eec0aa0a0`. All existing uncommitted work preserved.
Remote main still matches; no DEV-07 remote branch/PR at latest check (2026-10-15 UTC).
Terminal/files/attached request/GitHub preflight succeeded. No workspace initialization failure.

## Executed current evidence

- Frozen install PASS using pnpm11.19.0/Node24.19.0 and pinned lockfile.
- Full `pnpm check:all` PASS: format, lint/boundaries, strict types, **248 TypeScript tests**,
  Web/Desktop production builds, Rust fmt/clippy/check and **16 Rust tests**, **80 Browser E2E**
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

Local acceptance complete; commit/push/PR/exact-head GitHub CI/conditional merge are still pending at
this pre-delivery write. Remote checks supersede this dated state. Do not infer hosted success from
local logs. The final Git delivery record will be appended after exact-head CI inspection.

Actual Windows/WebView2/low-spec Windows/manual OS IME/physical ruler/manual screen reader are unverified.
Synthetic composition and Linux native are not Windows hardware proof. Further script/vertical text,
regional Han and reading-order refinement, longer memory soaks and real hardware testing are tracked
follow-ups. Missing glyphs and unsupported PDF structures are explicitly refused; no silent loss.
