# Development progress

Allowed states: NOT STARTED, IN PROGRESS, BLOCKED, DONE.

| DEV    | State       | Scope                                                                  |
| ------ | ----------- | ---------------------------------------------------------------------- |
| DEV-00 | DONE        | Foundation, validation and tested Git checkpoint complete              |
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
- Final staged diff/secret/artifact review passed; source checkpoint `c723fa6` created after the full green gate.
- Normal push to `origin/dev/dev-00-foundation` succeeded; remote SHA matched the source checkpoint.
- DEV-00 marked DONE only after successful checks and checkpoint. Final documentation records delivery/DEV-01 handoff.

## Interruption checkpoint

Branch: `dev/dev-00-foundation`. DEV-00 is DONE; DEV-01 is NOT STARTED.
Source checkpoint: `c723fa64c3b06edac51a7be99bc1c13cc54fdf76`, pushed and verified against the remote.
The final documentation checkpoint follows it; `git log` is authoritative for its hash.
Full `pnpm check:all` passed (40 TS, 3 Rust, 6 browser tests). Native executable build also passed.
No unfinished DEV-00 implementation or required-test blocker remains. No owned dev servers are left running.
Next: audit current state with `docs/RESUME.md`, agree DEV-01 scope, then start a new DEV branch.
Cloud install/start settings are saved but publication/fresh-task restoration is not claimed.

## DEV-01 preparation

Read master/status/architecture/AGENTS and historical coverage. Agree the next slice before implementation;
recommended first local file/viewer flow needs engine/license review, bounded local I/O/Worker contracts,
small synthetic fixtures, accessible localized UI and regression tests. No DEV-01 work is included in DEV-00.
