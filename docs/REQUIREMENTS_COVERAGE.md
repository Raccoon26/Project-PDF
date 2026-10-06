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
