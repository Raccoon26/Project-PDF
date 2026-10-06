# Development progress

Allowed states: NOT STARTED, IN PROGRESS, BLOCKED, DONE.

| DEV    | State       | Scope                                                                  |
| ------ | ----------- | ---------------------------------------------------------------------- |
| DEV-00 | IN PROGRESS | Foundation and validation complete; final Git checkpoint pending       |
| DEV-01 | NOT STARTED | Scope to be agreed; recommended first local file/viewer vertical slice |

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
- Final staged review and tested Git checkpoint are next. DEV-00 remains IN PROGRESS until checkpoint completion.

## Interruption checkpoint

Branch: `dev/dev-00-foundation`. All foundation code currently uncommitted; initial Git checkpoint remains `a69fbff`.
Tests are green; see validation record. No owned dev servers intentionally left running.
Next: run `pnpm check:all` with cloud activation/system Chromium, review `git diff --cached`, then create
logical checkpoint(s), normal-push DEV branch if permitted, and record final DONE/delivery state.
If interrupted, inspect actual Git state before trusting this paragraph; a checkpoint may have completed.

## DEV-01 preparation

Read master/status/architecture/AGENTS and historical coverage. Agree the next slice before implementation;
recommended first local file/viewer flow needs engine/license review, bounded local I/O/Worker contracts,
small synthetic fixtures, accessible localized UI and regression tests. No DEV-01 work is included in DEV-00.
