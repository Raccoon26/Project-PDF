# DEV-22 OCR preprocessing and region recognition

Open **Recognize text (OCR)**. Automatic preparation is the default.
Under **Scan preparation**, choose **Original** to recognize the unadjusted
image or **Custom** to configure grayscale, brightness, contrast, threshold,
noise reduction, sharpening, deskew, rotation, inversion or margin trimming.
Preview a page or the last selected local image. **Before** and **After**
switch between the original and prepared rasters. To change settings in an
open preview, choose **Update preview**. Drag over the original or use the
four numeric edges, choose the language and writing direction for that area,
and select **Recognize selection**. The preview keeps its page identity when
the user navigates elsewhere. Preview preparation and OCR can be canceled.

For a horizontal footer on a vertically printed page, use Vertical Japanese
for the body and the appropriate horizontal language for a separate selection.
The preview lists OCR text as returned by the engine. Low-confidence numeric
and currency regions are marked for review. Verify amounts and identifiers
against the scan before using them. OCR changes neither the source files nor
the undo history. The full-page and region results can be copied; searchable
PDF output and automatic layout analysis belong to later milestones.

## Pipeline and local safeguards

The browser adapter prepares one raster at a time in an `OffscreenCanvas`
module Worker. Automatic PDF jobs collect a sample of at most 336 pixels per
side from the render canvas. The Worker analyzes the sample and returns a
no-change signal when the page can go straight to Tesseract. It decodes the
full raster when preparation is required or no sample is available. The
existing recognition Worker receives the chosen encoded raster.
The 4,096-pixel dimension and 5-megapixel limits apply before recognition.
Detailed PDF preparation can use the PDF.js page raster at up to 300 DPI
within those limits. Image and PDF inputs stay on the device. The installed
app uses the same models, Worker, permissions and CSP as DEV-21. Cancellation
terminates Workers; closing or replacing a document clears previews and revokes
their URLs. The source page and PDF viewport snapshot provide the final mapping.

Automatic preparation uses bounded luminance and projection samples to detect
clear negatives, skew and uneven paper illumination. The first candidate
treated sparse multilingual print as faint and lost lines. The revised
detector uses more robust luminance tails and higher thresholds for automatic
enlargement and fine deskew. Explicit quarter turns remain available in Custom.
Different scans can respond differently to adjustments. Original provides a
direct comparison with the previous recognition path.

The geometry chain maps preprocessing pixels through the inverse scale,
translation and rotation to the source raster and then through the inverse
PDF.js viewport transform. A tilted text region keeps its four corners.
Regions outside the source are discarded. Selection uses normalized edges
relative to the original raster, so preview zoom and output padding do not
move the selected area.

## Reproduction and acceptance

Use the scoped Windows environment in [Windows development](WINDOWS_DEVELOPMENT.md).
The frozen install and production build are required. Serve `apps/web/dist`
on port 4430 with `node scripts/serve-static.mjs apps/web/dist 4430`. The
benchmark reads fixed synthetic inputs and writes its reports to the scoped
development directory. The baseline command must run on the DEV-21 build.

```text
node tests/performance/dev22-ocr-accuracy.mjs --baseline
node tests/performance/dev22-ocr-accuracy.mjs
node tests/performance/dev20-ocr-app.mjs --preprocessing
node tests/native/windows_ocr_multilingual.mjs --preprocessing
```

The accuracy report compares the actual DEV-21 build, DEV-22 Original,
Automatic and a Custom preset fixed for each known synthetic condition.
The preset measures what a targeted adjustment can recover. The tool
preserves raw recognized text and computes raw and normalized character
error, token error, digit and symbol error and reading-order evidence.
Previous DEV-21 assets and distinct damaged samples are evaluated separately.

### Accuracy on Chromium 153.0.8010.12

Each cell lists normalized CER, token error, digit/currency/punctuation error,
and raw CER as percentages. A and B returned identical verbatim text for all
30 images, so they share a column. The rows by preset include the two DEV-22
tuning samples, the 18 DEV-21 samples and the 10 independent samples.

| Corpus or preset            | Images | A and B                       | C Automatic                   | D Custom                      |
| --------------------------- | -----: | ----------------------------- | ----------------------------- | ----------------------------- |
| DEV-21 corpus               |     18 | 4.86 / 7.74 / 2.53 / 14.82    | 4.86 / 7.74 / 2.53 / 14.82    | 5.13 / 8.36 / 4.55 / 15.08    |
| Independent difficult scans |     10 | 10.97 / 21.98 / 8.42 / 22.68  | 4.07 / 11.54 / 3.16 / 17.01   | 3.72 / 8.24 / 2.11 / 16.15    |
| English                     |      5 | 0.45 / 1.52 / 1.45 / 2.86     | 0.00 / 0.00 / 0.00 / 2.20     | 0.00 / 0.00 / 0.00 / 2.20     |
| Japanese                    |      7 | 16.82 / 20.38 / 10.96 / 25.86 | 10.81 / 15.92 / 4.11 / 22.41  | 11.41 / 14.01 / 6.85 / 22.13  |
| Korean                      |      4 | 0.80 / 1.54 / 1.92 / 2.01     | 0.80 / 1.54 / 1.92 / 2.01     | 1.61 / 3.08 / 7.69 / 2.81     |
| Japanese + English          |      3 | 0.00 / 0.00 / 0.00 / 0.00     | 0.00 / 0.00 / 0.00 / 0.00     | 0.00 / 0.00 / 0.00 / 0.00     |
| Korean + English            |      3 | 9.95 / 23.08 / 5.41 / 9.95    | 2.09 / 7.69 / 5.41 / 2.09     | 1.05 / 2.56 / 0.00 / 1.05     |
| Japanese + Korean + English |      2 | 5.78 / 9.76 / 0.00 / 7.51     | 5.78 / 9.76 / 0.00 / 7.51     | 5.20 / 9.76 / 0.00 / 6.94     |
| Vertical Japanese           |      6 | 14.47 / 17.21 / 10.00 / 71.07 | 12.72 / 12.30 / 10.00 / 68.60 | 12.72 / 12.30 / 10.00 / 68.60 |

The 10 independent samples showed a 62.9% relative normalized CER reduction
in Automatic and 66.1% in Custom. Raw CER decreased by 25.0% and 28.8%.
Automatic kept the original DEV-21 Japanese, vertical and triple-language
CER at 9.21%, 16.67% and 5.78%, respectively. The 2.75% result on the three
legacy upright vertical pages also held. The improved vertical aggregate
includes new damaged pages and is reported separately in the table.
Independent examples include Japanese shadows (27 → 9 → 8 normalized
edits through Original, Automatic and Custom), tiny Japanese type
(6 → 4 → 5), 4° vertical Japanese skew (5 → 1 → 1) and Korean/English
shadow (17 → 2 → 0). The dollar amount `$186.95` survived manual rotation.
The draft Automatic regression was resolved. Final Automatic did not
increase any of the four error counts on any of the 30 images. Custom
increased all four counts for two documents. The Japanese invoice had
5 → 7 normalized, 2 → 3 token, 1 → 2 symbol and 9 → 11 raw edits with
sharpening/enlargement. Isolated speck removal on the Korean study page
produced 2 → 4 normalized, 1 → 2 token, 1 → 4 symbol and 2 → 4 raw edits.
The captured JSON includes every result under `.dev/benchmarks/dev22-ocr`.

The four tilted vertical lines retained right-to-left column order. After
applying the fixture's known inverse 4° rotation to the region centers, the
largest difference from the authored column center was 2.4 raster pixels
in Original and 0.2 pixels with the prepared quadrilaterals. This test measures
column alignment on the synthetic fixture. In the original mixed-direction image the entire
page still exhibits 23/47 normalized edits across all modes. On the
rotated CropBox PDF, a separate horizontal selection recognized the exact
`Archive notice 2026` footer. Poppler independently renders that footer
on the displayed bottom of the page, and QPDF accepted the input structure.
Preparation creates a temporary raster. The PDF fixture remains byte-identical.
Raw vertical results include the engine's inserted spacing and line breaks,
which explains the larger raw error rates. Old-form kanji, ruby and mixed
whole-page reading order remain limited. Automatic adjustment does not
attempt uncertain quarter turns or aggressive speck removal; use Custom
with the preview for those scans.

## Regression, local processing and package integrity

The Foundation run passed Format, ESLint, TypeScript, both production
frontends, Rust formatting/Clippy/tests/check and 180 Browser E2E tests.
The final TypeScript suite passed 370 tests, including the no-decode check
for a clean sample, and Rust passed 19. The DEV-21 total of 559 grows to 569.
The OCR scenarios preserve all seven language/direction choices, cancellation,
retry, Japanese keyboard controls at 390×844, source and undo integrity and
independent CropBox/rotation inspection.

On Windows 10 Pro 22H2 x64 with the existing Evergreen WebView2 runtime,
the installed app exercised six horizontal presets and upright vertical
Japanese, the native file picker and clipboard, offline preview and region
OCR, rotated-number preservation, deskew, cancellation, a successful
ten-page retry and document replacement. Inputs were byte-identical after
recognition. The app exited normally with zero processes using the QA
WebView2 profile. Both the browser corpus and the offline native session
recorded zero external requests. Windows screenshots include the negative
scan before and after, the corrected vertical overlay and the separately
recognized footer in `.dev/test-output/windows-ocr-preprocessing`.

With no dependency additions, npm retains eight moderate and one low
advisory. The high-severity gate passed. RustSec listed the seven existing
warnings. The shared assets include 11,299,243 bytes of existing models.
The preparation Worker is 10,415 minified bytes in the revised Desktop
build. Production CSP and Tauri permissions are unchanged.

The final offline NSIS QA setup is 337,949,811 bytes, 45,298 bytes
smaller than the DEV-21 QA setup. Both use the same signed 295,406,344-byte
WebView2 runtime installer. SHA-256 for the unsigned final QA setup follows.

```text
79936ab8244d159b85d070a63ba78a6a582f0268a3842040b10fa74348812912
```

The final installer, manifest, notices, SBOM and checksums are under
`.dev/artifacts/dev22-ocr/offline-final`. The local builds embed the DEV-21
base SHA and declare a modified source tree. The DEV-22 product input hashes
are in `.dev/logs/dev22-offline-qa-inputs-final.json` for the final
working copy. The published Beta 3 setup is a separate 330,500,541-byte artifact.

The first 100-page English performance test peaked at 844.3 MiB and used
63.99 seconds, versus 552.4 MiB and 56.52 seconds in DEV-21. The raster
analysis still decoded every full-size page even when automatic preparation
made zero changes. With bounded analysis, the repeated batch took 57.67 seconds,
including 0.46 seconds in preparation and 54.19 in recognition. The sampled
peak was 525.0 MiB, falling to 365.9 MiB after close. Process-group CPU time
was 65.6 seconds. The prerevision performance JSON is kept alongside the
repeated benchmark.

### Batch timings and UI response

The matched run used Chromium 153.0.8010.12 at 1366×768 on Windows 10 Pro,
Ryzen 7 4800H and 39.87 GiB visible RAM. Thirty-four fresh browser batches
included 1, 10 and 100 pages in all seven presets, a rate-4 Chromium run
and three Japanese shadow cases. CPU and sampled working set refer to the
browser process group. Preparation and recognition times are observed UI
stage durations. Opening, rendering and other stages account for the
remainder of the elapsed time.

| Preset                      | DEV-22 1 / 10 / 100-page wall (s) | DEV-21 100-page wall (s) | 100-page preparation / recognition / CPU (s) | Peak / after close (MiB) |
| --------------------------- | --------------------------------: | -----------------------: | -------------------------------------------: | -----------------------: |
| English                     |               0.92 / 6.15 / 57.67 |                    56.52 |                         0.46 / 54.19 / 65.59 |            525.0 / 365.9 |
| Japanese                    |               1.44 / 7.70 / 69.60 |                    68.38 |                         0.42 / 65.52 / 77.54 |            558.1 / 350.4 |
| Korean                      |               1.42 / 7.14 / 68.44 |                    66.83 |                         0.43 / 64.37 / 75.64 |            569.2 / 343.7 |
| Japanese + English          |               1.45 / 7.16 / 66.90 |                    65.41 |                         0.38 / 63.18 / 74.65 |          1,077.8 / 889.0 |
| Korean + English            |               1.44 / 8.71 / 86.00 |                    82.33 |                         0.46 / 81.89 / 93.45 |            979.7 / 749.6 |
| Japanese + Korean + English |             2.49 / 16.00 / 153.93 |                   149.96 |                       0.40 / 149.92 / 162.74 |            942.4 / 747.9 |
| Vertical Japanese           |               1.45 / 8.70 / 81.57 |                    73.93 |                         0.41 / 77.27 / 88.90 |            913.6 / 751.6 |
| Shadowed Japanese           |               1.44 / 8.72 / 80.30 |                        — |                        21.13 / 54.42 / 88.07 |        1,251.9 / 1,045.3 |

All 100 shadowed pages were adjusted. In the matched clean batches the
sample found no needed changes. All 34 runs closed the document Workers
and canvases and recorded zero external requests. Peak and post-close
working sets rose in the longer mixed, vertical and shadowed runs, despite
no remaining tracked Workers or canvases. A dedicated Japanese + English
100-page repeat measured working-set peaks of 1,206.1 MiB in Original and
577.1 MiB in Automatic. Process private-memory peaks were 366.7 and
401.2 MiB, then 171.8 and 168.5 MiB after document close. Forced-GC JS heap
after close was 7.13 MB and 7.14 MB. The two output strings matched. Summed
working sets can count shared pages in multiple processes, and the large
post-close working set reproduced in Original. The instrumented repeat
is kept in `mixed-memory-probe.json`. The shadow-heavy case remains the
costliest measured run, and these observations cover this Windows host.

At normal CPU the cancellable OCR start indicator measured 14.8 ms p95
(21 starts), with Thumbnails selection at 12.6 ms idle and 12.2 ms during OCR
(98 actions each). In the rate-4 browser target OCR start measured 74.8 ms
p95 (10 starts). Thumbnails selection measured 8.8 ms idle and 10.2 ms during
OCR (42 actions each). Two-frame p95 during OCR was 33.6 ms at normal rate
and 48.7 ms at rate 4. Ten-page cancellation in the matched cases took
42.7–71.7 ms at normal rate and 145–277 ms at rate 4. Rate 4 is browser-target
throttling. The general 50 ms criterion applies to normal CPU feedback.

Four repeated opens, region previews, runs and closes in the same Chromium
tab each returned to zero document Workers, canvases and live Blob URLs.
The forced-GC live JS heap was 6.52 MB after the first close and 7.66 MB after
the fourth. The short sample measures release of tracked resources, while
the working-set samples include memory retained by Chromium.

## Development storage

The starting inventory measured 25,754,854,598 logical bytes and
24,001,720,656 bytes after internal hardlink deduplication. The project
contained 64,623,401 bytes of source/assets, 43,099,802 bytes of Git data,
7,199,056,373 bytes of Cargo build output and 5,060,020,224 bytes of held
quarantine data. The older QA installers have distinct hashes and still
anchor their own verification records. The official releases, comparison
models and existing reusable caches remain available.

A previous Playwright run retained a temporary duplicate of its archived
synthetic `result.pdf`. The SHA-256, path and exclusive access checks passed.
Removing that exact file deleted 2,299,009 logical bytes and immediately
returned 2,301,952 free bytes to the volume. Once the final NSIS build passed
installed validation, the superseded DEV-22 setup was removed. Its manifest,
notices, SBOM, checksum and validation records remain available. The two
deletions removed 340,192,761 logical bytes and immediately reclaimed
340,197,376 free bytes in total.

The largest audited inventory before cleanup was 26,754,026,119 logical
bytes. The final inventory measured 26,416,152,491 logical bytes and
24,663,008,821 bytes after internal hardlink deduplication. E: had 871,682,048
fewer free bytes than at the starting snapshot. The 10–15 GB target remains
open. No completed temporary sessions matched the scoped cleanup preview.
No VM was created. Project data, including `.dev/build/cargo`,
`.dev/cache/pnpm-store/v11`, the WebView2 profile, fixtures, package and
validation evidence, stayed on the project drive. Native setup registration
and process logs are managed by Windows.
