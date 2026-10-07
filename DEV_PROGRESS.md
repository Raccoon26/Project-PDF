# Development progress

Allowed states: NOT STARTED, IN PROGRESS, BLOCKED, DONE.

| DEV    | State       | Scope                                                     |
| ------ | ----------- | --------------------------------------------------------- |
| DEV-00 | DONE        | Foundation, validation and tested Git checkpoint complete |
| DEV-01 | IN PROGRESS | Local file pipeline and virtualized PDF Viewer            |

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

## Interruption checkpoint

Branch: `dev/dev-01-pdf-viewer`; last verified Git checkpoint `f20596c` (DEV-00).
DEV-01 implementation exists uncommitted; do not recreate it. Latest full gate PASS:
78 TS / 5 Rust / 12 browser tests, both frontend builds and native checks. Native executable built.
Actual Linux GUI offline namespace smoke passed; final benchmark refresh/docs/review/checkpoint/push remain.
Relevant files: packages/{viewer,pdfjs,platform-browser,pdf-core,ui}/src, apps/desktop/src-tauri/src/files.rs,
apps/desktop/src/native-source.ts, apps/web/src/components/WebApp.tsx, tests/{e2e,native,performance}.
Next: README dev-start validation, final benchmark, docs/coverage and staged diff audit, tested commit/push.
Cloud commands need `. /workspace/.toolchains/activate.sh` plus `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium`.
An earlier browser launch failure was caused by omitting that override; the corrected full gate passed.
No unresolved implementation/test blocker. Inspect Astro dev status before tests (owned dev server under validation).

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
