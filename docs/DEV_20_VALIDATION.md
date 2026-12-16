# DEV-20 OCR validation

The development branch is `dev/dev-20-local-ocr` from Main `a9fb32c`.
The approved Beta 3 remains available at the existing prerelease and is
the package size reference. The OCR installer is for local QA.

## Focused browser and PDF verification

- Real production Chromium runs the bundled OCR Worker and checks the
  application CSP with all out-of-origin requests rejected. The suite
  verifies a two-page rotated scan, bounded range selection, word
  recognition, result navigation, line overlays, zoom, clipboard copy,
  cancel during model loading, Worker teardown, retry, replacement,
  image decode failure, JPEG and WebP, and JA/KO labels.
- Coordinate tests cover four rotations, nonzero boxes and UserUnit 2
  using the PDF transform. The rotated fixture has MediaBox
  `[-9,12,481,992]`, CropBox `[11,32,461,972]` and 90° rotation.
  QPDF passed the fixture structure check. Poppler verified the boxes
  and rendered the crop. The Chromium result checks the relative bounds
  of the first line against the known image layout.
- The control inventory tracks actual tested behavior in the shared
  [control matrix](design/DEV_12B_CONTROL_COVERAGE.md).
- The full foundation gate passed 552 tests, including 363 TypeScript,
  19 Rust and 170 Browser E2E. The OCR result test covers a wrapped
  sentence with separate line fragments. The browser tests also cover
  fullwidth page numbers, touch emulation, composition Escape and
  release of the ordinary image preview URL.
- The final scan notice in JA/EN/KO identifies the absence of a
  selectable text layer. After this wording correction, 17 focused
  unit tests and 20 OCR and reading E2E tests passed on the rebuilt Web
  output. The Windows rerun verifies the notice alongside the displayed
  OCR result.

The initial GitHub Push and PR Foundation runs measured a 347 px document
viewport at 1280×720, below the existing 360 px workspace gate. The OCR
button used a full text label in the open-document toolbar and forced a
wrap. The recovery preserves the labeled opening action in the empty
workspace and uses an icon, accessible name and tooltip after a PDF opens.
OCR activation follows the existing hydration guard. The workspace
height assertion is unchanged. All 35 focused workspace, OCR, reading
and viewer scenarios passed locally after this adjustment.
[Initial Push CI](https://github.com/Raccoon26/Project-PDF/actions/runs/49835011015) ·
[Initial PR CI](https://github.com/Raccoon26/Project-PDF/actions/runs/49835091775)

## Native installed workflow

Windows 10 Pro 22H2 x64 (build 19045) ran the offline NSIS setup with
WebView2 Evergreen 159.0.4402.55 already installed. The actual installed
app opened the native PDF and image pickers, processed a rotated
two-page scan, copied the recognized text to the Windows clipboard,
cancelled OCR, retried 10 pages, and cleared results on replacement.
It preserved the source PDF bytes. The isolated WebView2 session used a
blocking proxy for external destinations. The log shows zero external
requests, zero page errors and zero processes associated with the test
profile after application exit. Uninstall and reinstall preserved the
test PDF and existing startup and file association settings.

The local QA installer is
`.dev/artifacts/dev20-ocr/offline-delivery/PDFNeko_0.1.0-beta.3_x64-setup.exe`.
Its SHA-256 is
`5c7b2d590a80dde58fc99c27a47c4604424328c0fb77917ea7990f35910030f7`.
It is 333,372,447 bytes, an increase of 2,871,906 bytes over the
published Beta 3 offline setup. The bundled OCR assets total 7,246,267
bytes before installer compression. The four OCR runtime entries in
the package SBOM and the installer, notices, manifest and SBOM
checksums were verified. Windows verifies the signature of the
bundled Microsoft runtime. The PDFNeko QA installer is unsigned.

The evidence logs for the final package are
`.dev/logs/dev20-toolbar-windows-build.log`,
`.dev/logs/dev20-toolbar-windows-installed.log` and
`.dev/logs/dev20-toolbar-package-integrity.json`. The build records
the base commit and the dirty-tree flag. The separate product-input
hash list ties the tested binary to the final source files.
The installed screen images and report are stored under
`.dev/test-output/windows-ocr/1797436221853`. Validation of the
previously reported PDF-opening issue requires the original document.

## Local workspace and evidence

Use `scripts/windows-dev-env.ps1` before any check, packaging or install
run. All controlled outputs, models, caches, browser profiles and
synthetic fixtures live inside `E:\Project-PDF` under the existing
`.dev` layout. Existing installed tools and Windows-managed records
are accounted for separately. The prior quarantine is retained.

| Checkout inventory                 |  Logical bytes | Hardlink-adjusted bytes |
| ---------------------------------- | -------------: | ----------------------: |
| Initial checkpoint                 | 24,183,970,460 |          22,478,912,700 |
| Highest observed checkpoint        | 25,664,069,649 |          23,945,795,021 |
| After local cleanup, before commit | 25,008,989,809 |          23,290,715,181 |

Cleanup removed four superseded QA installers and two checksum-verified
copies of the English model, for 1,341,666,911 logical bytes. The final
QA installer, prior public releases, caches used by the checks, and
synthetic evidence were preserved. Automatic command review blocked
recursive cleanup of three completed DEV-20 WebView2 profile directories
under `.dev/temp/runs`, totaling 25,996,398 bytes. Their exact names are
`1976-caab5f41a32641cf80b137ec9fd70c69/webview2`,
`21192-82306ffa7f0146ec959a54f5a14e9942/webview2` and
`28424-061dbe22c87c482d8e5a38731056979a/webview2`.
The Windows test verified that processes for those profiles exited.

The storage inventories separately count project sources, Rust build
output, pnpm and browser caches, OCR evaluation assets and QA evidence.
The runtime model lives in `assets/ocr`, while comparison inputs live in
`.dev/downloads/dev20-ocr`. No VM was used. The local work reused
existing tools without adding installations to C: or D:. Windows manages
its own installer registration and event records.

See [OCR architecture](DEV_20_OCR.md) and [benchmark](DEV_20_BENCHMARK.md)
for the resource envelope, installed model and remaining recognition
scope.
