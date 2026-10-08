# DEV-03 validation — IN PROGRESS

Base: local/remote DEV-02 final `4c1fe3a6c6fce1d907fa0a47f6d304e9f335b4f3` verified clean.
Branch: `dev/dev-03-merge-split`. Original source of truth: `dev/DEV-03_REQUEST.md` sections 0–64.

## Baseline (before DEV-03 feature code)

Frozen install, format/lint/boundaries/types, 110 TypeScript / 9 Rust / 18 browser tests,
Web/Desktop frontend builds and bundled Tauri native build PASS. Actual Linux native viewer and
page-management suites PASS with no external network routes, including password, Save As and reopen.
Logs retained locally at /workspace/.cache/dev03-baseline-*.log. No baseline product blocker.

## Current evidence

- Pure multi-source plans, ordered/duplicate source identities, cross-source page move/removal,
  strict split parser/overlap policy, every-N/every-page planning and Unicode filenames: focused tests.
- New backend capability classifier and real page-object composition: 37 focused tests passed; full `pnpm check` PASS with 147 tests after self-review
  bounds, format/lint/types and both frontend builds. No current UI activation claim.
- Independent PDF.js verifies exact A/B interleaved text order, labels, URI links, outlines and rotations.
- Output serializer reparses and verifies per-page content-stream SHA-256, count/geometry/rotation
  and reference validity. Missing internal targets are removed with a returned warning.
- First syntax/lint issues were corrected (missing class brace, control-character regex); first failed
  run executed zero tests and is not counted as validation. No assertions were disabled.

## Remaining acceptance groups

Runtime Worker/backpressure integration, detailed localized capability messages, multi-input registry,
Merge/Split production UI and bounded preview, browser local ZIP/native folder outputs and rollback,
progress/cancel/dirty handling, all browser/native/offline flows, cross-viewer qpdf checks, 2/10/50-file
and 100/500/1000-page benchmarks, accessibility/security/historical audit, final docs and Git delivery.
DEV-03 is not DONE; standalone helper tests do not satisfy end-user workflow requirements.

## Resume audit — 2026-10-08 JST

A means implementation **and** checks, B implemented with checks remaining, C partial,
D absent, E confirmed regression/blocker. Helper verification does not imply a shipped workflow.

| Requirement group                                              | Classification       | Evidence / remaining work                                                     |
| -------------------------------------------------------------- | -------------------- | ----------------------------------------------------------------------------- |
| DEV-02 ancestry and regression baseline                        | A                    | Exact 4c1fe3a ancestor; baseline checks above                                 |
| Multi-source identities, source/page reorder, removal          | C                    | Pure planner tested; intake/controller/UI absent                              |
| Merge export                                                   | C                    | Real serializer and PDF.js reopen tested; runtime/save workflow absent        |
| Range/per-page/every-N/custom Split                            | C                    | Parser/plans tested; UI/preview/batch output absent                           |
| Hyperlinks, internal targets, safe catalog, outlines, labels   | C                    | Standalone adapter verified; existing runtime still conservative              |
| Forms/signature safety and reason codes                        | C                    | Backend classification tested; localized runtime propagation absent           |
| Output order/count/rotation/content validation                 | A (backend only)     | SHA-256 reparse plus independent PDF.js assertions                            |
| Cross-viewer compatibility                                     | B                    | PDF.js tests passed; new qpdf and native workflow checks remain               |
| Filename generation/collisions                                 | C                    | Sanitization tested; native folder collision/transaction absent               |
| Multi-input picker/drop, add/remove UI, bounded preview        | D                    | Existing single-document viewer only                                          |
| Browser multi-output ZIP / native folder save                  | D                    | Contracts only                                                                |
| Composition progress/cancel/Worker cleanup                     | D                    | Contracts only; single-document baseline preserved                            |
| Merge/Split JA/EN/KO, responsive/a11y/UX                       | D                    | Existing viewer UX retained; new workflows absent                             |
| Password/viewer/page-management regressions                    | A baseline / B final | Baseline passed; rerun after runtime changes                                  |
| DEV-03 offline/native, 100/500/1000 pages, multi-source stress | D                    | Baseline evidence is not DEV-03 evidence                                      |
| Security/privacy and historical coverage                       | C                    | Bounded local adapter review/tests; final audit/coverage mapping remains      |
| Documentation and Git delivery                                 | C                    | Original request/design/validation preserved; first source checkpoint pending |
| Confirmed product regressions / external blockers              | E: none known        | Required unfinished implementation prevents DONE                              |

Resume Git: branch dev/dev-03-merge-split, HEAD 4c1fe3a, 16 staged source/docs files,
no unstaged edits, no DEV-03 remote branch yet. Remote DEV-02 remains 4c1fe3a.
Remote main is 32aac6f (PR #1 merged externally); no rebase/reset is needed or performed.

## Runtime integration slice

- b5a91a98fcaa576feb0c7045747abe9549747998 is now pushed and verified as the first foundation checkpoint.
- Composition Worker transport performs sequential bounded reads, inspected-source SHA-256 checks,
  one-output acknowledgment/backpressure, typed capability errors, timeout/abort termination.
  Nine transport tests use the real parser/serializer with asynchronous transferred-buffer ports.
  Real browser composition Worker activation remains pending the Merge/Split UI.
- Existing page-management Worker now uses the shared compatibility/serialization adapter.
  Safe ordinary annotations/URI links/basic outlines are enabled; existing safety refusals remain.
  Detailed JA/EN/KO reasons and internal-link omission/duplicate-target policy are shown in the UI.
- Current browser regression: 18 PASS including safe annotation/link export and reopen, password
  refusal for editing, viewer virtualization, dirty flows, undo/redo and Worker cleanup.
- Composition controller owns sources and save transaction; ten tests cover source/page changes,
  mixed safe/unsupported intake, aggregate limits, cancellation, rejected/removed source cleanup,
  delayed commit, failed write/commit rollback, stale output prevention and borrowed preview ownership.
- Remaining C/D groups: Merge/Split UI and multiple-picker/drop adapters, browser ZIP/native folder
  targets, real composition E2E/native/offline tests, benchmarks/stress and final acceptance audit.
