# DEV-01 validation and self review

Date: 2026-10-07. Base `f20596c` contains the complete verified DEV-00 foundation.
Branch `dev/dev-01-pdf-viewer`; source checkpoint `2d2b65c` pushed and remote verified.
Main and DEV-00 remote history were preserved. Final documentation checkpoint follows it.

## Executed gates

- Frozen pnpm installation: passed. Advisory audit: no known JavaScript vulnerabilities.
- `pnpm check:all`: passed with 78 TypeScript tests, 5 Rust tests and 12 Chromium browser tests;
  format/lint/boundaries/types, both static builds, Rust fmt/clippy/test/check included.
- `pnpm --filter @pdf/desktop tauri build --debug --no-bundle --ci`: passed, real native binary
  with packaged Worker, font/CMap/ICC/WASM assets. No mock crate or skipped compile substitute.
- Real benchmark: passed; `VIEWER_BENCHMARK.md` records measured values, method and limits.
- Astro `pnpm dev:web`: actual localized UI, separate development Worker and visible Japanese,
  Korean and English PDF glyphs verified. Wait for hydration before automated File injection.
- Actual Linux Tauri GUI: native selection, binary range IPC, first page, navigation/fit,
  multilingual input, replacement, password retry/unlock, close and unknown-grant rejection passed.
  This run used a fresh network namespace with loopback only and **no external route entries**,
  packaged `tauri://localhost` assets, Xvfb, WebKitGTK 2.54 and tauri-driver 2.1.0.
  No HTTP PDF server, browser-only mock source or remote fonts were involved in that native test.

Ordinary native CI compiles/tests; the optional GUI smoke is `tests/native/viewer.py` with an existing
driver/display. Native OS drag/drop is wired through Tauri's trusted Drop event; physical OS drop and
Windows/macOS GUI remain explicit release-matrix checks, not falsely counted as executed tests.

## Defects found and resolved

- PDF.js 6 Worker creation type/API and removed eval option were reconciled with installed types.
- Password assertion used a substring of “incorrect-password”; replaced with a distinct synthetic
  secret and verified state reset/no persistence without weakening the password flow test.
- Zoom used scroll position after browser layout clamping; retained pre-layout page/fraction instead.
- Same-scale fit changes canceled valid thumbnails without remounting; obsolete surfaces now own
  cancellation, preserving useful work. A real browser regression covers this case.
- Initial thumbnail effects could occupy render slots before visible pages; the bounded queue now
  coalesces one UI commit and selects visible priority first. Unit coverage checks ordering.
- Non-cooperative backend loading is bounded by the controller deadline; canvas effects own distinct
  surfaces through StrictMode setup/cleanup. Revoked native grants cannot survive page reload.
- Initial native automation typed before the OS dialog was visible/focused. Waiting for the actual
  native window made the real offline scenario pass. No product permission was broadened to test it.
- One full-gate invocation lacked this cloud's Chromium override and failed browser launch before
  tests could run. Corrected environment selection passed all browser tests; no tests were disabled.

## Scope and security audit

UI imports renderer-neutral contracts/controller, not PDF.js or filesystem APIs. Browser and native
sources implement the same bounded source contract. Ads/updater remain isolated and absent from
viewer startup. No user PDF URLs, uploads, cloud processing, telemetry, external action execution,
shell commands or server fallback exist. Production CSP limits script/Worker origin to self;
WASM and measured style attributes have narrow explicit allowances. Original files are read-only.
No production domain or download URL was invented. Localized static SEO and all DEV-00 coverage remain.
Future mobile, ads, GitHub Releases updater, editing/OCR/conversion requirements remain documented.

Remaining limits: canvas-only document accessibility, no full text layer/search, defensive 512 MiB
source ceiling, PDF.js internal document buffer and cooperative canvas painting, no GB/scan-heavy
performance guarantee, no hosted CI/signing/Windows/macOS runtime claim. PDFNeko redesign is a later
migration guided by its actual agreement; see `PDFNEKO_FOLLOWUP.md`.
