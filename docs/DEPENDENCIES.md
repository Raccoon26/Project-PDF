# Dependency decisions

DEV-24 uses the existing local PDF.js raster path, Tesseract models and
PDF-lib/fontkit/PDFium verification. The bounded layout Worker uses browser
Canvas and typed arrays. No dependency, model, font or lockfile is added.

DEV-23 reuses the pinned local Noto Sans CJK font, fontkit, PDF-lib and
PDFium WebAssembly for Unicode text-layer generation and output verification.
It adds no engine, font, model, runtime dependency or license obligation.
See [searchable PDF](DEV_23_SEARCHABLE_PDF.md).

DEV-22 prepares OCR rasters in a same-origin module Worker using browser
canvas APIs. It reuses the pinned DEV-21 recognition assets, adds no
runtime or build dependency, and retains the existing security-audit
counts. See the [preprocessing and package evidence](DEV_22_OCR.md).

DEV-21 keeps the Tesseract.js and Tesseract.js-core 7.0.0 runtime and
adds three Apache-2.0 model files to the already bundled English
model. The build pins the models by SHA-256. The source archives and
build inputs share the same upstream `tessdata_fast` revision
`65727574dfcd264acbb0c3e07860e4e9e9b22185` (4.1.0).
Windows packaging lists each model, its SHA-256 and license in the SBOM.
The Best models were used in development evaluation only. They add no
runtime dependencies or package bytes.

| Added model            |     Bytes | Upstream Git blob                          | SHA-256                                                            |
| ---------------------- | --------: | ------------------------------------------ | ------------------------------------------------------------------ |
| `jpn.traineddata`      | 2,471,260 | `c4178f89991bde90b7fdc647e3e1901868423bd0` | `1f5de9236d2e85f5fdf4b3c500f2d4926f8d9449f28f5394472d9e8d83b91b4d` |
| `kor.traineddata`      | 1,677,415 | `60986d44497689f3abace0b148199476d93292e1` | `6b85e11d9bbf07863b97b3523b1b112844c43e713df8b66418a081fd1060b3b2` |
| `jpn_vert.traineddata` | 3,037,480 | `43f38defe4b83588876d0d7a6dee928be1b73af0` | `bf1e2640954691797e2dc14f38533e601b59ee37958698ae0f0b81dc6f09c71b` |

[Pinned Fast models and license](https://github.com/tesseract-ocr/tessdata_fast/tree/65727574dfcd264acbb0c3e07860e4e9e9b22185) ·
[DEV-21 evaluation](DEV_21_OCR.md)

The first DEV-21 audit flagged the existing Vite 8.3.3 pin as Critical.
The build and test graph now uses Vite 8.3.7 and Rolldown 1.2.19. The
frozen install and repeat high-severity audit passed. Eight Moderate
and one Low npm advisories and seven existing RustSec warnings remain.
No Rust lockfile or OCR engine dependency changed.
[Vite advisory and patched range](https://github.com/advisories/GHSA-p4f5-76q4-ffq7)

DEV-20 pins Tesseract.js and Tesseract.js-core 7.0.0 as build
dependencies. The distributable uses only the reviewed classic Worker,
scalar LSTM JavaScript loader, WebAssembly binary and the English
`tessdata_fast` 4.1.0 model. The OpenCollective install hook stays
disabled. The build verifies every distributed runtime input by SHA-256.
The license notices cover the browser code and native code compiled into
WebAssembly, with source commit URLs. The Windows SBOM fingerprints the
OCR worker, loader, WebAssembly and model. OCRAD is isolated test tooling
and has no production dependency entry.

| OCR input           | Upstream revision                          | SHA-256                                                            |
| ------------------- | ------------------------------------------ | ------------------------------------------------------------------ |
| Tesseract Worker    | `42eae669e4b3a66429d8516f078912cc747a89df` | `576b7df7e3393e137e51849357c9adb53fe7ac1bb69bfa06cf3d61520f182c6d` |
| Scalar LSTM loader  | `acffef2b66eb44a31df297e11d905f4b39001068` | `6510efc4e8b45c5465df30679b9911ffe0071cd2ee982fa064e6f5136ef2de85` |
| Scalar LSTM WASM    | `acffef2b66eb44a31df297e11d905f4b39001068` | `66b17df6e20c5329a17ffa9c202a47eaa3e32500b253d4c7f38e7f2bc01457c3` |
| English traineddata | `65727574dfcd264acbb0c3e07860e4e9e9b22185` | `7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2` |

The audit high gate passed with eight moderate and one low report.
The advisories were for Astro, minimatch, css-what and semver. See
[third-party notices](../assets/ocr/THIRD-PARTY.txt) and
[candidate results](DEV_20_BENCHMARK.md).
The English model also matches upstream Git blob
`bbef4675053b5b468cdb477053e28b1c698ba08e`.
RustSec audited the unchanged Rust lockfile and reported the seven
warnings already tracked in the [Beta 3 security review](DEV_19_SECURITY.md).

DEV-19 keeps the existing dependency pins. Windows packaging writes a
CycloneDX 1.6 inventory and separate license notices. The Windows graph,
packaged asset hashes, Microsoft payload signature and advisory reachability
are recorded in the [DEV-19 security review](DEV_19_SECURITY.md).

DEV-18 reuses the pinned browser engines and installed validation tools.
The registry reports EmbedPDF runtime 3.7.0 and QPDF wrapper 0.1.2. The
new runtime requires its own pixel, graph and rendering review. The
QPDF Wasm wrapper still ships the verified 12.4.3 build. Track parser
fixes in upstream 12.4.4, under the existing bounds and Worker isolation.
[EmbedPDF runtime revisions](https://github.com/embedpdf/embed-pdf-viewer/releases) ·
[QPDF release notes](https://qpdf.readthedocs.io/en/latest/release-notes.html)

The DEV-18 npm audit recorded six moderate advisories and one low advisory.
The Astro findings involve dynamic tag names and the Node image endpoint.
PDFNeko uses fixed templates and static output. The CSS parser findings
reach this repository through the Astro build's SVGO dependency, and the
minimatch findings concern globs in the development tool graph. PDF data
stays on the existing engine path. The matched benchmark keeps the same
dependency pins. RustSec found no vulnerability errors and reported the
seven previously tracked warnings. Raw audit records are under `.dev/logs`.
[Node image endpoint advisory](https://github.com/advisories/GHSA-r3h5-4585-7x3w) ·
[Dynamic tag advisory](https://github.com/advisories/GHSA-mh32-jxcr-mh9f)

DEV-17 pins the Apache-2.0 EmbedPDF runtime and Wasm package at 3.6.0.
The build verifies the Wasm binary and appends the PDFium and EmbedPDF
license text to the browser and Windows distribution. The worker uses the
packaged binary for genuine page-content removal. QPDF retains its
verified existing version. See the [DEV-17 security review](DEV_17_SECURITY.md).

DEV-16 pins `@wasm-zoo/qpdf` 0.1.2 as a build input and bundles QPDF 12.4.3
under Apache-2.0 with accompanying notices. `saxes` 6.0.0 (ISC) provides the
local namespace-aware XML parser and brings in `xmlchars` 2.2.0 (MIT). The
[security review](DEV_16_SECURITY.md) records the build provenance, use of
the bundled cryptography, advisories, and containment measures.

DEV-15 declares `pako` 1.0.11 directly in the mutation package. The same
MIT-licensed version already serves PDF-lib. Compression uses Pako's
incremental callback to cap output from Flate streams. It uses the pinned
PDF and browser dependencies and no external PDF executable at runtime.

DEV-14 uses the pinned PDF libraries and existing CJK font. It adds no
dependency, font download, capability or execution policy change. Local
and hosted audit evidence is tracked in [DEV-14 validation](DEV_14_VALIDATION.md).

## DEV-13 AcroForms

Form editing reuses the locked pdf-lib, fontkit and PDF.js dependencies
and the existing Noto font asset. The parsing and JSON exchange paths add
no packages. The latest npm high-severity gate reported six moderate and one
low advisory. Track the existing RustSec warnings in the validation record.
The DEV-13 recovery reuses the locked PDF object copier and existing
validators. No package, license, or lockfile changes are required.

## DEV-12 offline CMS verification

`pkijs` 4.0.1 and its matching `asn1js` 4.1.0 parser are pinned BSD-3-Clause
libraries. They are used only in the local mutation Worker for supported CMS
verification and certificate metadata. The PKIjs backend delegates supported
signature operations to Web Crypto. ASN.1 limits and an algorithm allowlist
restrict the application entry point. The lockfile also includes `bytestreamjs`,
`@peculiar/utils` and `@noble/hashes` from the pinned libraries. The noble hash
peer activation in the jsdom test graph is recorded in the same lockfile.
See [PKIjs source](https://github.com/PeculiarVentures/PKI.js) and
[ASN1js source](https://github.com/PeculiarVentures/asn1.js).

The refreshed high-severity npm audit passed with the same six moderate and
one low findings. Existing paths and update constraints are listed below.

## DEV-11 advisory and license review

The npm high-severity gate passed with six moderate and one low advisory.
RustSec reported seven warnings and zero vulnerability errors. DEV-11 adds no
dependency and reuses the existing local font assets and attribution.

| Advisory                                                                                                                                                                                                                     | Actual dependency path and exposure                                                                                                                                                                                                                                                | Patched version and status                                                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4)                                                                           | Moderate. `minimatch` 10.2.6 enters through ESLint, its config array and the TypeScript ESLint parser. Lint patterns are repository-controlled development inputs. These paths are outside the PDF runtime.                                                                        | 11.0.1 and 11.0.8 respectively. Track a coordinated parent upgrade because existing parents pin the previous major and a forced override can change module resolution.                                                                                                              |
| [GHSA-mh32-jxcr-mh9f](https://github.com/advisories/GHSA-mh32-jxcr-mh9f)                                                                                                                                                     | Low. Astro 7.3.5 dynamic tag names can receive untrusted HTML. PDFNeko uses fixed tags and builds static pages.                                                                                                                                                                    | 7.4.5. Upgrade together with the next Astro security maintenance.                                                                                                                                                                                                                   |
| [GHSA-r3h5-4585-7x3w](https://github.com/advisories/GHSA-r3h5-4585-7x3w)                                                                                                                                                     | Moderate. Astro 7.3.5 with a Node image endpoint has a file-read risk. PDFNeko deploys static output without the Node adapter or that endpoint.                                                                                                                                    | 7.4.7 exists. The targeted update was blocked because the pre-existing dependencies are linked to the legacy pnpm store. A clean, compliant dependency installation can validate this minor upgrade and its Vite range. The current lockfile and audit thresholds remain unchanged. |
| [GHSA-4x64-245j-54h4](https://github.com/advisories/GHSA-4x64-245j-54h4), [GHSA-2xp8-p559-r942](https://github.com/advisories/GHSA-2xp8-p559-r942), [GHSA-9j36-46c5-8qff](https://github.com/advisories/GHSA-9j36-46c5-8qff) | Moderate. `css-what` 7.0.0 enters through SVGO and `css-select` in Astro's build. Malformed or deeply nested selectors are relevant when processing untrusted selectors. The static build uses repository-controlled assets. User documents do not pass through the CSS toolchain. | 8.1.0 for all three. SVGO 4.1.0 lacks that compatible resolution. Track an upstream version with the matching selector dependencies.                                                                                                                                                |
| [RUSTSEC-2026-0543](https://rustsec.org/advisories/RUSTSEC-2026-0543.html)                                                                                                                                                   | Unmaintained `chrono` 0.4.45 in transitive native dependencies. The device PDF date field uses explicit user input.                                                                                                                                                                | No patched release specified. Track parent migration.                                                                                                                                                                                                                               |
| [RUSTSEC-2024-0370](https://rustsec.org/advisories/RUSTSEC-2024-0370.html)                                                                                                                                                   | Unmaintained `proc-macro-error` 1.0.4 in transitive build macros.                                                                                                                                                                                                                  | No patched release specified. Track parent migration.                                                                                                                                                                                                                               |
| [RUSTSEC-2024-0429](https://rustsec.org/advisories/RUSTSEC-2024-0429.html)                                                                                                                                                   | Unsound `glib` 0.18.5 `VariantStrIter` in the Linux GTK stack. The Windows build uses WebView2.                                                                                                                                                                                    | 0.20.0 or later. A GTK/Tauri-compatible migration needs Linux validation.                                                                                                                                                                                                           |
| Cargo yanks                                                                                                                                                                                                                  | `pin-project-lite` 0.2.17 and `serde`, `serde_core`, `serde_derive` 1.0.229 remain locked. Cargo audit reports registry yanks separately from security vulnerabilities.                                                                                                            | Track compatible non-yanked releases through the locked parent graph. Frozen installation and locked validation retain checksum verification.                                                                                                                                       |

## DEV-10 native browser activation

The desktop adapter uses MIT-licensed `open` 5.4.5 with
`shellexecute-on-windows` to hand an explicitly selected HTTP(S) address to
the OS. The app validates the scheme, host and lack of credentials before
delegating. This avoids a general Tauri shell plugin or remote WebView window.
The lockfile also records the crate's platform detection dependencies.
[Crate manifest and license](https://docs.rs/crate/open/5.4.5/source/Cargo.toml.orig)

## Windows Desktop BETA-02

The refreshed workspace RustSec audit identified RUSTSEC-2026-0594 in `cookie` 0.18.2.
The lockfile now uses the compatible 0.18.3 patch from crates.io. The advisory concerns
private cookie state after a Unix fork, and the patched workspace keeps the native WebView
dependency current across platforms. No vulnerability suppression was added.
[RustSec advisory](https://rustsec.org/advisories/RUSTSEC-2026-0594.html)

The image insertion checkpoint also refreshed the dependency audit. The existing development-only
ESLint dependency now resolves `cross-spawn` 7.1.1 instead of 7.0.6. The existing Rust JSON
dependency now resolves `serde_json` 1.0.157 instead of 1.0.151. Both are compatible updates within
their existing dependency families. The MIT JavaScript and MIT/Apache-2.0 Rust licensing remains
compatible. The audits retain their existing thresholds and report remaining warnings.
[cross-spawn advisory](https://github.com/advisories/GHSA-w3gc-668g-rf8f) ·
[RustSec advisory database](https://github.com/RustSec/advisory-db/tree/main/crates/serde_json)

## DEV-08 Windows continuation

RustSec identified an issue in `url` 2.5.8 and an advisory for Tokio 1.53.2. The targeted lockfile
updates select `url` 2.5.9, its required `form_urlencoded` 1.2.3 and Tokio 1.53.3. The changes retain
existing dependency families and licensing, and keep locked dependency verification enabled.
[URL advisory](https://rustsec.org/advisories/RUSTSEC-2026-0592.html) ·
[Tokio advisory](https://rustsec.org/advisories/RUSTSEC-2026-0386.html)

The high-severity npm audit gate passes. Two Astro advisories concern dynamic tag attribute
injection and an image endpoint in `@astrojs/node`. PDFNeko builds fixed local templates as a static
site without that server adapter, and document contents do not supply Astro component names.
The remaining minimatch advisory concerns pattern expansion in development lint dependencies.
Lint patterns come from the repository. No audit suppression was added.
[Astro tag advisory](https://github.com/advisories/GHSA-mh32-jxcr-mh9f) ·
[Astro image endpoint advisory](https://github.com/advisories/GHSA-r3h5-4585-7x3w) ·
[minimatch advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249)

## DEV-07 CI recovery — 2026-10-23

No project npm/Cargo dependency, lockfile or runtime font/license changed. Both pnpm/action-setup
references pin official MIT v6.0.10 SHA0977fd99725f1db4007ccb2928dbb4e90d06cc86: Node24 metadata,
committed integrity-locked pnpm11.19.0 npm bootstrap, packageManager target pin. Evaluated v4.4.0
fc06bc1257f339d1d5d8b3a19a8cae5388b55320 still bootstraps old pnpm8 registry-auth url.parse, so it does
not solve DEP0169. v6.1.0's pnpm12 support is not needed for this pnpm11 project. No broad update,
permission change or verification bypass. Source ef0a951/2631b5e hosted Push+PR installs/builds pass,
Node20/DEP0169 gone; pnpm/Rust warm caches restored. Final-head evidence is in CI recovery.

An upstream nonblocking pnpm-home layout notice remains visible: the action creates bootstrap shims
in dest/node_modules/.bin, then adds PNPM_HOME/bin first for v11 self-update. Exact11.19.0, frozen
install, store path and cache are verified. No environment/log suppression or action fork was added.
QPDF12.4.2/Poppler26.09.0 and cargo-audit0.22.2 were official-asset checksum/digest verified in temporary
validation tooling, not application distribution. Provenance/digests are recorded in CI recovery.

npm audit629 entries: no vulnerabilities. RustSec DB640bf5a9/432 packages: zero vulnerability entries,
visible INFO RUSTSEC-2024-0370 (build macro unmaintained) and RUSTSEC-2024-0429 (GLib VariantStrIter
unsoundness). Current production source has no array_iter_str caller; Windows excludes this GTK path.
GLib>=0.20 cannot replace the GTK0.18 types in isolation. Retain visible findings, coordinated-upstream
follow-up and re-audit before new API/native stack use; no ignore list or unsafe policy relaxation.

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
