# DEV-04 validation — local and hosted source acceptance PASS

Starting main: da738fe5ba7a716016de67efad70cf4f69a74430, verified PR #8 merge with tree identical to
DEV-03 final 49631e0. Branch dev/dev-04-page-geometry. Original request: dev/DEV-04_REQUEST.md.

## Baseline (before feature code)

Frozen install PASS; pnpm check:all PASS: format/lint/boundaries/types, **175 TS / 14 Rust / 26 browser**,
Web/Desktop production builds. Bundled Tauri native build PASS. Logs: /workspace/.cache/dev04-baseline-*.log.
DEV-03 actual offline evidence remains applicable to the identical tree; new geometry offline acceptance
must run once implemented. No baseline regression; no prior edits discarded.

## Initial geometry slice

Pure physical unit/preset/box/rotation/crop/fit/canvas utilities and bounded dictionary inheritance reader.
26 focused tests PASS; full pnpm check PASS (201 TS / 22 files, format/lint/boundaries/types and both
frontend builds). Focused tests include independent PDF.js viewport parity, nonzero origin/UserUnit, all rotations,
explicit versus missing prepress boxes, malformed/cyclic inputs and transform composition.
These tests are not a claim of finished Crop/Resize/Blank workflows. Initial handwritten 90/270 margin
expectations were corrected using exact raw-coordinate derivation and independent PDF.js verification;
no production clamping was added. A tuple spread typing issue in the validator test was corrected.

Remaining: generated-page/history/controller integration; serializer and annotation/destination geometry;
preview/UI/i18n/a11y; output validation fixtures; full regression/offline/performance/security/docs;
normal push/automatic PR/checks/conditional merge-commit/post-merge verification. No DONE claim.

## DEV-03 download report update — 2026-10-11 JST

The user confirmed that DEV-03 Merge and download work on another physical PC. The earlier
Chrome/Edge report from one PC (localhost or local IP) is unconfirmed and is not a mandatory
DEV-04 release blocker. Browser settings, download policies, extensions or the local environment
are possible causes; the cause is unknown. Existing automated Merge download/reopen regression
passed on resume. No download redesign is justified by this report. Any independently reproducible
defect remains a separate issue to diagnose and fix.

## Resumed implementation and acceptance evidence — 2026-10-11 JST

Actual remote foundation: 2770611786c36267484537e037179d669baceb3a. Partial working-tree edits were
reviewed and continued; none was reset or replaced from scratch. Shared source/generated descriptors,
history/dirty, Worker inspection, serialization and rendering are now connected to JA/EN/KO UI.

| Area                  | Executed evidence                                                                                                                                                                                                                                                    |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Raw geometry          | Foundation 26 focused tests: inheritance/cycles/defaults, optional provenance, all rotations, nonzero/negative origins, UserUnit and exact physical presets                                                                                                          |
| Actual PDF output     | 12 new integration tests: crop pages 2–5, fit every rotation, generated/all-blank output, metadata, URI/XYZ/Fit/bookmarks/labels, duplicate instance isolation, unsafe geometry refusal, ink/vertices/callouts/inset/border transforms and composed clipping         |
| Web UI                | 11 geometry E2E cases: numeric/multiple/invalid, pointer and keyboard, Resize presets/custom/units/orientation/Fit/canvas, all blank positions/extraction/history, JA/KO narrow focus/cancel, five preview/output pixel comparisons, export cancellation and cleanup |
| Preview fidelity      | Sampled RGB comparison at a 4-pixel grid, less than 1% channels differing by >20; every right-angle rotation, nonzero origin/UserUnit, crop→resize and real annotation appearance streams. Exact boxes/coordinates are separately asserted, not inferred from pixels |
| Native Linux          | Actual bundled executable in loopback-only namespace: Viewer 10, Page 16, Composition 15, Geometry 15 checks; route tables and checked flows retained in validation/dev-04-native-*.json                                                                             |
| Performance           | Real 100/500/1000-page Crop/Resize/export/reopen benchmark; raw heap/RSS/heartbeat and zero-Worker/canvas assertions in benchmarks/dev-04-geometry.json, with limits in PAGE_GEOMETRY_BENCHMARK.md                                                                   |
| Safety and local-only | Same scoped native grants/output adapters, core/network boundary lint and security suites; no upload/processing service/new dependency/native capability/telemetry/automatic watermark/promotional popup                                                             |

The final full gate and delivery result are recorded below only after their commands complete.

### Self-review findings and resolved test/setup issues

- Original PDF streams/resources are copied intact, verified against source hashes before affine wrapping,
  then output hashes/all boxes/rotation/UserUnit/provenance/annotation dictionaries are checked on reparse.
  Independent PDF.js text/annotation/destination checks and qpdf supplement this serializer self-validation.
- Rounded annotation border radii must swap axes on quarter-turn resize; this actual implementation issue
  was corrected with a focused test. Unknown border effects are refused rather than approximated.
- Retained crop clipping must not reveal previously hidden annotation appearance in padding; unsafe
  boundary-crossing annotations fail explicitly before a download/native write is published.
- Initial E2E exact getByLabel selectors included select option text; semantic combobox locators fixed the
  test. A smaller canvas correctly hid test text outside its bounds; scale comparison now uses a larger
  canvas. Sampling pixel transport avoids sending millions of array elements without changing the app.
- Native helper-path mount and missing TAURI_WEBVIEW_AUTOMATION flag were setup errors; corrected using
  a temporary namespace overlay and the documented Tauri automation mode. Application CSP, grants and
  parser security remained active. Xvfb/D-Bus harmless cache warnings did not substitute for assertions.
- Modal and crop handle components are separated; UI does not import PDF engine internals. No DEV-05
  design system/adaptive policy or low-spec Windows certification was introduced.

### Limits retained

Actual Windows/macOS GUI, installers/signing, physical OS drop, broad Acrobat/Preview/real Office corpus,
physical printing, crash/power-loss/unusual-filesystem cases remain release matrix work. Independent
PDF.js and qpdf validation is not a claim of every external viewer being tested. All PDFs used here are
synthetic. The user separately confirmed DEV-03 Merge/download on another physical PC; its OS/details
were not supplied, so this is not Windows DEV-04 certification.

Crop is non-destructive visibility adjustment, never redaction. Forms/signatures/encryption/tagged/layered
and unsafe structures retain existing explicit refusals. Resize adds precise annotation/destination/box
refusals; Ink/Polygon transformation helpers do not widen the supported subtype matrix. Canvas-only
may intentionally hide content outside a smaller page. Existing whole-buffer parsing and operational
bounds remain; no scanned/GB-size or leak-free proof is claimed. Browser handoff cannot prove final disk
persistence. Native no-clobber and private temporary-file behavior remain unchanged.

## Final local gate — PASS, 2026-10-11 JST

- `pnpm check:all` exit 0: **213 TypeScript / 23 files, 14 Rust (11 native + 3 domain), 37 browser**,
  format/lint/boundaries/typecheck, Rust fmt/clippy/check, Web and Desktop production builds.
  No failing, skipped or disabled feature tests. Cargo auxiliary/doc targets with zero tests are not
  counted as functionality evidence. Log: /workspace/.toolchains/dev04-final-gate.log.
- `pnpm --filter @pdf/desktop tauri build --debug --no-bundle --ci` exit 0 with final bundled assets.
  Final actual offline suites exit 0: **10 + 16 + 15 + 15 = 56 native checks**. Reports refreshed from
  dev04-final-native-all.log; each has no external network route. No Windows GUI result is claimed.
- `pnpm audit:deps` exit 0: no known JavaScript vulnerabilities. No dependency/lockfile/native permission
  changes. Existing security tests, strict CSP browser flows, core/network boundary audit and no new
  network entry points reviewed. Parser/whole-buffer limitations remain explicit.
- Final documentation-only updates pass formatter and Git whitespace checks. Staged review must exclude
  generated fixture PDFs, compiled assets, credentials and environment/toolchain files.
- Local functional criteria are complete. Git delivery/hosted CI/merge are still pending; actual SHA,
  PR/check/merge state must be checked before calling DEV-04 DONE + MERGED.

## Hosted source acceptance and final handoff — 2026-10-12 JST

Source checkpoint: `84d2f0e457d5cba89fe11aa7505169649bfa98f2`.
Normal push verified HEAD == upstream == actual remote, clean working tree. Existing
[PR #9](https://github.com/Raccoon26/Project-PDF/pull/9) is the sole DEV-04 PR.

- [Push CI 38140537921](https://github.com/Raccoon26/Project-PDF/actions/runs/38140537921): SUCCESS,
  Web/shared 3m32s and Rust/Desktop 1m44s.
- [PR CI 38140572225](https://github.com/Raccoon26/Project-PDF/actions/runs/38140572225): SUCCESS,
  Web/shared 3m02s and Rust/Desktop 1m49s.
- Both hosted workflows execute the actual full required checks, browser suite and bundled native build.
  No failed, pending or skipped check remained on the source commit. PR mergeability was CLEAN/MERGEABLE.
- Final changes after source gates are documentation only. Check formatting/diff, commit/push normally,
  and require final-head hosted checks again before the authorized merge commit with expected head SHA.
  PR state, final merge SHA and fetched main are verified after merge; no merge is pre-claimed here.

DEV-04 implementation/validation is complete. No new feature or policy from DEV-05 is authorized.
The preserved Windows/macOS release limitations and unknown original-PC download cause above remain.
