# Project status

Updated: 2026-10-06. Repository state and executed checks are authoritative.

## Current DEV

DEV-00 — **DONE** on `dev/dev-00-foundation`.
All required foundation checks passed and source checkpoint `c723fa6` was created and normally pushed.
The remote branch SHA was verified. This final documentation checkpoint records completion.
DEV-01 can start from this baseline; production release readiness remains **not ready**.

## Implemented

- pnpm/Turbo monorepo; Node/pnpm/TypeScript/Rust pins and committed dependency lockfiles.
- Astro static Web and Vite/React + Tauri 2 Desktop skeleton sharing UI and ja/en/ko resources.
- Local job/resource/cancellation contracts; library-neutral PDF engine/renderer/editor/converter/OCR interfaces.
- Separate optional network package: NullAdProvider, bounded service failure handling, signed GitHub update contracts.
- Configurable static SEO, locale routes/detection/preferences, CSP/permission and dependency boundary checks.
- Vitest, component/integration/security tests, Playwright, Rust tests and benchmark/fixture infrastructure.
- Linux CI for JavaScript and native validation; future release workflow/signing design.
- Complete master requirements, architecture, coverage, release checklist and interruption/resume documentation.

## Verified

`pnpm check` passed; 40 Vitest tests passed. Rust fmt/clippy/check passed and 3 domain tests passed.
6 browser smoke tests passed. Native Tauri debug executable built. Development servers and configurable
site origins verified. Dependency audit reported no known JavaScript vulnerabilities. See `docs/VALIDATION.md`.

## Not implemented / known limitations

No actual PDF viewer/operations/engine, OCR models, document I/O, ad SDK, updater execution, telemetry,
Web offline PWA or mobile app. Fixture/benchmark scaffolding is not a PDF performance claim.
No production domain or final distribution identity/license has been selected. Preview stays noindex.
Native GUI and signed Windows/macOS release testing are future release gates. Hosted CI results are
not yet established by this local validation. There are no unresolved DEV-00 code/setup blockers.

## Cloud environment

Use `. /workspace/.toolchains/activate.sh` before development commands in this snapshot.
Rust and signed Debian GTK/WebKit sysroot live outside Git. Reusable `install_script` and `start_skill`
were saved in the cloud environment draft; saving does not publish or prove fresh-task restoration.
Review/save those settings and publish the prepared snapshot when desired. No secrets are required.
Validation servers have been stopped; processes must be restarted for later work.

## Next actions / DEV-01 handoff

1. DEV-00 source checkpoint: `c723fa64c3b06edac51a7be99bc1c13cc54fdf76` (remote write confirmed).
2. Use `git log` for the final documentation checkpoint and `git ls-remote origin refs/heads/dev/dev-00-foundation` to verify the latest remote tip.
3. DEV-01 is NOT STARTED. Recommended scope: a first local file/viewer vertical slice, agreed before implementation.
4. For DEV-01 review renderer licensing (PDF.js candidate), local source ownership, Worker cancellation,
   malformed/resource-limit fixtures, accessible loading/error UI, native permission scope and ja/en/ko copy.
5. Preserve complete long-term inventory and boundary guarantees; no server fallback or mobile work.

## Resume

Follow `docs/RESUME.md`: Git status/diffs/log -> status/progress/current DEV -> builds/tests -> audit
failures/incomplete work -> continue. Do not redo existing files or assume completion from summaries.
