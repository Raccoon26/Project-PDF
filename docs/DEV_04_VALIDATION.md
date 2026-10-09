# DEV-04 validation — IN PROGRESS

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
