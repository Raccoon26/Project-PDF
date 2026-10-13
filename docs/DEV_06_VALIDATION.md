# DEV-06 validation

Executed 2026-10-13 JST. Implementation/local acceptance and source hosted CI complete; final documentation-head delivery must still pass
on the final pushed head before merge. Git/PR is authoritative; this record does not pre-claim a merge.
Base main `dc401089ff12e193327a92025cb0306a11cfdeb5`, DEV-05 PR #10 and main CI 38321157067 passed.
Branch `dev/dev-06-text-search-navigation`; no prior DEV-06 branch/PR or local edits existed at start.

## Executed final gates

| Check                     | Actual result                                                                                                    |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Frozen install            | PASS; pinned Node24.19/pnpm11.19, unchanged lockfile                                                             |
| `pnpm check:all`          | PASS: format, lint, architecture boundaries, typecheck, unit, both frontend builds, Rust, fixtures, Browser      |
| TypeScript                | 233 tests / 27 files PASS (baseline227; six meaningful search/calibration tests added)                           |
| Rust                      | 16 PASS (13 native +3 domain); fmt/clippy/check locked PASS                                                      |
| Browser E2E               | 70 PASS, no failures/retries/flaky results in final local run; 17 new reading +53 prior tests                    |
| Web/Desktop production    | PASS; bundled local PDF.js/font/decoder assets and narrow CSP retained                                           |
| Tauri native              | `pnpm --filter @pdf/desktop tauri build --debug --no-bundle --ci` PASS                                           |
| Actual offline native GUI | 82 PASS: reading13/viewer10/pages16/composition15/geometry15/conversion13                                        |
| Performance               | Before/after Viewer +100/500/1000 reading, pages/composition/geometry/conversion scripts PASS                    |
| Dependency                | `pnpm audit --audit-level high`: no known vulnerabilities; no dependencies/permissions added                     |
| Security/requirements     | Boundary checks, browser no-egress/storage assertions, offline native isolation, historical coverage review PASS |

Native reports: `docs/validation/dev-06-native-*.json`. These launch the actual bundled Tauri executable
under Linux Xvfb/WebKitGTK in a network namespace without external routes. Normal native picker/Save As/
folder writes, qpdf validation, output reopen and original-byte preservation are exercised. Sandbox
read-only dconf-cache warnings did not prevent any test; no production CSP/permission was relaxed.
Final build and 82 checks were repeated after text cleanup and available-height layout refinements.
Browser tests run against built static Web/Desktop frontends using real PDF.js Workers, not engine mocks.
Local logs are `/workspace/.toolchains/dev06-final-*.log`; committed raw reports and tests are durable.

## Focused evidence and fixes

- Real mouse selection, actual Ctrl+C clipboard string, multiline and adjacent mounted-page copy;
  text DOM survives zoom. Test harness clipboard grants are not application permissions.
- Real JA/KO fonts, Latin text, fullwidth/ligature/decomposed Unicode from an explicit ToUnicode PDF,
  item-boundary/multiline search; original copied strings retained. Existing synthetic CJK fixture's
  unreliable Latin font mapping is not “corrected” in product code or treated as trustworthy evidence.
- Search count, progressive/final/partial states, previous/next wrap, precise DOM Range highlights,
  visible scroll target, empty/no-match/no-text, query cancel, replace/close and source/dirty preservation.
- Rotations/Crop/UserUnit: selected span/highlight geometry checked against actual painted glyph pixels.
  Edit duplicate/delete/reorder/rotate/Crop/Resize/blank/Undo/Redo invalidates results and remaps pages.
- All zoom modes, ruler calculation/persist/reset, DPR2 and changed reported scaling, exact local-only
  calibration storage. A4/A3/Letter/custom/rotated/physical UserUnit metrics verified mathematically.
- JA/EN/KO 390px, keyboard/scoped Ctrl+F/focus restoration, live status, forced colors and HiDPI tests.
- Fixed duplicate sibling keys during initial toolbar integration, stale Canvas ready state after zoom,
  nested highlight scrolling, asynchronous TextLayer measurement-canvas cleanup and cross-item graphemes.
- Available-height layout made two old drag endpoints offscreen at their previous test viewport sizes.
  Focused run initially had 26 passes/2 failures; viewport setup was adjusted to expose both real drag
  endpoints. Actual drag/order/Undo/output/autoscroll/cancellation assertions remain unchanged. Focused
  rerun and final70 passed; no tests disabled, no retry used to conceal a failure.
- The previously reported DEV-05 CI errors were already fixed on main; legacy tests remain, with stable
  hydration/render readiness. Web drop and one-PC download reports are not presumed global defects.

## Performance, privacy and self review

[Benchmark](DEV_06_BENCHMARK.md) includes both costs and improvements. Final same-host 1000-page first
paint395.6→328.9ms; search complete2051.4ms, first result236.0ms, cancel40.5ms. Main heap6.393→6.727MB
for the Viewer pair. Some small-document timings regress; no universal speedup claim. All document
Workers/canvases/layers release on close. Main-heap and short synthetic runs are not native-memory or
long-term leak certification. Earlier host measurements are explicitly kept separate.

Self review checked every changed module, edit identity/generation, cancellation/cache lifetime,
original UTF-16 mapping, crop transforms, read-only state, locale parity, no network/clipboard API,
calibration-only persistence, library licenses and staged file scope. Existing edit/export engines,
CSP/Tauri capabilities, ads/updates separation and lockfiles are unchanged. PDF.js scoped CSS attribution
is retained. Historical DEV00–05 output/compatibility/security tests pass; coverage audit found no new
mandatory unimplemented feature or known data-loss/security regression. Current source/behavior gates
are complete; final GitHub CI/merge remains a separate mandatory gate.

## Explicit limits and release follow-up

Actual Windows/WebView2, low-spec Windows hardware, macOS, real monitor ruler/DPI/multi-monitor behavior
and real screen-reader operation are **unverified** here. Linux/browser emulation is not Windows proof.
Manual target-platform plan: open multilingual/scanned/edited PDFs, select/copy via keyboard/context
menu, search/cancel/navigate, compare rulers at OS/browser scales, change monitors, repeat open/close,
then existing Save As/folder/dirty-protection regressions offline. Native context-menu/clipboard and
real assistive-technology checks remain manual. No PDF/UA conformance claim.

Cross-page selection is limited to mounted virtual pages. Reading order/font encoding/column layout
follows source PDF quality. Fully clipped runs are excluded; partial runs preserve original text:
Crop is not redaction. No OCR, print-management system, DEV-07, installer or updater was added.
Future corpus/semantic/toolbar/soak improvements remain tracked without deferring a known required bug.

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
