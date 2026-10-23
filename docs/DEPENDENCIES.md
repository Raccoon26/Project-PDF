# Dependency decisions

## DEV-07 CI correction — 2026-10-23

No project npm/Cargo dependency or lockfile changed. Both pnpm/action-setup references now pin official
v6.0.10 SHA0977fd99725f1db4007ccb2928dbb4e90d06cc86 (MIT). Inspected Node24 action metadata and
integrity-locked pnpm11.19.0 npm bootstrap. v4.4.0@fc06bc1 was evaluated but retains the pnpm8 installer
that emits DEP0169 through registry-auth toNerfDart/url.parse. The selected release fixes that cause,
while preserving project pnpm11.19.0, frozen-lockfile, setup-node pnpm caching and read-only permissions.
No broad upgrade or verification bypass. Hosted verification and exact trace: [recovery](DEV_07_CI_RECOVERY.md).
QPDF12.4.2 and Poppler26.09.0 Windows tools were checksum/digest-verified in OS temp for independent
testing only; neither is added to application distribution. Previous font/runtime license decisions stand.

RustSec audit0.22.2/DB640bf5a9 inspected432 locked packages: zero vulnerabilities, visible informational
RUSTSEC-2024-0370 (build proc-macro-error unmaintained) and RUSTSEC-2024-0429 (Linux GLib VariantStrIter
unsoundness). Current source has no production caller of array_iter_str; Windows excludes this GTK
path. Fixed GLib>=0.20 is incompatible with the GTK0.18 stack, so no isolated/broad platform upgrade
or ignore list was introduced. Detailed reachability, upstream follow-up and tool digest are in
[CI recovery](DEV_07_CI_RECOVERY.md). Reassess before new Variant API use or native stack upgrades.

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

## DEV-01 additions

- pdfjs-dist 6.4.299 (Apache-2.0): isolated Worker/canvas PDF renderer with bundled decoder/font assets.
  Its LICENSE and per-asset notices are retained in copied public assets; no CDN or cloud parser.
- @tauri-apps/api 2.12.1 and tauri-plugin-dialog 2.8.1 (MIT/Apache-2.0): local IPC/events and native picker.
  serde 1 (MIT/Apache-2.0) serializes grant descriptors. The dialog's transitive fs crate grants no
  application filesystem access; custom range commands are the only read surface.
- pdf-lib 1.17.1 and @pdf-lib/fontkit 1.1.1 (MIT), development only: synthetic fixture generation.
- Tiny renamed Noto CJK subset (SIL OFL): fixture glyphs; license/provenance retained with fixture.

PDF.js was selected for rendering only; this does not select editing/OCR/conversion engines.
The new viewer domain imports only core/pdf-core, and UI imports no PDF.js/native implementation.

## DEV-02/03 mutation and composition

pdf-lib 1.17.1 (MIT) is now a runtime adapter dependency isolated in packages/mutation, not just a
fixture generator. Its release cadence is slow; preservation and encrypted/form limitations are
explicit in PDF_MUTATION_ARCHITECTURE/PDF_COMPATIBILITY. It parses whole documents; Worker isolation,
aggregate limits and future engine substitution are necessary. No server fallback exists.

DEV-03 adds no npm/Cargo PDF/ZIP dependency. The small ZIP store writer uses CRC32/UTF-8 and bounded
Worker transfer; Python standard zipfile independently verifies its output. qpdf (Apache-2.0 since
v7) is a development-only independent PDF validator, not shipped or invoked by the application.
Python/qpdf are installed in CI; their licenses do not change application runtime dependencies.

## DEV-05

No npm/Cargo runtime dependency or lockfile change. Existing pdf-lib/PDF.js and browser local codecs
implement image conversion; existing CRC ZIP and native publication are reused. Pillow 12.3.0
(HPND-family license) is optional development tooling for synthetic fixture generation and independent
native image decoding, never shipped with the application. ICC test profiles are locally generated
sRGB via Pillow/LittleCMS, not third-party customer metadata. Detailed limitations are documented in
PDF_IMAGE_CONVERSION.md; no broad prepress color certification is claimed.

## DEV-06 reuse review

No dependency, lockfile, CSP or Tauri permission was added. Existing pdfjs-dist 6.4.299 (Apache-2.0)
now also provides its official streamed text extraction and TextLayer. Scoped geometry CSS is adapted
from Mozilla Foundation's PDF.js TextLayer rules; existing bundled PDF.js license notices remain.
Matching uses built-in Intl.Segmenter/Unicode normalization, selection uses native browser behavior,
and calibration stores only local numeric display data. No clipboard permission or network library.
The final `pnpm audit --audit-level high` reported no known vulnerabilities on 2026-10-13; this is an
advisory snapshot, not a guarantee. Existing pinned Rust dependencies are unchanged and covered by
locked builds/tests; no new Rust dependency advisory claim is inferred from the JavaScript audit.
