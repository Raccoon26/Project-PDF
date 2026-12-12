# DEV-09 validation and completion record

Status **local acceptance passed**. Base `a2df0200071801a350490ecf2e2d57cee7148523`.
Development branch `dev/dev-09-annotations-ink`.

## Executed checks

- `pnpm check:all` passed formatting, lint, typecheck, Web and Desktop frontend builds,
  296 TypeScript checks, 17 Rust tests and 106 browser E2E tests. The BETA-02 native image,
  delayed JPEG placement and Worker cancellation regressions passed.

- TypeScript integration exercised five serialized subtypes, UTF-16 note contents, original
  content-stream bytes, foreign annotation edit/delete alongside an opaque subtype and an
  optional-content catalog entry, shared history, crop/resize, duplicate and rotated pages.
- Checked preservation of form widget values, internal destinations, tags and metadata.
  Local edits retain the creation timestamp and update the modification timestamp.
  Resize refuses a plan that would reveal a clipped live annotation.
- The initial browser acceptance saved and reopened five subtypes, changed imported note
  contents and removed imported Ink. A rotated page used different CropBox/MediaBox, nonzero
  origin and UserUnit. qpdf accepted the outputs. PDF.js returned all five subtypes and
  appearances, and Poppler rendered the mixed sample and extracted its original text.
- The production browser fixtures passed a mixed CJK run with 17-degree text on all
  four page rotations, a vertical CID font, an invisible OCR-style text layer, a rejected
  cross-page selection, canceled touch ink and narrow CJK composition input. The
  four-rotation test caught an ancestor transform error that was corrected and retested.
- Reviewed Poppler's raster for the mixed sample. The right-hand unselected column stayed clear.
- Windows Rust fmt/clippy/check and 17 tests passed. The bundled Tauri debug executable built
  with `--no-bundle`. On Windows 10 Pro x64 build 19045, WebView2 verified native PDF
  intake, the Beta 2 image picker, five subtypes, Unicode note, native Save As and reopen
  behind a blocked outbound proxy. The test recorded zero external requests and checked
  JA, EN and KO toolbar labels. The final source passed the test with the checked-in picker.
- Microsoft Edge 158.0.4370.61 opened and rendered the Windows native output in its
  independent built-in PDF viewer. Its editing tools were outside this check.
- The npm high-severity audit gate passed with six moderate and one low advisory reported.
  The findings cover the Astro build/server inputs, SVGO CSS parsing during the static build,
  and ESLint globbing. The annotation UI uses neither an Astro server adapter nor arbitrary
  selectors or SVG supplied by the document. RustSec returned no vulnerability errors and
  seven advisory warnings for unmaintained, unsound or yanked transitive dependencies.
  The implementation adds no dependency, license or permission change.

## Performance sample

Windows Ryzen 7 4800H with 39.9 GiB RAM, Chromium. The test uses synthetic text PDFs and
adds eight ink strokes per case, then uses Undo/Redo, zoom, Save As and reopen. The target
for this scenario is under 20 seconds for open/save and under one second from pointer-up
to the overlay commit. Values are single-run local measurements.

| Pages / existing notes   |  Ready |     Save |   Reopen | Longest ink commit |     Output bytes | Browser working set while open |
| ------------------------ | -----: | -------: | -------: | -----------------: | ---------------: | -----------------------------: |
| 1 / 0                    | 392 ms |   252 ms | 1,345 ms |              15 ms |   5,917 (+5,031) |                        511 MiB |
| 100 / 350 on one page    | 341 ms |   385 ms | 1,361 ms |              17 ms |  38,595 (+5,044) |                        589 MiB |
| 1,000 / 1,200 spread out | 882 ms | 1,260 ms |   879 ms |              11 ms | 289,981 (+5,064) |                        598 MiB |

The open-page JavaScript heaps were 9.0, 16.8 and 11.8 MiB. Reported browser CPU consumption
from pre-open to the active sample was 1.8, 1.7 and 1.9 seconds. Summed Windows working
sets can count shared memory more than once. Every close released the tracked Workers,
canvases and Blob URLs. This short test does not establish a process memory plateau.
The existing viewer benchmark also passed. The 1,000-page first paint was 255 ms, with
two peak Workers. Forced-GC heap growth across viewer close cycles was 0.38 MiB.
Raw data is in `.dev/test-output/dev09-benchmark-final`. Earlier results are preserved.

## How to repeat

```powershell
. ./scripts/windows-dev-env.ps1 -PdfToolsBin $existingPdfToolBinDirectories
pnpm check:all
pnpm exec playwright test --config playwright.benchmark.config.ts annotations.benchmark.ts
pnpm --filter @pdf/desktop tauri build --debug --no-bundle --ci
```

For native checks, set `PDFNEKO_NATIVE_EXE` to the built executable in the checkout, then run
`node tests/native/windows_annotations.mjs` from the scoped Windows development environment.
The test's file-dialog adapter targets the owned PDFNeko process.

## Remaining evidence

The delivery PR records exact-head GitHub workflows and the Main merge gate. Acrobat Reader
is absent from the local QA setup. Physical stylus pressure, independent viewer round-trip
editing and other Desktop operating systems have no executed acceptance record.
See [the supported paths](PDF_ANNOTATIONS.md).
