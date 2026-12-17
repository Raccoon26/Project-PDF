# DEV-21 multilingual OCR

Open **Recognize text (OCR)** from the viewer. Choose a recognition
language, then recognize the current page, a range of up to 100 pages,
or a local image. For upright Japanese columns, select **Vertical
Japanese** under **Writing direction**. The result view shows confidence
and the detected regions. **Copy text** keeps the preview's line order.

The horizontal choices are English, Japanese, Korean, Japanese +
English, Korean + English and Japanese + Korean + English. Vertical
Japanese uses its own model and Tesseract's vertical segmentation mode.
Each new job uses one Worker and one ordered model combination. The
Worker is reused for the pages in that job and terminated at completion,
failure, cancellation, panel close or document replacement. Changing
language or direction clears earlier results. Affected page results are
invalidated on content or geometry edits and do not reappear on Undo.
Reordering can retain results for unchanged logical pages. The OCR
result preserves the engine string verbatim separately from the preview.
OCR changes no source bytes or history entries.

The Web build requests the configured model files and existing scalar
WASM from its versioned application asset directory. The Desktop build
ships the same static assets for offline use. There are no OCR services,
new permissions, language downloads at runtime on Desktop or new package
dependencies. Security and signature protections remain on the existing
document paths. Searchable PDF output belongs to a later milestone.

## Accuracy and segmenter selection

The synthetic corpus contains 18 images with predetermined text from
office, contract, address, invoice, book and mixed-language layouts.
Different font weights and sizes, deterministic noise, low resolution,
skew, uprights and a small ruby sample are included. The distinct
selection and holdout samples are labeled in the fixture. PSM 6 and
11 were investigated after the first comparison exposed missing Korean
lines. Their corpus overlaps the first run, so that follow-up is tuning
evidence. It is not an independent post-tuning benchmark.

CER is computed on NFKC-folded Unicode scalar values with whitespace
collapsed and intertoken spacing ignored only within Japanese text.
Token error rate uses `Intl.Segmenter` with JA, KO or EN as appropriate.
The separate digit/punctuation/currency score uses the same edit-distance
calculation on those symbols only. The tables pool edits and reference
counts over the listed images. The evaluation keeps insertion, deletion
and substitution counts and the unmodified result text in the raw JSON.
Evaluation normalization does not alter the copied or previewed text.

| Configuration                  | PSM | Images | Fast CER / token error | Best CER / token error |
| ------------------------------ | --: | -----: | ---------------------: | ---------------------: |
| English                        |   3 |      2 |          0.00% / 0.00% |          0.00% / 0.00% |
| Japanese                       |   3 |      3 |         9.21% / 10.29% |         15.79% / 7.35% |
| Korean                         |   6 |      3 |          1.07% / 2.04% |          1.07% / 2.04% |
| Japanese + English             |   6 |      2 |          0.00% / 0.00% |         4.38% / 11.43% |
| Korean + English               |   6 |      2 |          1.52% / 3.85% |         7.58% / 11.54% |
| Japanese + Korean + English    |   3 |      2 |          5.78% / 9.76% |        19.08% / 58.54% |
| Vertical Japanese, all layouts |   5 |      4 |        16.67% / 15.19% |        14.74% / 16.46% |

The first Korean comparison with automatic PSM 3 omitted entire lines
with both models (81.28% CER). PSM 6 produced exact results on the two
clear Korean pages. The skewed Hanja example still replaces both Han
characters. Both bilingual configurations improved with PSM 6. In the
initial PSM 3 trial, putting English first increased Fast Japanese +
English CER from 1.46% to 4.38%. For three languages it increased CER
from 5.78% to 18.50%. The Japanese-first and Korean-first Fast triple
results tied, and Japanese-first had lower observed wall and CPU time.
For Japanese by itself, PSM 6 improved the measured corpus from 9.21%
to 7.89%. The automatic layout mode was retained for Japanese because
the improvement was small and PSM 6 assumes a single block.

The clean Japanese contract measured 2.08% CER (extra spacing in the
amount). The older Kanji and the low-resolution invoice produced larger
errors, including confusion between the yen symbol and a backslash.
The clean triple-language page was 2.44% CER. Noise raised that to 8.79%
and caused several Korean letters to be read as Latin characters.
Low-confidence results should be compared against the source.

The vertical model processes upright glyphs top to bottom, then columns
right to left. Fast PSM 5 made zero edits on the clean story. Across
the story, independent book sample and ruby sample it made 3 edits in
109 characters (2.75% CER), compared with Best's 5 edits (4.59%). The
book had a substituted weather character and an extra space. Ruby is
not reliably separated or transcribed. The mixed-direction layout
recognized the main vertical columns with their embedded letters and
digits, but garbled the independent horizontal English footer. That
case was 23/47 edits with Fast and 18/47 with Best. Direction is manual
and applies per pass. Complex mixed directions, ruby, rare old forms
and degraded scans remain accuracy limitations. An automatic setting
or second bundled model was not justified by these measurements.

The eight detected columns on the two clear upright PNGs were ordered
right to left. Their boxes had 0.938–1.000 intersection over union with
the thresholded ink extents within the known fixture columns. QPDF
validated the independent two-page PDF fixture. Poppler reported its
nonzero MediaBox and CropBox and rendered upright columns after the
90° PDF rotation. The ink comparison measures raster localization.
The Browser E2E separately checks the rendered PDF overlay and zoom.

## Engine timing, size and reproduction

The table records Windows Chromium scalar-WASM observations. Wall and
CPU are per-image arithmetic means. Peak is the highest sampled
Chromium process-group working set in those cases, including the
browser. Init combines core, model and setup. The first English run
included a cold browser/asset warm-up, and the segmentation follow-up
used a separate browser. These measurements do not establish an upper
bound or isolate the model's memory from Chromium.

| Mode                        | Fast wall / CPU / init ms / MiB | Best wall / CPU / init ms / MiB |
| --------------------------- | ------------------------------: | ------------------------------: |
| English                     |          482 / 433 / 2734 / 343 |          671 / 768 / 1392 / 397 |
| Japanese                    |           456 / 540 / 179 / 343 |           866 / 998 / 395 / 414 |
| Korean                      |           453 / 573 / 162 / 446 |           704 / 814 / 345 / 515 |
| Japanese + English          |           491 / 654 / 235 / 474 |         1132 / 1306 / 629 / 567 |
| Korean + English            |           622 / 818 / 217 / 471 |         1020 / 1196 / 562 / 560 |
| Japanese + Korean + English |         1276 / 1477 / 281 / 369 |         2981 / 3196 / 804 / 488 |
| Vertical Japanese           |           633 / 613 / 199 / 346 |           714 / 766 / 401 / 409 |

Fast requires 11,299,243 model bytes combined, of which 7,186,155
are new. The four Best candidates total 56,589,647 bytes. English
remains byte-identical to DEV-20. The provenance and licenses for the
shipped models are recorded in [dependency decisions](DEPENDENCIES.md).

| Best candidate, evaluation only |      Bytes | SHA-256                                                            |
| ------------------------------- | ---------: | ------------------------------------------------------------------ |
| `eng`                           | 15,400,601 | `8280aed0782fe27257a68ea10fe7ef324ca0f8d85bd2fd145d1c2b560bcb66ba` |
| `jpn`                           | 14,330,109 | `36bdf9ac823f5911e624c30d0553e890b8abc7c31a65b3ef14da943658c40b79` |
| `kor`                           | 12,528,128 | `f888d4038348a0c3d25151e7f452bda0d74ca275b18cab146798bcbb94084fff` |
| `jpn_vert`                      | 14,330,809 | `1258be6eb2a9851f18043234ad18cca13ed32690bfff62b335c898bbea371548` |

Use the scoped Windows environment and serve the production Web build
with `node scripts/serve-static.mjs apps/web/dist 4430`. The comparison
reuses the Fast models in `assets/ocr`.
Obtain the evaluation-only files from the pinned upstream model revision
and verify their checksums. Store the Japanese and Korean candidates under
`.dev/downloads/dev21-ocr/best` as `jpn.traineddata`, `kor.traineddata`
and `jpn_vert.traineddata`. The comparison reuses the verified English
Best file in `.dev/downloads/dev20-ocr/tessdata_best.eng.traineddata`.
Use `node tests/performance/dev21-ocr-engines.mjs` followed by the same
command with `--segmentation` to rerun the two passes.
The reports and synthetic inputs are under `.dev/benchmarks/dev21-ocr`.
[Pinned Best models and license](https://github.com/tesseract-ocr/tessdata_best/tree/e2aad9b983032bb1beff9133104a67cdbb87ca4d)

## Installed Windows package

The internal NSIS x64 package was installed, removed and reinstalled
on Windows 10 Pro 22H2 (build 19045) with existing WebView2 Evergreen
159.0.4402.55. With external destinations blocked by the QA WebView2
proxy, the native pickers opened images in all six horizontal presets
and a rotated two-page Japanese vertical PDF. The installed scenario
checked reading order and copied exact text after Windows newline
conversion. It cancelled and retried ten Korean pages, checked every
page completed, and cleared results when opening another document.
The original PDF digest stayed the same. The report recorded zero
external requests, zero page errors, and zero OCR Workers and scoped
WebView2 processes after close. The test uninstalled its isolated app.

The package is at `.dev/artifacts/dev21-ocr/offline-qa/`. Its setup is
337,995,109 bytes (322.34 MiB), up 4,622,662 bytes from the DEV-20
QA installer and 7,494,568 bytes from the public Beta 3 installer.
Its SHA-256 is
`456144a2bc99f6f78a18e0b791b528d9f3bca1f93fd4ae74fbe2eddf3f9754c1`.
Checksums match the installer, manifest, license notices and SBOM.
The SBOM contains each of the four OCR models exactly once and their
hashes match the product inputs. The PDFNeko installer is unsigned.
Windows verified the signature on the bundled Microsoft installer.
The QA build used the DEV-20 base commit and the DEV-21 changes in the
working tree. `.dev/logs/dev21-product-inputs.json` fingerprints those
product and build inputs for final diff verification.

The installed report and screenshots are under
`.dev/test-output/windows-ocr-multilingual/1797519169347`.
The Japanese Web screenshot is under `.dev/test-output/dev21-web-ocr`.
Windows install, package and checksum logs are under `.dev/logs/dev21-*`.
The public Beta 3 release remains the existing limited prerelease.
[Public Beta 3](https://github.com/Raccoon26/Project-PDF/releases/tag/v0.1.0-beta.3)

GitHub Actions builds, installs and verifies the package on branch and
pull request runs. It uploads the checksum, manifest, notices and SBOM
as evidence. Complete package uploads are reserved for tagged runs
because public-repository artifacts are downloadable by signed-in
readers. DEV-21 uses the local QA setup.
[GitHub Actions artifact access](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts)

## Regression checks

The frozen pnpm install, production Web and Desktop builds, format,
lint, types and full `pnpm check:all` passed on Windows. The suite ran
364 TypeScript tests, 19 Rust tests and 176 Browser E2E tests, for 559
total. The six new browser scenarios verify actual recognition for five
horizontal JA/KO and mixed presets plus vertical Japanese on a rotated
CropBox. The vertical browser scenario also exercises zoom, keyboard
selection, copy, rotation and Undo. Its clipboard assertion compares
all characters and line order with platform newlines normalized. The
existing English, offline-CSP, resource, compact toolbar and narrow
viewport checks passed. The RustSec scan returned the seven previously
tracked warnings, and the npm high-severity gate passed after updating
Vite. Physical touch and manual screen-reader testing were outside this
run. Browser checks used keyboard, touch emulation and HiDPI.

## Production batch performance

The matched Web protocol uses Chromium 153.0.8010.12 at 1366×768 on
Windows 10 Pro (Ryzen 7 4800H, 8 cores and 16 logical processors,
39.87 GiB visible RAM). Each entry opens a fresh browser. The English
cases reuse the DEV-20 1, 10 and 100-page PDF files. The other cases
use the numbered synthetic scans generated by the model comparison.
PDFs are opened before timing batch recognition. CPU and sampled
working set include the Chromium process group. Approximate one-second
sampling plus PowerShell collection time applies to the reported peaks.

| Mode                        | Normal 1 / 10 / 100-page wall time (s) | 100-page CPU (s) | Peak sampled / after close (MiB) |
| --------------------------- | -------------------------------------: | ---------------: | -------------------------------: |
| English                     |                    0.90 / 6.09 / 56.52 |             63.8 |                    552.4 / 400.7 |
| Japanese                    |                    1.44 / 7.64 / 68.38 |             75.6 |                    558.2 / 403.8 |
| Korean                      |                    1.45 / 7.17 / 66.83 |             74.1 |                    507.9 / 350.3 |
| Japanese + English          |                    1.42 / 7.16 / 65.41 |             72.7 |                    548.3 / 344.8 |
| Korean + English            |                    1.42 / 8.71 / 82.33 |             89.5 |                    526.3 / 337.2 |
| Japanese + Korean + English |                  1.94 / 15.39 / 149.96 |            158.3 |                    751.4 / 575.7 |
| Vertical Japanese           |                    1.41 / 8.21 / 73.93 |             81.3 |                    553.9 / 398.9 |

Under normal CPU, Thumbnails selection feedback measured 12.3 ms p95
at idle and 12.5 ms during OCR (98 samples each). Starting OCR showed
a cancellable state in 15.6 ms p95 (21 samples), meeting the 50 ms
normal UI gate. Ten-page cancellation completed in 37.6–55.2 ms across
the seven modes. The matched DEV-20 English batch used 57.63 seconds
and a sampled peak of 507.6 MiB. DEV-21 took 56.52 seconds and peaked
44.8 MiB higher. After close, the Chromium working set was 400.7 MiB
against 340.8 MiB previously. Process-group working set includes retained
browser allocations. The learning model and WASM bytes in the English
path are unchanged, and only the English model is requested for that
selection.

The second series used Chrome DevTools Protocol page-target CPU
throttling at rate 4. These are measurements for that browser target.
They do not represent an operating-system-wide CPU limit.

| Mode                        | Rate 4 1 / 10 / 100-page wall time (s) | 100-page CPU (s) | Peak sampled (MiB) |
| --------------------------- | -------------------------------------: | ---------------: | -----------------: |
| English                     |                    1.24 / 8.20 / 75.27 |            140.8 |              551.2 |
| Japanese                    |                   1.91 / 10.07 / 89.22 |            168.3 |              579.9 |
| Korean                      |                    1.89 / 9.36 / 89.38 |            168.0 |              553.9 |
| Japanese + English          |                    1.92 / 9.64 / 89.12 |            166.7 |              578.6 |
| Korean + English            |                  1.86 / 10.96 / 103.83 |            197.3 |              714.2 |
| Japanese + Korean + English |                  2.46 / 17.09 / 176.28 |            339.0 |              596.8 |
| Vertical Japanese           |                  1.86 / 11.13 / 106.41 |            196.9 |              518.8 |

At rate 4, Thumbnails selection reached p95 8.8 ms at idle and 10.9 ms
during recognition, with the two-frame measurements at 32.5 and 43.0 ms
respectively (98 samples each). OCR start feedback took 66.5 ms p95
(21 samples) and 10-page cancellation took 134–173 ms. The first-frame
measurement depends on the click position within the frame cycle. Batch
processing and OCR start were slower with throttling. All 42 batches
cleared their Workers and canvases on document close and made zero
external requests.

Run `node tests/performance/dev20-ocr-app.mjs --multilingual` against
the same local production build, keeping the DEV-20 `pages-1.pdf`,
`pages-10.pdf` and `pages-100.pdf` for the English reference. Raw timings,
progress transitions and working-set observations are in
`.dev/benchmarks/dev21-ocr/app-performance.json` and the sibling summary.

A separate resource diagnostic opened and closed five ten-page jobs
in the same tab, with EN, JA, KO, vertical JA and EN again. Each close
left zero Workers, canvases and live Blob URLs. The subsequent vertical
image preview released its one Blob URL on panel close. After a forced
garbage collection in this diagnostic, the renderer's live JavaScript
heap measured 6.75 MB after the first English close, 7.58 MB after the
last English close and 7.58 MB after the image preview. The rate-1 and
rate-4 batch tables retain the independent browser working-set results,
which also include native memory and cached allocations. See
`.dev/benchmarks/dev21-ocr/resource-soak.json`.

## Development storage

The project inventory measured 25.09 GB logical and 23.38 GB after
internal hardlink deduplication at the initial audit. After local
validation it measured 25.75 GB logical and 24.00 GB deduplicated.
The same E: volume reported 746,188,800 fewer free bytes between
these snapshots. Free space also reflects other activity on the volume.
The new verified QA package, benchmark evidence and build outputs are
retained. Three byte-identical downloaded Fast candidates were removed
after checking their hashes against the retained model files. This
reclaimed 7,186,155 logical bytes. The standard cleanup preview found
no additional completed sessions eligible for removal.

The largest retained categories include 7.20 GB of Rust and Tauri build
data, 3.14 GB of Turbo cache, 2.29 GB for the pnpm store and 5.06 GB in
the existing quarantine. There are no project VM images. The retained
caches and evidence keep the workspace above the 10–15 GB goal.
Controlled outputs, models, package downloads and test
profiles use the project-scoped E: environment. Windows installer
registration is managed by the OS and was checked after QA cleanup.
Detailed inventory and cleanup logs are in `.dev/logs/dev21-storage-*`
and `.dev/logs/dev21-duplicate-model-cleanup.json`.
