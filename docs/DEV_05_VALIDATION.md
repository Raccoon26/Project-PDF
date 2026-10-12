# DEV-05 validation and resume audit

Status: implementation validated locally, Git delivery IN PROGRESS, 2026-10-13 JST. No merge claim.
Branch: `dev/dev-05-image-conversion-design`. Verified base/main:
`15ff40dbb74b58b425b8d89fbc781c9a3d369b8e` (PR #9). Existing work preserved.

## Requirement classification

| Area                             | Class            | Evidence                                                                                                                          |
| -------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| DEV-00–04 baseline               | A                | 213 TS / 14 Rust / 37 browser before changes; preserved main and same-host baseline benchmarks                                    |
| Request/design preservation      | A                | Three source documents/five conceptual images retained with provenance and actual UI comparison                                   |
| Image → PDF                      | A                | JPG/PNG/WebP picker/drop/order/remove, EXIF 1–8, alpha/ICC, layouts, actual qpdf/PDF.js reopen                                    |
| PDF → images                     | A                | All codecs/quality, transparent PNG/WebP, all page scopes, DPI/Crop/Rotate/UserUnit, password unlock, ZIP CRC/source preservation |
| Errors/lifecycle/integration     | A                | Failed intake rollback, cancel/retry, live Worker disposal, stale preview, dirty editing history and native close guard           |
| Shared design/accessibility      | A                | Shared components, real before/after UI, JA/EN/KO at 390px; keyboard, HiDPI 2× and forced colors                                  |
| Adaptive performance             | A                | Policy/cache/scheduler tests; five workloads; identical-file same-host before/after and 3MP throttled repeated jobs               |
| Full regression/security         | A                | Frozen install, 227 TS / 16 Rust / 53 browser, formatting/lint/boundaries/types, Web/Desktop builds and dependency audit pass     |
| Tauri/native image I/O           | A                | Final bundled native build and all five offline suites: 69 checks passed                                                          |
| Actual Windows/low-spec hardware | D release matrix | Unavailable; explicit physical Windows/WebView2/HiDPI plan in TESTING.md and RELEASE_CHECKLIST.md                                 |
| Git delivery                     | C                | 56f40f5 pushed/remote verified; corrective checkpoint, PR and exact-head CI/merge verification outstanding                        |

No unresolved C/D/E implementation item is deferred as optional polish. Physical platform release
checks are explicitly allowed to remain unverified by the request; Linux is not Windows evidence.

## Executed checks and corrections

- Baseline frozen install / full gate and four benchmarks passed; records outside checkout in
  `/workspace/.toolchains/dev05-baseline-results/test-results/`.
- Latest full gate: **227 TypeScript / 26 files, 16 Rust, 53 Browser E2E** passed. Frozen install, format, lint/boundaries, strict types and both production builds passed.
- Conversion suite now has 12 tests; shared design has 4 (three locales plus 2× HiDPI/forced colors).
- Earlier full gate passed 43 browser tests before later additions; that is not a final-head result.
- Earlier bundled Tauri conversion GUI passed 11 checks with external networking disabled.
- Newly found intake rollback, native close guard and preserving dirty edits on Viewer ↔ image-export
  navigation were fixed. Existing close/replacement guards and busy protection remain.
- RGB JPEG ICC data stays embedded with the original JPEG stream; PNG ICC/nonstandard color encoding,
  CMYK JPEG and unsupported animated/metadata cases are explicitly refused, not silently converted.
- First screenshot/test attempts selected both the native file input and the visible chooser button;
  selectors were corrected. A simultaneous benchmark runner deleted a download artifact: runners are
  now serialized. Neither failure was suppressed; the 10-test conversion rerun passed.
- The initial benchmark transferred large buffers through CDP and measured that harness overhead.
  Local-path input avoids this artifact. Corrected 3MP run passed both ordinary and 4× CPU-throttled
  contexts; final machine/method/raw results will be in DEV_05_BENCHMARK.md.

## CI failure diagnosis at 56f40f5

Actions [38286310182](https://github.com/Raccoon26/Project-PDF/actions/runs/38286310182):
Rust/Desktop and Web/shared static/unit/build gates passed; browser 47 passed / 2 failed / 1 flaky.

- Page Management: taller toolbar moved the fifth drag target below the initial outer viewport.
  Playwright scrolled the outer document during an already-started native drag. Positioning the target
  before pointer-down preserves genuine drag/drop, dirty-state and long-drag autoscroll assertions.
  Focused test passed three consecutive executions, then the full suite. No dirty-state logic was weakened.
- Viewer: test assumed page two was mounted with page one. Conservative adaptive prefetch deliberately
  keeps off-screen work absent. The test now navigates both real pages, waits for rendering and validates
  portrait/landscape sizes independently, preserving the geometry assertion on low-core hosted runners.
- Image input: SSR task buttons appeared enabled before React handlers attached; an early Images to PDF
  click could leave the viewer active, so Create PDF was absent. Task navigation now stays disabled until
  hydration using React's server/client snapshot contract. Static/no-JS and interactive tests cover both.

Also corrected original-size Landscape ignoring the exposed setting; output/preview share the fixed
geometry and a regression test. No tests were disabled and CI failure is retained in this record.
The latest local full gate passed; hosted CI for the corrective commit is still required before merge.

## Security and historical requirements audit

No runtime dependency or lockfile changes. Advisory audit: no known JS vulnerabilities. Pure-engine
boundary lint and security tests pass. Only local owned `img-src blob:` previews and the scoped native
`choose_images` permission were added. No network API occurs in new conversion code; localized UI
checks assert no external document requests. Offline native reports contain no external network route.
Native narrow extension/signature and no-clobber tests preserve colliding files and clean staging.
Raw JPEG/ICC preservation, alpha/color/pixel/CRC/PDF reparsing, unchanged originals and legacy
Merge/Split/page-management/geometry tests remain active. No live ads/telemetry/backend/cloud fallback.
The R00–R27 and DEV-00–04 inventory audit is in REQUIREMENTS_COVERAGE.md; future features were not removed.

## Delivery acceptance work

1. Preserve final native reports and record exact result; source/build/regression gates are already green locally.
2. Review final diff/docs, commit/push normally, compare remote SHA, create/find one PR.
3. Require all final-head hosted checks, no conflict/blocker, then merge commit; verify main and retain DEV branch.

Actual Windows/WebView2, macOS, low-spec Windows, OS drag/drop and physical HiDPI remain production
release matrix work. No DEV-06, cloud processing or real advertising SDK is included.

## Verified DEV-05 source checkpoint

`452cc1ecb5a0bf862bf81278cf272651bfc61961` contains the final source/test corrections. Full local gate, native build,
69 offline native checks and matched benchmarks passed against this source. Later documentation-only
commits do not change that source evidence. The current remote may still be the earlier 56f40f5 until
the following normal push; verify Git/PR exact-head CI before merging.
