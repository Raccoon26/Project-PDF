# PDFNeko development on Windows

Place or clone the repository on the external E drive. The Windows setup script configures the
current PowerShell process and its children. It checks the repository and storage drive before
creating directories. An existing directory or tool installation can be reused.

Use Node.js 24.19.0, pnpm 11.19.0, Rust 1.94.0 with rustfmt and Clippy, the MSVC C++ workload and
Windows SDK, WebView2 Runtime, Git, and Python 3 for independent ZIP validation. Install any missing
toolchain or validator needed for this project under E. Existing installed programs can be invoked
from their installed drive. QPDF and the complete Poppler command-line distribution must be on
the test process's PATH, including `pdftotext`, `pdffonts` and `pdftoppm`.

On the validated host the two checksum-verified Windows distributions were unpacked under
`E:\PDFNeko-Dev\artifacts`. [QPDF 12.4.2](https://github.com/qpdf/qpdf/releases/tag/v12.4.2)
and [Poppler 26.09.0 for Windows](https://github.com/oschwartz10612/poppler-windows/releases/tag/v26.09.0-0)
are development validators. Use the release asset SHA-256 digests to verify downloads before
extracting them.

```powershell
Set-Location E:\Project-PDF
$validationBins = @(
  'E:\PDFNeko-Dev\artifacts\qpdf\qpdf-12.4.2-msvc64\bin',
  'E:\PDFNeko-Dev\artifacts\poppler\poppler-26.09.0\Library\bin'
)
. ./scripts/windows-dev-env.ps1 -PdfToolsBin $validationBins
node --version
pnpm --version
pnpm store path
cargo --version
rustc --version
rustfmt --version
cargo clippy --version
qpdf --version
pdftotext -v
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm check:all
pnpm audit:deps
pnpm --filter @pdf/desktop tauri build --debug --no-bundle --ci
& "$env:CARGO_TARGET_DIR\debug\pdf-desktop.exe"
```

If Rust 1.94.0 is missing, use the installed `rustup` executable from the configured shell to
install it under `RUSTUP_HOME`. Dot-source the script again after installation to select the
compiler binaries. The validated host ran the existing pinned compiler directly and used the
project-specific Cargo registry and target directories. The script accepts `-RustBin` for an
existing custom compiler path and `-DevRoot` and `-PnpmStore` for alternate E-drive directories.

| Project data                      | Location on the validated host                                                |
| --------------------------------- | ----------------------------------------------------------------------------- |
| Source, modules and virtual store | `E:\Project-PDF`, `node_modules` and `node_modules\.pnpm`                     |
| pnpm content store                | `E:\.pnpm-store\v11`                                                          |
| pnpm metadata, state and home     | `E:\PDFNeko-Dev\cache\pnpm`, `cache\state\pnpm` and `cache\pnpm-home`         |
| npm and process temporary files   | `E:\PDFNeko-Dev\npm-cache` and `temp`                                         |
| Node compile and Turbo caches     | `E:\PDFNeko-Dev\cache\node-compile-cache` and `cache\turbo`                   |
| Cargo registry and toolchain home | `E:\PDFNeko-Dev\cargo-home` and `rustup-home`                                 |
| Cargo and native executable       | `E:\PDFNeko-Dev\cargo-target`, including `debug\pdf-desktop.exe`              |
| Browser executables and profiles  | `E:\PDFNeko-Dev\playwright`, process `TEMP` and `browser-profiles\webview2`   |
| Astro, Vite and PDF.js assets     | Application `.astro`, `dist`, generated `public/pdf-assets` and module caches |
| Synthetic fixtures and test files | Repository `tests\fixtures\generated`, `test-results` and E-drive `temp`      |
| Archived validation output        | `E:\PDFNeko-Dev\{logs,benchmarks,test-output,artifacts,downloads}`            |

Keep the drive connected while a build or app owns files on it. If the drive disconnects, stop
the affected commands and close the test app before reconnecting. Check free space, running
processes, `git status` and the last logs before retrying. Store logs and only retained validation
artifacts under the described directories. The script makes no permanent Windows PATH, profile
or registry changes. OS-managed events, native dialog history and Windows internals remain
under OS control. Running the debug build outside the configured shell may use the default
WebView2 profile location.
