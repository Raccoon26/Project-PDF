# Development progress

Allowed states: NOT STARTED, IN PROGRESS, BLOCKED, DONE.

| DEV    | State       | Scope                                                      |
| ------ | ----------- | ---------------------------------------------------------- |
| DEV-00 | DONE        | Foundation, validation and tested Git checkpoint complete  |
| DEV-01 | DONE        | Local file pipeline and virtualized PDF Viewer             |
| DEV-02 | DONE        | Page management, bounded undo, local export and UX         |
| DEV-03 | IN PROGRESS | Merge/Split production workflows and compatibility Phase 1 |

## DEV-00 log — 2026-10-06

- Audited clean README-only repository at `a69fbff`, branch `work`; created `dev/dev-00-foundation`.
- Established pnpm/Turbo, static Astro/React Web, Vite/React Tauri 2 Desktop and isolated shared packages.
- Added pure local PDF/job contracts and Rust domain; kept ads/updater separate and unimplemented providers explicit.
- Added ja/en/ko resources, locale preference/detection, configurable origins and static SEO/CSP output.
- Prepared Rust 1.94.0 and signed Debian GTK/WebKit dependencies outside repository; resolved native linking.
- Added all master/status/architecture/agent/release/resume/testing/coverage documents and CI.
- Fixed issues found by actual compilation/tests; see `docs/VALIDATION.md` for diagnosis and evidence.
- Passed format, lint/boundaries, strict types, 40 Vitest tests, both builds, Rust fmt/clippy/check and 3 Rust tests.
- Passed 6 browser tests, policy microbenchmark, native Tauri executable build and JavaScript advisory audit.
- Executed README dev commands; confirmed translated pages, manual language changes and `.env`/explicit origin override.
- Reviewed historical requirements R00–R27 and future scope. No PDF engine, real ads/updater or mobile implementation added.
- Saved tested cloud installation/start instructions as an unpublished draft; future processes must restart.
- Final staged diff/secret/artifact review passed; source checkpoint `c723fa6` created after the full green gate.
- Normal push to `origin/dev/dev-00-foundation` succeeded; remote SHA matched the source checkpoint.
- DEV-00 marked DONE only after successful checks and checkpoint. Final documentation records delivery/DEV-01 handoff.

## Historical DEV-01 completed handoff

DEV-01 **DONE** on `dev/dev-01-pdf-viewer`. Verified source checkpoint:
`2d2b65ce0663c8591c1496ea463c54da66ed9706`, pushed to origin and remote SHA matched.
Final documentation checkpoint follows it; Git log is authoritative for that hash.
All required local gates passed: 78 TS / 5 Rust / 12 browser tests, both frontend builds,
real native executable and actual Linux GUI in an external-network-disabled namespace.
Final benchmark and evidence are in docs/VIEWER_BENCHMARK.md and docs/DEV_01_VALIDATION.md.
No unfinished DEV-01 implementation or failing required check. No owned development/test server remains.
Next: audit Git/docs normally and start only the next agreed DEV-02 scope. Preserve the completed viewer.
Cloud startup instructions now select the available Chromium; saved environment draft is not yet published.

The logs below are historical milestones; the latest DEV-02 entry supersedes earlier handoffs.

## DEV-01 log — 2026-10-07

- Read full user request and all required architecture/handoff documents.
- Verified local/remote foundation at f20596c, c723fa6 exists, main remains a69fbff.
- Created dev/dev-01-pdf-viewer directly from verified foundation; no history/main changes.
- Baseline frozen install, pnpm check:all (40 TS / 3 Rust / 6 browser), native Tauri build all passed.
- Implemented additive viewer contracts, bounded range source/scheduler, layout/controller and PDF.js Worker adapter.
- Resume audit preserved partial code; 75 unit tests passed. UI/native input/real PDF validation remain.
- Last known-good commit f20596c. Typecheck/full build pending for DEV-01; do not infer completion.

### Viewer integration checkpoint — 2026-10-07

- Shared controls, virtualized pages/thumbnails, password dialog, ja/en/ko and Web/native inputs implemented.
- Fixed zoom-context regression found by actual Worker E2E; 11 browser tests passed.
- Native read-only grant checks compile and debug executable built. Native WebKit GUI is running under Xvfb
  for real picker validation (environment requires a read-only path overlay for user-space WebKit helpers).
- Added watchdog regression and opt-in browser benchmark; latest full gate and benchmark pending.
- Next: finish native GUI/offline evidence, performance run, component/security regression additions,
  docs/coverage audit, full check:all and native rebuild, then checkpoint/push. Do not mark DONE yet.

### Re-audit and validation — 2026-10-07

- Re-read status/diff/branch/HEAD/log/master/architecture/AGENTS after the user's resume instruction.
- Kept existing implementation; fixed useful-thumbnail cancellation and initial render priority ordering.
- Added watchdog/StrictMode/same-fit regressions; full gate passed: 78 TS, 5 Rust, 12 browser tests.
- Native packaged Tauri/WebKit passed real picker, IPC/render/navigation/multilingual/password/close tests
  in a loopback-only namespace with an empty route table (no external network).
- No DEV-01 commit yet. Pending: final performance report, dev-start evidence, documentation audit and checkpoints.
- PDFNeko direction is future work; no wholesale viewer redesign or unsupported invented design requirements.

### Final verification before source checkpoint — 2026-10-07

- Final `pnpm check:all` passed: format/lint/types, 78 TS tests, 5 Rust tests, 12 browser tests,
  Web/Desktop builds and native Rust checks. Native executable rebuilt with the final assets.
- Verified dev-mode real Worker/multilingual rendering; stopped owned development servers.
- Final benchmark passed; first 1000-page display 382.3ms on this runner; raw aggregate and fixture
  hashes retained in docs/benchmarks/dev-01-baseline.json. Read caveats before comparing hardware.
- Historical requirements/security/local-only boundaries and all requested DEV-01 groups reviewed.
- No large build artifact, credential or customer PDF belongs in the source checkpoint. Small synthetic
  encrypted fixture and licensed font subset are intentional test sources; auto-generated Tauri command
  permission declarations are small required ACL inputs. Compiled/generated corpus assets are ignored.
- Documentation is prepared. Remaining: source commit, final DONE handoff commit, normal push and clean-tree verification.

### DEV-01 completion

- Source checkpoint `2d2b65c` created after the full green gate, final native build and staged review.
- Normal push to `origin/dev/dev-01-pdf-viewer` succeeded; remote source SHA matched. Main remains `a69fbff`.
- DEV-01 changed to DONE only after the tested checkpoint existed. This final documentation commit records
  verified completion, limitations, PDFNeko follow-up and DEV-02 readiness. Final remote/clean-tree check follows.

## DEV-02 log — 2026-10-07

- Audited clean DEV-01 HEAD `5e59bcd261313b737c30e53ca2a0693749d28688`, both required commits, remote and all required documents.
- Re-ran baseline: 78 TS / 5 Rust / 12 browser tests, Web/Desktop frontend builds, native Tauri build PASS.
- Created `dev/dev-02-page-management` from that exact HEAD; main/history unchanged.
- Scope is the user's DEV-02 sections 0–40: actual local page management and export, bounded undo, dirty protection, preservation gates, native offline parity, JA/EN/KO UX, security/performance and historical regression audit.
- Next: implement pure page model/contracts and isolated export adapter, then shared UI/native Save As.
- DEV-02 checks not run yet; no DEV-02 completion claim. Last verified checkpoint remains `5e59bcd`.

## DEV-02 resume audit — 2026-10-08 JST

- Branch `dev/dev-02-page-management`; HEAD `5e59bcd261313b737c30e53ca2a0693749d28688`.
  Remote DEV-01 matches; no remote DEV-02 yet. Work is uncommitted, retained and audited.
- A: pure logical model selection/range/reorder/delete/rotate/duplicate/history/dirty/name tests passed.
  Resume gates: 87 TS, strict typecheck, clippy, 8 Rust tests. DEV-01 full baseline was green before changes.
- B: Worker adapter and native output grants now have real preservation/no-clobber tests; latest TS suite 98 PASS.
  Fixed empty annotation-array rejection and early encrypted-object-stream error classification.
- C: shared management controller, toolbar, selection/DnD, unsaved modal and browser/native output adapters
  added to existing viewer. Integration/browser/native checks pending; do not assume production behavior.
- D: expanded fixtures, E2E export/reopen, native offline Save As, stress/resources, security/historical audit,
  documentation finalization and all final gates, commit/push/clean tree remain.
- Intermediate filename sanitization lint/types failure corrected; latest rerun is in progress.
- Key files: packages/viewer/src/{editor,management,controller}.ts, packages/mutation/src/_,
  packages/ui/src/viewer/_, apps/desktop/src/{native-output,main}.tsx/ts, src-tauri/src/output.rs.
- Next exact step: inspect /workspace/.cache/dev02-ui-{types,lint,build}.log, restore any failures;
  run current real adapter tests and browser regression; then add focused page-management E2E.
- Current environment: activate /workspace/.toolchains/activate.sh; no owned persistent server required.
  Four DEV-02 docs now exist as explicit work-in-progress, benchmarks not yet measured. No DONE claim.

## DEV-02 second interruption recovery — 2026-10-08 JST

- Current branch `dev/dev-02-page-management`; HEAD `5e59bcd261313b737c30e53ca2a0693749d28688`.
  Git status: modified tracked sources/docs plus new mutation/editor/output/test/docs files; none discarded.
  No DEV-02 commit or remote branch. Origin DEV-01 still matches; main unchanged.
- Read all required docs, detailed changed UI/controller/native code and current log files. Reconciled
  outdated handoff claims into docs/DEV_02_VALIDATION.md with each requested item classified A–E.
- Verified records: latest pnpm check passed 108 TS + format/lint/types + Web/Desktop builds;
  six page-management browser cases pass; original viewer regression passes; both benchmarks pass;
  actual Linux loopback-only edit/extract/native Save As/qpdf/original protection/reopen passed.
- E/B: last extended native run failed with WebDriver connection reset before OS window-close assertion.
  Do not call the new native-close test passed. No demonstrated app-close regression yet; investigate.
- C: benchmark report and status/progress/historical coverage still need final synchronization/retained results.
  D: final checkpoint commits, remote push/SHA, clean tree. No missing page operation is being reimplemented.
- New current reruns: /workspace/.cache/dev02-resume3-{tests,types,rust}.log and native-build.log.
- Exact next step: read rerun results; run freshly built native tests in existing offline namespace harness,
  diagnose any disconnect; then visual/coverage review and final validation/Git delivery.
- Relevant implementation: packages/viewer/src/{editor,management,controller}.ts, packages/mutation/src/_,
  packages/ui/src/viewer/_, apps/desktop/src/native-output.ts, src-tauri/src/output.rs.
- Current incomplete evidence: tests/native/page_management.py OS close/exact output order extension;
  docs/PAGE_MANAGEMENT_BENCHMARK.md final results. Latest native failure log: dev02-native-offline.log.

## DEV-02 final verification / source checkpoint preparation — 2026-10-08 JST

- Branch dev/dev-02-page-management; HEAD still 5e59bcd261313b737c30e53ca2a0693749d28688.
  Work remains uncommitted; no original changes discarded, no main/history rewrite.
- All requested page operations, guards, isolated real export and Web/native parity are implemented
  and tested. No partial/unimplemented DEV-02 functional operation or product regression remains.
- New edge regressions: suffix deletion, base negative/multi-turn rotations, combined undo/redo
  memory bound, retained drag source while virtual scrolling. 110 TS / 9 Rust / 18 browser PASS.
- Frozen install, format/lint/types, Web/Desktop production builds, Rust checks and native Tauri
  bundled executable PASS. Audit reports no known JS vulnerabilities. Current native build is final.
- Both actual Linux offline GUI suites PASS, including exact output order/count/rotation, native
  Save As/extract/qpdf/reopen/original preservation, password, OS window-close cancel and dirty close.
  Test proxy connection resets resolved by direct WebKit backend transport; no application-security change.
- Both real benchmarks PASS; retained docs/benchmarks/dev-02-* reports and synthetic fixture hashes.
  1000-page edit-ready 851.7ms/export1132.4ms; not a scan-heavy capacity claim. Visual review completed.
- Required docs and historical coverage updated; preservation/platform/resource limits explicit.
- Exact next step: format final docs, rerun assembled check:all, inspect staged diff/artifacts/secrets,
  create tested source checkpoint, normal push/remote verification, then DONE documentation checkpoint.
  Relevant files: docs/DEV_02_VALIDATION.md, PROJECT_STATUS.md, DEV_PROGRESS.md and staged DEV-02 sources.
- Last failed gate was only port4321 occupied by our screenshot server; stopped it and reran browser
  suite successfully. No failing product test remains. No owned persistent server is required.
- Native reports retained in docs/validation; harness /workspace/.cache/dev02-offline-run.sh is tested.
  Current native tests also document the optional direct backend flag in docs/NATIVE_TESTING.md.

## DEV-02 completion — 2026-10-08 JST

- Source checkpoint `3875a1be80815fd105209b3bf733732ad7797e3b` created after final
  `pnpm check:all` PASS: 110 TS / 9 Rust / 18 browser tests, format/lint/types/both builds/Rust checks.
- Final bundled native Tauri build and both real Linux offline GUI suites PASS; two benchmark suites PASS.
  All A–E audit functional rows are now A; no partial/unimplemented DEV-02 core item or unresolved blocker.
- Reviewed all 72 staged files, diff whitespace, generated artifacts and secret patterns. Only source,
  small ACL declarations, tests, docs and non-sensitive aggregate evidence committed; no generated PDFs/builds.
- Normal push to origin/dev/dev-02-page-management succeeded; remote SHA matched the source checkpoint.
  Working tree was clean. Main remains a69fbff and DEV-01 history is unchanged.
- DEV-02 is DONE after all required implementation/verification/source-delivery conditions passed.
  This documentation handoff commit follows the source checkpoint; final push/remote/clean-tree check
  applies to its exact hash from Git log. No unfinished source edits or failed tests remain.
- PROJECT_STATUS and DEV_02_VALIDATION reflect actual implementation and explicit limits. See native,
  mutation and benchmark docs; Windows/macOS distribution and unsupported structures are not claimed supported.
- Reusable cloud start_skill saved with activation, regression, services and native/offline instructions;
  install_script retained. Draft save does not publish or prove fresh-task restoration.
- No owned server is required/running. Next: start the user's agreed DEV-03 after the standard audit;
  do not recreate DEV-02 selection/editor/export. Future feature scope needs its own request.

## DEV-03 start — 2026-10-08 JST

- Verified clean local/remote DEV-02 tip 4c1fe3a6c6fce1d907fa0a47f6d304e9f335b4f3 and source 3875a1be.
- Created dev/dev-03-merge-split from that exact tip; original instruction retained in docs/dev/DEV-03_REQUEST.md.
- Required docs and Git audit complete. Frozen install succeeded; full baseline and native build running.
- No DEV-03 feature implementation yet. Next: complete baseline incl native offline save regression, then additive composition model and compatibility adapters.
- Logs: /workspace/.cache/dev03-baseline-{install,all,native-build}.log; activate /workspace/.toolchains/activate.sh.

### DEV-03 baseline and first implementation slice — 2026-10-08 JST

- Baseline PASS: frozen install, full check:all (110 TS / 9 Rust / 18 browser), both frontend builds,
  native bundled Tauri build, actual Linux offline viewer + page-management GUI flows.
- Added independent composition contracts and pure source/page plan + strict Split parser/filename
  logic; 20 focused tests initially passed. Source/page reorder, duplicates, aggregate limits, overlap
  policy and Unicode naming are explicit. Existing single-document editor is unchanged.
- Implementing bounded PDF compatibility inspection: annotations/actions/catalog/named destinations,
  outlines/page labels, detailed forms/signature capability reasons. Not connected to export yet:
  DEV-02 preservation gates must stay until destination/annotation copy/remap is tested.
- First compatibility run exposed a missing class brace (no tests executed); corrected immediately,
  focused tests/types currently rerunning. Do not treat that initial run as evidence.
- Remaining: remapping/composition serializer + Worker/backpressure transport, Web ZIP/native folder
  transactions, shared Merge/Split UI/preview/i18n, full regression/native/performance/docs/Git delivery.
- Current HEAD 4c1fe3a; all DEV-03 edits uncommitted. Active files: pdf-core/{composition,compatibility},
  viewer/composition-plan, mutation/compatibility, integration/compatibility.test and DEV-03 docs.
- Next exact step: inspect dev03-compat-{test,types}.log, resolve failures, then implement output
  remapping/validation before enabling expanded capability in existing page export.

### DEV-03 first green foundation checkpoint — 2026-10-08 JST

- Current branch dev/dev-03-merge-split; checkpoint follows verified base 4c1fe3a.
- `pnpm check` PASS: 147 TS tests, format/lint/boundaries/strict types, Web/Desktop production builds.
  Baseline Rust9/browser18/native/offline PASS before additive changes; final DEV-03 regression still pending.
- New backend tests independently reopen composition via PDF.js: exact equal-sized-page text ordering,
  rotations, named/internal/URI links, duplicated annotation ownership, missing-target warnings,
  outline hierarchy and original page labels. Forms distinguish real normal appearances from missing ones.
- First-slice code remains additive: existing mutation backend/gate/UI have NOT been changed yet.
  No Merge/Split production UI or multiple-save workflow is claimed implemented.
- Next exact implementation: connect the tested serializer/inspector to mutation backend with typed
  reason/warning propagation; add composition Worker with sequential reads/output acknowledgments;
  then registry/controller, local ZIP/native folder targets and shared UI. Read PDF_COMPOSITION_ARCHITECTURE.
- Primary files: packages/pdf-core/src/{composition,compatibility}.ts,
  packages/viewer/src/composition-plan.ts, packages/mutation/src/{compatibility,composition-backend}.ts,
  tests/integration/{compatibility,composition}.test.ts. Latest gate: dev03-first-check.log.
- No current test/build failure. Earlier syntax/type-only-import/control-regex issues corrected.
  Remaining requirements listed in docs/DEV_03_VALIDATION.md; DEV-03 stays IN PROGRESS.

### DEV-03 resume audit / checkpoint preparation — 2026-10-08 JST

- Actual HEAD remains 4c1fe3a on dev/dev-03-merge-split: prior “checkpoint” heading described
  preparation, not an existing commit. Sixteen staged files preserved; unstaged diff empty.
- No DEV-03 upstream/remote branch yet. Remote DEV-02 = 4c1fe3a. Remote main now 32aac6f
  (external PR #1 merge); current ancestry is correct and retained.
- A–E requirement classification added to DEV_03_VALIDATION. No confirmed product regression.
- Last successful complete source check: 147 TS tests, lint/types/format and both frontend builds.
  Native/Rust/browser evidence remains baseline only. New workflow tests are unimplemented.
- Next: green foundation checkpoint + normal push, then composition Worker transport, runtime
  compatibility integration, controller/intake, batch save targets and UI. No owned servers running.

### DEV-03 runtime integration checkpoint preparation — 2026-10-08 JST

- Foundation commit b5a91a98fcaa576feb0c7045747abe9549747998 pushed normally; remote matched,
  working tree was clean at that checkpoint. Main/DEV-02 history untouched.
- Continued only unfinished items: new bounded composition Worker/session/transport, source-owning
  composition controller, and shared compatibility serializer wired to existing page management.
- Added detailed localized capability refusals and internal-link policy/warnings; no PDF bytes reach UI.
- New tests: nine actual-parser transport tests, ten controller transaction/ownership tests.
  Existing browser suite: 18 PASS with supported links/annotations saved/reopened and password regression.
- Working files: mutation composition-{protocol,session,worker,engine}, load-pdf/backend/worker;
  viewer composition-controller/management, pdf-core mutation contracts, i18n JA/EN/KO and PageTools;
  integration/browser regressions and status docs. No Rust source changes in this slice.
- Next: finish running check:all (dev03-runtime-check-all.log), inspect staged diff, checkpoint this
  integrated slice; implement real browser ZIP/native folder targets and multiple intake, then Merge/Split UI.
- No known failing test; DEV-03 IN PROGRESS. Native composition/offline/benchmarks and final docs pending.

- Runtime slice full gate finished: `pnpm check:all` PASS (164 TS / 9 Rust / 18 browser),
  format/lint/boundaries/types, Rust fmt/clippy/test/check and Web/Desktop production builds.
  Log: /workspace/.cache/dev03-runtime-check-all.log. No failing checks or owned servers remain.
  This is an intermediate checkpoint, not DEV-03 completion.
