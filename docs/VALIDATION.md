# DEV-00 validation record

Date: 2026-10-06. Local Linux cloud machine; hosted GitHub Actions results are tracked separately.
Versions: Node 24.19.0, pnpm 11.19.0, TypeScript 6.0.3, Rust/Cargo 1.94.0,
Tauri CLI/runtime 2.12.1, Chromium 151.0.7922.173 (Debian system browser).
5 logical CPUs, 33 GiB RAM; Cargo parallelism 4, debug info disabled in dev/test profiles.

## Executed results

| Check                                                 | Result                                                                                                      |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Initial Git audit                                     | Clean README-only repository, initial `a69fbff`; DEV branch created                                         |
| `pnpm install`, then `pnpm install --frozen-lockfile` | Passed, both lockfiles retained                                                                             |
| Repeat cloud bootstrap                                | Passed; signed APT/sysroot setup, locked pnpm install, builds and native check                              |
| `pnpm check`                                          | Passed: format, ESLint/boundaries, strict package/root types, tests, builds                                 |
| Vitest                                                | **40 passed**, 7 files; no skipped/failed tests                                                             |
| Astro check                                           | 5 files, 0 errors, 0 warnings, 0 hints                                                                      |
| Web build                                             | 4 static HTML pages (entry + ja/en/ko), sitemap, hashed security headers                                    |
| Desktop frontend build                                | Vite production assets generated                                                                            |
| Rust fmt / clippy                                     | Passed; clippy warnings are errors                                                                          |
| `cargo test --workspace --locked`                     | **3 passed** domain tests; Desktop/doc-test targets contain 0 tests and are not claimed as functional tests |
| `cargo check --workspace --all-targets --locked`      | Passed, actual Tauri shell and native dependencies                                                          |
| `tauri build --debug --no-bundle --ci`                | Passed; native `target/debug/pdf-desktop` executable generated                                              |
| Playwright production smoke tests                     | **6 passed**, 0 skipped; real Chromium with static CSP headers                                              |
| `pnpm test:bench`                                     | 1 benchmark test passed; policy overhead only, no PDF performance claim                                     |
| `pnpm audit:deps`                                     | No known vulnerabilities at validation time                                                                 |
| `pnpm dev` / `pnpm dev:desktop-ui`                    | Started; browser verified Korean Web heading and Japanese Desktop language selection                        |
| `.env` / explicit `SITE_URL` override                 | Built outputs verified against different test origins; test `.env` removed, default build restored          |
| Git whitespace/artifact review                        | No unintended whitespace, credentials, caches, build outputs or PDF binaries selected                       |

Browser cases: all three languages hydrate under CSP and switch routes; entry detection respects
explicit routes; Desktop shared UI remains interactive after going offline without external requests;
server-rendered content works without JavaScript; localized sitemap and hreflang exist.
The policy benchmark has no cross-machine pass/fail performance threshold.

## Failures diagnosed and fixed during implementation

- Cloud home cache directories unavailable: use writable XDG/pnpm caches outside repository.
- Missing global Rust/GTK/WebKit: official rustup + signed Debian package sysroot, no verification bypass.
- Native linker needed already-installed runtime libraries: completed local overlay with host library links.
- Missing Tauri default icon: added small project SVG and required PNG/Windows ICO, no installer/mobile artifacts.
- JSON-LD script escaping: corrected and covered by security regression test.
- Native-source identifier versus architecture guard: used unambiguous PDF parameter names.
- JSON import attributes and Vite CSS types: aligned TS/Node/browser execution environments.
- Vitest 5 benchmark API and tooling declarations: corrected, then benchmark/root typecheck passed.
- Final review found environment-loading/cache inputs to strengthen: `.env` loading and security-header/config
  cache dependencies are explicit; actual build origin overrides tested.
- Final portability review replaced URL pathname handling with fileURLToPath for Windows paths
  and retained the required Windows icon source. Windows execution itself remains unrun.

## Self review

- Shared UI has no PDF engine implementation; local core has no network/platform dependency.
- Ad provider is null; update policy is GitHub Releases and signature-required, no active updater.
- Native capabilities empty; production CSP has no unsafe scripting/eval/frames.
- No processing server, upload/storage endpoint, telemetry or external runtime asset exists.
- Production origin is configurable; placeholder content is noindex and discloses no tools yet.
- Future mobile scope is documented without mobile targets; desktop paths stay out of shared domain.
- Full feature inventory and all original requirement sections are mapped in coverage document.
- README commands were exercised; resume documents preserve the actual checkpoint and next action.
- Small source icons are intentional; generated build outputs, native schemas, local configs and caches are ignored.

## Explicitly unrun / future checks

- Hosted GitHub Actions execution is not inferred from local equivalent commands.
- Native GUI interaction on real Windows/macOS and signed installer/update execution are release work.
- Actual PDF fixtures, malformed-parser cases, large-file/batch/OCR benchmarks wait for engine implementations.
- Cargo advisory audit and distribution license review remain release gates; Cargo fmt/clippy/tests are passed.
- A newly published cloud snapshot has not been restored/validated in a fresh task.

DEV-00 does not claim any of those future checks passed. See status/log for final checkpoint and push outcome.
