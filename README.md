# PDFNeko

A multilingual, free PDF platform for Web and Desktop. **LOCAL-ONLY PDF PROCESSING**:
user file → user device → user result file. No PDF processing backend, document upload/storage server
or PDF-job database. Ads/updates never receive document data or gate core features.

**Your files never leave your device.**

Beta 4 includes [local OCR](docs/DEV_22_OCR.md) for English,
Japanese, Korean and selected mixed languages in scanned PDFs and local
PNG, JPEG and WebP images. Choose Vertical Japanese for upright columns.
Compare scan preparation before and after, recognize a selected area or
copy the full OCR result to the clipboard.
Save reviewed PDF recognition as a [searchable PDF copy](docs/DEV_23_SEARCHABLE_PDF.md)
with original imagery and externally selectable text.
Use [Advanced OCR](docs/DEV_24_OCR_LAYOUT.md) to inspect document regions,
table cells, mixed writing directions and reading order. Batch OCR processes
local PDFs sequentially and saves independently verified copies.

**ファイルは端末から外に出ません。**

**파일은 사용자의 기기에서만 처리됩니다.**

PDFNeko 0.1.0-beta.4 is available as a limited Windows x64 prerelease.
The verified environment is Windows 10 Pro 22H2 x64 with WebView2 Evergreen
already installed. [GitHub prerelease](https://github.com/Raccoon26/Project-PDF/releases/tag/v0.1.0-beta.4) ·
[Download offline Setup](https://github.com/Raccoon26/Project-PDF/releases/download/v0.1.0-beta.4/PDFNeko_0.1.0-beta.4_x64-setup.exe) ·
[Installation, localized release notes and verification](docs/WINDOWS_BETA_04.md)

The [Beta 3 prerelease](https://github.com/Raccoon26/Project-PDF/releases/tag/v0.1.0-beta.3)
also remains available.

The [DEV-18 performance record](docs/DEV_18_BENCHMARK.md) tracks local
startup, rendering, repeated document use and output processing. Large
standard-font redaction plans use bounded batches with full-save
verification. See the [operation limits](docs/DEV_18_PERFORMANCE_AUDIT.md).

[Permanent redaction](docs/PDF_REDACTION.md) provides an on-device workflow
for marking and removing supported text, image and vector content. Review
the verified copy and any selected [hidden-data cleanup](docs/PDF_SANITIZATION.md)
before saving it separately.

**Forms** supports standard AcroForm filling and design with page editing
and composition for eligible files. [PDF compression](docs/PDF_COMPRESSION.md)
is available in the local Web and Desktop workspace, with lossless and optional
lossy modes. DEV-14 extends the editor to copied and
new pages during the same session.
See the [forms guide](docs/PDF_ACROFORMS.md),
[format compatibility](docs/PDF_FORM_COMPATIBILITY.md) and
[validation status](docs/DEV_14_VALIDATION.md).

DEV-12A groups the shared document tools, preserves the viewed point at
different zoom levels and adds keyboard-accessible disclosures and resizable
docks. See the [control system](docs/design/DEV_12A_COMPONENT_SYSTEM.md) and
[validation record](docs/DEV_12A_VALIDATION.md).

DEV-12 adds handwritten, image and typed visual signatures, stamps and an
optional local library. The viewer can inspect the integrity and covered
revision of supported digital signatures. See the [signature guide](docs/PDF_SIGNATURES.md)
and [digital signature security policy](docs/PDF_DIGITAL_SIGNATURE_SECURITY.md).

DEV-11 adds text and image watermarks, printed page numbers, and headers and
footers. Choose **Page decorations** in the local Web or Desktop viewer. See the
[workflow and support limits](docs/PDF_DOCUMENT_DECORATIONS.md) and
[validation record](docs/DEV_11_VALIDATION.md).

DEV-10 adds link editing, bookmarks, named destinations and page labels in the shared
viewer. See the [navigation guide](docs/PDF_NAVIGATION.md) and
[validation record](docs/DEV_10_VALIDATION.md).

Local PDF viewing and non-destructive page management are implemented. DEV-03 adds shared Merge/Split
workflows, local ZIP/native folder saving and compatibility expansion. DEV-04 adds visual/numeric Crop,
Fit/canvas Resize and blank-page insertion with local save/reopen validation; evidence is recorded in
[PROJECT_STATUS.md](PROJECT_STATUS.md). No accounts, servers, API keys, ads or uploads. DEV-05 adds local JPG/PNG/WebP ↔ PDF conversion, shared Web/Desktop design and bounded adaptive processing. OCR, Office conversion
and advanced editing of original content remain future work. See [image conversion](docs/PDF_IMAGE_CONVERSION.md). See [Merge/Split](docs/PDF_MERGE_SPLIT.md) and [page geometry](docs/PDF_PAGE_GEOMETRY.md).

DEV-06 adds real PDF text selection/copy, local whole-document search, first/last-page navigation,
manual zoom and calibrated Actual Print Size in the shared Web/Desktop viewer. See the
[reading guide](docs/PDF_READING.md), [validation](docs/DEV_06_VALIDATION.md) and
[measured performance](docs/DEV_06_BENCHMARK.md). No OCR or physical-display accuracy guarantee.

DEV-07 adds new-text insertion and editing (content, style, move/resize, duplicate/delete), shared page
Undo/Redo, local licensed CJK/Latin subset fonts and actual vector PDF output. Search/copy works before
save and after reopening. See the [text editing guide](docs/PDF_TEXT_EDITING.md),
[architecture](docs/DEV_07_ARCHITECTURE.md) and [validation](docs/DEV_07_VALIDATION.md).
Final acceptance/CI/delivery is tracked in PROJECT_STATUS; this is not advanced editing of source text.

DEV-09 adds standard PDF markup, ink and notes to the shared editor. See the
[annotation workflow and support matrix](docs/PDF_ANNOTATIONS.md) and the
[DEV-09 verification record](docs/DEV_09_VALIDATION.md).

## Requirements

- Node **24.19.0** (`.node-version` / `.nvmrc`, supported range 24.19+ within major 24).
- pnpm **11.19.0** (`packageManager`); install with your Node package tooling, e.g.
  `npm install --global pnpm@11.19.0`.
- For native Desktop: Rust **1.94.0** via rustup (`rust-toolchain.toml` installs fmt/clippy).
- Linux: C/C++ toolchain, pkg-config, GTK 3, WebKitGTK 4.1 and related development libraries.
  Debian/Ubuntu: `sudo apt-get install build-essential pkg-config libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev patchelf`.
- Windows: MSVC C++ build tools and WebView2; macOS: Xcode command-line tools.
  See the [official Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).
- For E-drive development on Windows, see [the project environment and validation setup](docs/WINDOWS_DEVELOPMENT.md).

## Quick start

```sh
git clone https://github.com/Raccoon26/Project-PDF.git
cd Project-PDF
pnpm install --frozen-lockfile
pnpm dev
```

The Astro development server prints its local port (default 4321). `/` detects browser language;
`/ja/`, `/en/`, `/ko/` are explicit localized pages. Stop foreground development servers with Ctrl+C. If Astro starts in background mode
(noninteractive agent shells), use `pnpm --filter @pdf/web exec astro dev stop`.
No environment variables are needed for local work. Existing cloud checkout users should use
that checkout rather than create a worktree. Cloud tool activation is in `docs/CLOUD_ENVIRONMENT.md`.

```sh
pnpm dev:desktop       # Native Tauri window; requires OS build libraries/display
pnpm dev:desktop-ui    # Shared Desktop frontend only (Vite, port 1420)
```

Native Desktop uses a native picker/OS drop and scoped read-only range grants; renderer/font/Worker
assets are bundled. `dev:desktop-ui` previews the shared interface; native file commands require
`dev:desktop`. The Web app provides browser file input/drop. Language preferences use local storage;
documents and passwords are never persisted. A graphical session is needed for native interaction.

## Commands

| Command                             | Purpose                                                        |
| ----------------------------------- | -------------------------------------------------------------- |
| `pnpm dev` / `pnpm dev:web`         | Astro Web development                                          |
| `pnpm dev:desktop`                  | Tauri development (starts Vite itself)                         |
| `pnpm dev:desktop-ui`               | Desktop frontend development without native shell              |
| `pnpm build`                        | Static Web and Desktop frontend production builds              |
| `pnpm test` / `pnpm test:watch`     | Unit, integration, component, security regressions             |
| `pnpm lint`                         | ESLint + local core/network boundary checks                    |
| `pnpm typecheck`                    | Shared packages, Astro, Desktop and root test types            |
| `pnpm format` / `pnpm format:check` | Prettier write / check                                         |
| `pnpm check`                        | Format, lint, types, tests, both frontend builds               |
| `pnpm check:rust`                   | Rust fmt, clippy (warnings fail), tests and native check       |
| `pnpm test:e2e`                     | Built static Web CSP/SEO/locale + offline Desktop UI           |
| `pnpm bench:viewer`                 | Real PDF viewer performance and cleanup baseline (build first) |
| `pnpm fixtures:generate`            | Regenerate the synthetic fixture corpus locally                |
| `pnpm test:bench`                   | Foundation policy microbenchmark only                          |
| `pnpm check:all`                    | Full foundation gate (JS, Rust, browser)                       |
| `pnpm audit:deps`                   | JavaScript dependency advisory check                           |

Before browser tests, run `pnpm build` and `pnpm exec playwright install chromium`.
Tests also require Python 3, qpdf and Poppler (`poppler-utils`) for independent ZIP/PDF validation (Debian/Ubuntu:
`sudo apt-get install python3 qpdf`). Linux CI installs these and uses
`pnpm exec playwright install --with-deps chromium`.
For the Windows x64 setup package and its validation procedure, see
[Windows Desktop Beta](docs/WINDOWS_BETA.md). For a native executable without a release installer:

```sh
pnpm --filter @pdf/desktop tauri build --debug --no-bundle --ci
```

Cargo uses the root workspace/lockfile. Direct native checks are also available:

```sh
cargo fmt --all -- --check
cargo check --workspace --all-targets --locked
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
```

Cargo dependency advisories can be reviewed with `cargo install cargo-audit --locked` then
`cargo audit` (not required to install for every edit). Review findings and licenses before release;
never silence actionable vulnerabilities just to mark a DEV done.

## Workspace

```text
apps/web          Astro static multilingual pages + React shared UI
apps/desktop      Vite React UI + Tauri 2 Rust shell
packages/         core, pdf-core, ui, i18n, network, seo, config, testing
crates/pdf-domain dependency-free native domain contracts
tests/            integration, security, e2e, fixture policy, benchmarks
docs/             design, resume, testing, validation and release guidance
```

PDF.js viewing, Worker-based page composition and scoped native I/O are implemented. Native Rust PDF
engines, OCR, cache/service worker, real ads and updater execution remain future work.

## Static hosting and SEO

Set `SITE_URL` to your owned HTTPS origin when building production assets. Without it,
`CF_PAGES_URL` supplies Cloudflare preview origin; otherwise localhost is used. Copy
`apps/web/.env.example` only if needed; never put secrets in frontend variables.
Cloudflare Pages: repository root, install locked dependencies, build
`pnpm --filter @pdf/web build`, output `apps/web/dist`. Generated `_headers` contains strict
CSP hashes and other security headers. Other static hosts must serve equivalent headers.
There is no runtime server. DEV-00 pages/robots remain noindex until actual launch content exists.
Do not publish a skeleton as functioning PDF tools.

## Continue development

Start with [AGENTS.md](AGENTS.md), [master spec](PROJECT_MASTER_SPEC.md),
[architecture](ARCHITECTURE.md), [status](PROJECT_STATUS.md) and [DEV progress](DEV_PROGRESS.md).
If interrupted, follow [the resume protocol](docs/RESUME.md) before changing files.
See [testing](docs/TESTING.md), [requirements coverage](docs/REQUIREMENTS_COVERAGE.md),
[validation evidence](docs/VALIDATION.md) and [release checklist](RELEASE_CHECKLIST.md).

Use conventional commits and a DEV branch. Keep main stable; never force push main.
Before DONE: self-review, required builds/tests/regressions, status updates and final Git diff review.
The repository has no project-wide distribution license yet; choose one before public distribution.

### DEV-02 page management

Open a local PDF, select thumbnail pages (Shift range, Ctrl/Cmd toggle), organize pages and save a
new copy. Extra move controls provide a keyboard alternative to drag. Unsupported structures and
encryption remain view-only with an explanation; original files are never overwritten. See
[Page management](docs/PDF_PAGE_MANAGEMENT.md) and [mutation design](docs/PDF_MUTATION_ARCHITECTURE.md).

- `pnpm check:all`: current TS/Rust/browser correctness and build gates.
- `pnpm bench:pages`: real 100/500/1000-page operation/export/resource measurements.
- `pnpm bench:viewer`: preserved real viewer baseline; `pnpm bench:all` also includes composition.
- `python3 tests/native/viewer.py` and `python3 tests/native/page_management.py`: opt-in real Linux
  GUI suites, each with a fresh driver process. See [native validation setup](docs/NATIVE_TESTING.md)
  for Xvfb, offline isolation and the direct WebKit transport used on this runner. These do not
  establish Windows/macOS release readiness.

No new service, credential, account, processing API or production domain is required.

### DEV-03 Merge and Split

- Merge: open/drop files, review/reorder sources, optionally arrange individual pages, save.
- Split: choose ranges, every N, per-page or selected pages; review outputs, save one PDF or one ZIP.
- Desktop multi-output uses one native folder chooser and no-overwrite staging.
- `pnpm bench:composition`: 2/10/50 sources and 100/500/1000-page Split/stress.
- `python3 tests/native/composition.py`: actual Linux offline multi-picker/Save As/folder/collision checks.

See [composition architecture](docs/PDF_COMPOSITION_ARCHITECTURE.md),
[compatibility policy](docs/PDF_COMPATIBILITY.md) and [validation](docs/DEV_03_VALIDATION.md).

## Page geometry validation

`pnpm check:all` includes Crop/Resize/Blank output, history, browser and existing Merge/Split regressions.
For geometry throughput/cleanup, build first, generate fixtures and run
`pnpm exec playwright test --config playwright.benchmark.config.ts geometry.benchmark.ts`.
Actual offline Linux Save As tests and prerequisites are in [Native testing](docs/NATIVE_TESTING.md).
Windows/macOS GUI results are not implied by shared frontend or Linux tests.
See [PDF encryption](docs/PDF_ENCRYPTION.md), [permissions](docs/PDF_PERMISSIONS.md)
and [document metadata](docs/PDF_METADATA.md) for the PDF security workspace.
