# Dependency decisions

DEV-00 installs only shell/build/test dependencies; no PDF parser, OCR model, ad SDK, updater
plugin, HTTP client or cloud service dependency is added to local domain packages.

| Dependency group                         | Reason                                                                                                                |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Astro + @astrojs/react                   | Static, localized SEO pages with a shared React island; no server adapter                                             |
| React / React DOM                        | Shared Web/Desktop presentation and accessible language controls                                                      |
| Vite                                     | Desktop bundling/HMR; Web environment loading before Astro site configuration                                         |
| oxc-transform-react                      | Explicit peer required by the pinned Astro React integration                                                          |
| @tauri-apps/cli, tauri, tauri-build      | Real native Desktop shell/configuration/build without privileged plugins                                              |
| TypeScript 6.0.3                         | Strict public contracts; compatible with Astro check and typescript-eslint (TS 7 is outside their current peer range) |
| pnpm / Turbo                             | Locked workspace dependencies and small task graph/cache; no remote cache configured                                  |
| ESLint / typescript-eslint / react-hooks | TypeScript and React correctness, explicit imports and lifecycle rules                                                |
| Prettier / Astro plugin                  | Consistent source/docs/config formatting including Astro templates                                                    |
| Vitest / jsdom / Testing Library         | Unit, integration, security and shared UI behavior tests                                                              |
| Playwright                               | Real Chromium hydration/CSP/locale/static SEO and offline frontend checks                                             |
| @types packages / @astrojs/check         | Node/React/Astro compile-time validation                                                                              |

Direct JavaScript versions and package manager are pinned; `pnpm-lock.yaml` and root `Cargo.lock`
fix transitive resolution. Rust toolchain is pinned to 1.94.0; Tauri 2 semver declarations are
resolved through the committed lockfile and `--locked` checks. Rust domain has zero dependencies.

Add dependencies only for an identified capability, considering maintenance, size, local/offline
support, licensing and security. Engine selection must include a license/redistribution review
before shipping; do not assume every engine supports every planned feature.
Dependabot prepares npm/Cargo/action updates for review; it does not authorize automatic merge.
GitHub Actions are pinned to inspected tag commit SHAs. Audit commands and release gates are
in README and RELEASE_CHECKLIST. Build-time tooling network access is separate from product
runtime/document data flow. DEV-00 JavaScript audit reported no known vulnerabilities.
