# Historical requirements coverage

Review and update this map on **every DEV**, including regressions to prior requirements.
Master spec IDs preserve the original DEV-00 request sections. “Foundation” never means the final
PDF feature works. Track actual completion and evidence in status/progress and validation records.

| Requirement                | DEV-00 implementation / source                             | Future obligation                                     |
| -------------------------- | ---------------------------------------------------------- | ----------------------------------------------------- |
| R00 initial audit          | DEV log, branch, initial commit                            | Repeat Git/state audit every task                     |
| R01 promise                | i18n brand copy, master spec                               | Verify every shipped function stays free/private      |
| R02 Web/Desktop            | apps/web, apps/desktop, shared UI                          | Device-aware workload advice, batch/multicore         |
| R03 full feature inventory | Master feature table                                       | All listed tools, Office/text Beta if needed          |
| R04 architecture           | packages, Rust crate, engine contracts                     | Implement adapters without coupling                   |
| R05 local processing       | boundary lint + security tests                             | Negative data-flow tests with actual documents        |
| R06 offline                | no external assets, offline frontend test                  | Real offline tools/models/cache policy                |
| R07 ads                    | NullAdProvider, timeout tests, footer slot                 | AdSense/Playwire isolation + approval                 |
| R08 updates                | contracts/policy, release design                           | Signed GitHub updater from v1.0                       |
| R09 CI                     | .github/workflows/ci.yml                                   | Windows/macOS signed release jobs                     |
| R10 testing                | Vitest, Playwright, Rust, fixtures/benchmark policy        | Real PDF regression/large-file corpus                 |
| R11 locales                | ja/en/ko resources + detection/persistence tests           | New catalogs, plurals, translated tool errors         |
| R12 SEO                    | static localized routes/meta/sitemap + SEO contracts/tests | Actual localized tool content and launch indexability |
| R13 mobile                 | Architecture future boundary                               | No current implementation; later authorization        |
| R14 performance            | budgets/range I/O/cancellation contracts + tests           | Enforced worker/native limits and benchmarks          |
| R15 security               | empty capabilities, CSP, escaping/boundary tests           | Parser/temp/ad isolation/updater verification         |
| R16 documents              | All required root docs + docs/                             | Keep synchronized with code                           |
| R17 agent rules            | AGENTS.md                                                  | Apply every task                                      |
| R18 interruption           | docs/RESUME.md, status/log                                 | Record honest failure/next-action checkpoints         |
| R19 Git                    | DEV branch, conventional checkpoints                       | Preserve main, tested normal pushes                   |
| R20 developer experience   | Root scripts, README, pins and lockfiles                   | Keep fresh install reproducible                       |
| R21 quality                | strict TS, ESLint, Rust forbid unsafe/clippy               | Dependency/API review on additions                    |
| R22 foundation scope       | Shared shells/contracts only                               | No implied PDF capabilities                           |
| R23 self review            | docs/VALIDATION.md review record                           | Repeat before DONE                                    |
| R24 validation             | Required local gates in validation record                  | Hosted CI/target release validation separate          |
| R25 status                 | PROJECT_STATUS.md, DEV_PROGRESS.md                         | Evidence before DONE                                  |
| R26 checkpoint             | git log, final delivery evidence                           | No secrets/generated outputs; no force push           |
| R27 final report           | User delivery summary and status                           | Actual hashes, results, blockers                      |

## Change procedure

For each DEV: enumerate touched IDs, inspect unaffected historical invariants, add regression cases
where behavior changes and record any unsatisfied acceptance criteria. Requirements may be added;
removal or narrowing requires explicit user direction with rationale. Do not silently mark future
features as completed because an interface or placeholder exists.

## DEV-01 historical audit — 2026-10-07

Reviewed R00–R27 against the original master inventory; no feature removed or future requirement
marked implemented merely because it has an interface. Full DEV-01 request is retained at
`dev/DEV-01_REQUEST.md` (sections 0–49 and acceptance criteria).

| DEV-01 requirement group                  | Evidence / implementation                                                                            |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 0–3 verified base/audit                   | f20596c branch ancestry, DEV-00 gate rerun before changes, resume audit log                          |
| 4–10 local pipeline/architecture          | pdf-core additive contracts, viewer/controller, browser source, native grant commands, i18n          |
| 11–19 rendering/navigation/virtualization | DocumentView, CanvasPage, layout/policy/scheduler unit and real Worker E2E                           |
| 20–23 lifecycle/password/errors           | controller/adapter cleanup, password E2E, error fixtures, StrictMode canvas regression               |
| 24–28 warning/offline/responsive/a11y     | central policy, mobile browser/keyboard/drop tests, dialog, native offline smoke                     |
| 29–34 performance/tests/stress            | fixture generator, opt-in real benchmark, 1000-page/open-close/zoom tests                            |
| 35–39 workspace/i18n/SEO/security/mobile  | shared toolbar/sidebar/canvas, JA/EN/KO, unchanged static SEO tests, safe actions, no mobile targets |
| 40–49 coverage/docs/resume/gates/Git      | this audit, viewer docs, status/progress, full gate and final checkpoint evidence                    |

R05/R06/R10/R14/R15 now have real viewer evidence. R07/R08 remain isolated placeholders; AdSense,
Playwire and signed GitHub Releases updater-from-v1.0 obligations are unchanged. R03 full long-term
feature list remains future scope except read-only viewing. R12 retains environment-derived origins,
canonical/hreflang/sitemap and noindex pending launch. R13 has no native mobile implementation.
Native file permissions are the intentional minimal expansion of DEV-00's empty capability, covered
by explicit allowlist/Rust validation tests. No server PDF processing, external document data flow,
ad/updater coupling or arbitrary path/shell command was introduced. Unexecuted release matrix checks
are listed as limitations, not silently passed. DEV-01 completion requires the final Git checkpoint.
