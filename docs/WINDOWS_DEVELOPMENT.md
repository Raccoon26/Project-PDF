# PDFNeko development on Windows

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

```powershell
$projectRoot = git rev-parse --show-toplevel
Set-Location -LiteralPath $projectRoot
. ./scripts/windows-dev-env.ps1
./scripts/windows-dev-storage.ps1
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

`windows-dev-storage.ps1` reports logical file bytes and separates VM totals. Hardlinks can
count more than once. Run it at the start and end of a task and around large downloads or
builds. Provide `-PlannedBytes` before a large operation. The ordinary data target is 30 GB.
Review temporary files, duplicates and obsolete VM copies above 50 GB. An operation expected
to exceed 100 GB needs a size review and explicit user approval.

Archive useful logs and results before marking a session complete. Close the apps, Workers and
builds that used it. Preview cleanup with `./scripts/windows-dev-storage.ps1 -Prune -WhatIf`.
The explicit `-Prune` command removes only completed sessions older than the retention period
with no active owner or process referencing the session path. Incomplete sessions, directories
with reparse points, release artifacts and unique evidence stay in place. Review large VM images
separately and preserve backing files and checkpoints needed for recovery.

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
