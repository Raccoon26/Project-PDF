# Project status

Updated: 2026-10-07. Repository state and executed checks are authoritative.

## Current DEV

DEV-01 **IN PROGRESS** on `dev/dev-01-pdf-viewer`, based on verified DEV-00 `f20596c`.
DEV-00 remains DONE. Main is unchanged; no history rewrite or force push.
Implementation, documentation, self review and validation are complete; Git checkpoint/push remain.
Do not reimplement the viewer or regress to the original placeholder.

## Implemented

- Shared read-only PDF Viewer with local browser input/drop and native picker/read-only range grants/OS drop.
- Isolated PDF.js 6.4.299 Worker, renderer-neutral contracts, bounded scheduler and local sources.
- Virtualized pages/thumbnails, mixed sizes/rotations, current-page detection, navigation, 25–500%/fit zoom.
- Password/retry/cancel, safe localized errors, resource warning, close/replacement and deterministic cleanup.
- JA/EN/KO, responsive controls, keyboard shortcuts, modal focus and accessibility baseline.
- Real synthetic fixtures and unit/component/security/browser/native/performance tests.
- DEV-00 static SEO, shared packages, CI, local/network separation, ad/updater placeholders and future inventory preserved.

## Verified at this checkpoint

- Latest `pnpm check:all` **PASS**: format, lint/boundaries, strict types, **78 TS / 5 Rust / 12 browser tests**,
  Web/Desktop frontend builds, Rust fmt/clippy/test/check. System Chromium 151.0.7922.173 selected explicitly.
- Native Tauri debug executable build **PASS** with bundled assets.
- Actual Linux native GUI **PASS in a network namespace with no external routes**: native picker,
  binary range IPC, page rendering/navigation/fit, multilingual PDF, replacement, password retry/unlock,
  close and ungranted read rejection. `tests/native/viewer.py`; successful result recorded in local validation log.
- Final real viewer benchmark **PASS**: 1,000-page first display 382.3ms; measured canvas count 9,
  p95 UI heartbeat 28.7ms; every close removed document Workers. See `docs/VIEWER_BENCHMARK.md`.
- Frozen pnpm install and JavaScript dependency audit **PASS** (no known vulnerabilities).
- One earlier full-gate invocation lacked the system Chromium override and could not launch the browser;
  corrected invocation above passed. No remaining test failure is hidden by this record.

## Remaining exact actions

1. Create the reviewed source Git checkpoint, then update the final handoff status and normal push.
2. Verify remote SHA and clean tree; only then deliver the DONE report.

README Web dev startup, actual multilingual PDF drawing, requirements R00–R27 / DEV-01 sections
0–49, source/staged artifact candidates and secrets have been reviewed. Details: `docs/DEV_01_VALIDATION.md`.

## Limitations and future work

Read-only canvas viewer; no editing, Merge/Split, OCR, conversion, save/export, text selection/search,
ad SDK, updater execution, telemetry, offline Web PWA or native mobile implementation.
Synthetic 1000-page tests do not establish GB/scan-heavy capacity; source ceiling is currently 512 MiB.
PDF.js may allocate a compressed-document-sized Worker buffer. Canvas painting is cooperative main-thread work.
Canvas page labels are an accessibility baseline, not full screen-reader PDF text/PDF-UA support.
Windows/macOS GUI/signing/installers, physical native OS drop testing and hosted CI remain release matrix checks.
No production domain/final distribution identity. Preview remains noindex.
User referenced future PDFNeko UI/UX principles; their detailed agreement is not present in this checkout.
Preserve task-first toolbar/sidebar/workspace now; record broader design migration for the next DEV.

## Cloud and resume

Activate `. /workspace/.toolchains/activate.sh` and set
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium` for this snapshot's browser checks.
No secrets are required. Native headless smoke additionally needs Xvfb/tauri-driver/WebKit helper paths.
Processes do not survive snapshots. Owned development/test servers are stopped.
Updated installation/start instructions were saved as an unpublished environment draft; current tests
passed independently of publication. Reusable publication/fresh-task restoration is not claimed.
Follow `docs/RESUME.md`: status/diffs/log -> required docs/current DEV -> failed/unrun checks -> continue.
Last verified Git checkpoint remains `f20596c`; DEV-01 is currently uncommitted.
