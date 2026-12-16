# PDFNeko development on Windows

## DEV-20 OCR verification

Use the scoped development environment before running the OCR engine
comparison, browser acceptance or Windows setup. The build verifies
the pinned English traineddata and copies only one scalar runtime into
the frontend. Keep candidate engine downloads under
`.dev/downloads/dev20-ocr` and synthetic OCR files under
`.dev/benchmarks/dev20-ocr`. The installed-app check uses
`tests/native/windows_ocr.mjs` with `PDFNEKO_NATIVE_EXE` pointing to the
isolated QA installation inside the checkout and the scoped
`WEBVIEW2_USER_DATA_FOLDER`. It blocks outbound network access during
the recognition flow and verifies profile processes exit. The
[DEV-20 validation record](DEV_20_VALIDATION.md) names the retained
package and evidence.

## DEV-19 installed verification

Scope the environment first and build with `scripts/build-windows-beta.ps1`
into a new `.dev/artifacts` directory. Keep Setup, SHA256SUMS, the manifest,
notices and SBOM together. Compare the manifest binary digest to the one
used by `tests/native/windows_beta_install.ps1`. The host check keeps an
existing installation intact and avoids installing a missing WebView2
runtime on the system drive. Set `PDFNEKO_NATIVE_EXE` to the actual test
installation before using the installed-app scenarios. The ordinary
package path uses the embedded offline runtime; `-Mode prerequisite` and
`-Mode online` produce separate experimental packages. See the
[acceptance record](DEV_19_VALIDATION.md), [measurements](DEV_19_BENCHMARK.md)
and [storage record](DEV_19_STORAGE.md).

## DEV-18 matched performance runs

Keep a single copy of each built baseline frontend with its source SHA
under `.dev/build`. Reuse the installed browser and the existing Cargo
and package caches. Use separate scoped PowerShell sessions for baseline
and optimized Playwright runs so one run's output setup cannot replace
the other run's evidence. Run browser benchmarks without a concurrent
build. See [measurement commands](DEV_18_BENCHMARK.md) and the
[cleanup and storage record](DEV_18_STORAGE.md).

## DEV-16 PDF security checks

Start from the scoped environment below and use
`tests/native/windows_security.mjs`. Keep the diagnostic profile, synthetic
PDFs and validator output under `.dev`. The test build embeds the production
WebView assets and exercises the native dialogs with a local-only proxy.
Keep representative evidence and review completed profiles for cleanup.

## DEV-15 compression checks

Use the same project-scoped environment and existing PDF validators for
compression. The native workflow and benchmark writes belong under
`.dev/test-output` and the logs under `.dev/logs`. Use the command and
evidence paths in [DEV-15 validation](DEV_15_VALIDATION.md). Keep only
the fixture and output needed to reproduce the measurements. Use the
session cleaner's preview before deleting inactive data.

Clone the repository to a local drive outside C: and D:. In PowerShell 7, start in the
checkout and use the Git root as `PROJECT_ROOT`. The setup script validates the root and all
writable paths before it creates directories. It rejects reparse points in those paths and
uses process-scoped settings.

Use the Node.js, pnpm and Rust versions pinned in the checkout. Reuse an existing MSVC
workload, Windows SDK, WebView2 Runtime, Git, Python, browser and validators where available.
Use `-RustBin` and `-PdfToolsBin` to select existing binaries. QPDF and the complete Poppler
distribution, including `pdftotext`, `pdffonts` and `pdftoppm`, must be on the test process's PATH.
Keep new tools and their writable data under `.dev`. If an installer requires a new component
on C: or D:, stop that step and use a compliant environment.

For form recovery evidence, keep native runs, PDF interchange samples and
benchmark reports under `.dev/test-output`. A comparison Web bundle can
be restored from the matching local Turbo build archive into a scoped
temporary directory. Check the historical build log and archive contents
and use the existing browser and toolchain for the comparison.

```powershell
$projectRoot = git rev-parse --show-toplevel
Set-Location -LiteralPath $projectRoot
. ./scripts/windows-dev-env.ps1
./scripts/windows-dev-storage.ps1
./scripts/windows-dev-storage.ps1 -InventoryPath .dev/logs/storage-before.json
node --version
pnpm --version
pnpm store path
cargo --version
rustc --version
qpdf --version
pdftotext -v
pnpm install --frozen-lockfile
pnpm check:all
./scripts/windows-dev-storage.ps1 -CompleteSession
```

If a verified Playwright Chromium is already installed elsewhere, set
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` in this shell to its existing executable. Download
Chromium through the pinned Playwright CLI only when needed, after applying the setup script.
Load verified portable QPDF and Poppler builds from their existing locations or unpack them
inside `.dev`. [QPDF releases](https://github.com/qpdf/qpdf/releases) ·
[Poppler Windows releases](https://github.com/oschwartz10612/poppler-windows/releases)

| Data                                          | Path relative to the Git root                                                               |
| --------------------------------------------- | ------------------------------------------------------------------------------------------- |
| pnpm content and metadata                     | `.dev/cache/pnpm-store`, `.dev/cache/pnpm`, `.dev/cache/state`, `.dev/cache/pnpm-home`      |
| npm and Node caches                           | `.dev/cache/npm`, `.dev/cache/node-compile-cache`                                           |
| Cargo registry, Rustup and native build       | `.dev/cache/cargo`, `.dev/cache/rustup`, `.dev/build/cargo`                                 |
| Playwright downloads and Turbo cache          | `.dev/cache/playwright`, `.dev/cache/turbo`                                                 |
| Tool temp and WebView2 profiles               | `.dev/temp/runs/<session>/temp`, `.dev/temp/runs/<session>/webview2`                        |
| Retained packages, evidence and test installs | `.dev/artifacts`, `.dev/logs`, `.dev/benchmarks`, `.dev/test-output`                        |
| VM disks and installer media                  | `.dev/vm`, with downloaded media kept once under `.dev/downloads`                           |
| Repository-managed build output               | Ignored `node_modules`, `dist`, `.astro`, generated fixtures and `test-results` in checkout |

`windows-dev-storage.ps1` reports logical file bytes and separates VM totals. Run it at the
start and end of a task and around large downloads or builds. Provide `-PlannedBytes` before
a large operation. With an existing Python installation, `-InventoryPath` records 50 top
files and folders, per-category totals, NTFS file ID deduplication, filesystem-reported
storage excluding cluster slack, and SHA-256 duplicate groups for generated files of at
least 16 MiB. Duplicate groups are review candidates. Compare free bytes on the same volume
to measure reclaimed capacity.

Aim for 10–15 GB of ordinary development data. Investigate above 20 GB, make a detailed
inventory above 25 GB, and prioritize safe cleanup above 30 GB. Review disposable data and
obsolete VM copies above 50 GB. An operation expected to exceed 100 GB needs a size review
and explicit user approval.

Archive useful logs and results before marking a session complete. Close the apps, Workers and
builds that used it. Preview cleanup with `./scripts/windows-dev-storage.ps1 -Prune -WhatIf`.
The explicit `-Prune` command removes only completed sessions older than the retention period
with no active owner or process referencing the session path. Incomplete sessions, directories
with reparse points, release artifacts and unique evidence stay in place. Review large VM images
separately and preserve backing files and checkpoints needed for recovery.

At each DEV close, inventory and preview cleanup, record each retained or deleted candidate,
measure the checkout again, and verify the relevant builds and checks. A project-specific
obsolete Cargo profile can be reviewed with `cargo clean --release --dry-run -v --target-dir
$env:CARGO_TARGET_DIR --locked --offline`. Verify the printed directory and active processes
before using an otherwise identical command for actual cleanup. Preserve separately stored
verified installers, and check current permissions when a prior session cleanup was blocked.

Use [Windows Beta packaging](WINDOWS_BETA.md) for Release builds and installer tests. Supply a
package and scratch directory inside the checkout. On the local host the installer test checks
for an existing compatible WebView2 Runtime before launching Setup. A clean-runtime acceptance
test needs an approved guest or device where the complete installation respects the storage
policy. Normal Windows events and installer registry records are OS-managed.
[Microsoft WebView2 deployment guidance](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution)

For the limited Beta 2 release, reuse the verified Setup.exe and its manifest under
`.dev/artifacts/beta02/offline` when the packaged inputs are unchanged. Compare source,
size and SHA-256 before publishing. Retain one verified setup per variant and the acceptance
evidence. Clean-runtime and additional Windows environments remain compatibility follow-up.

On a new computer, clone the checked-in sources, inspect the required tools, apply the setup
script and use the lockfiles. Move a known project cache on the same volume only after the old
tools stop using it and the destination is checked. Carry a verified release candidate by
its checksum. Resume from [the project handoff](RESUME.md).

## DEV-17 verification

Run the packaged-assets workflow with
`node tests/native/windows_redaction.mjs` using the process-scoped E-drive
environment and the existing QPDF and Poppler installations. The renderer's
WebView2 profile, logs, samples, native target and test results stay in the
checkout's `.dev` tree. See the [storage review](DEV_17_BENCHMARK.md) for the
safe cleanup inventory and retained artifacts.

On an I/O-constrained E drive, set process-scoped `VITEST_MAX_WORKERS=1`
and `TURBO_CONCURRENCY=1` for the validation gate. If Vitest times out
starting a fork, set `PDFNEKO_VITEST_POOL=threads` for the current
PowerShell session. This selects Vitest's thread pool for the same
isolated tests. The project's default pool remains forks.
[Vitest worker configuration](https://vitest.dev/config/maxworkers) ·
[Turborepo environment settings](https://turborepo.dev/docs/reference/system-environment-variables)
