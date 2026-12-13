# DEV-15 compression measurements

The checkout started at 21,366,347,337 logical bytes with zero VM storage.
The preceding DEV measured 18,188,242,699 logical bytes after internal
hardlink deduplication. Reuse existing tools and compare storage using the
project inventory tool.

## Reproduction

- `pnpm exec playwright test --config playwright.benchmark.config.ts compression.benchmark.ts`
  runs all four presets at 1, 10, 100, 500 and 1,000 pages. Those samples share
  one full-resolution image between pages. The image-heavy cases use
  separate full-resolution streams at approximately 12 and 53 decimal MB.
- `pnpm exec playwright test --config playwright.benchmark.config.ts interaction.benchmark.ts --repeat-each=5`
  uses the DEV-14 document viewport and first selected frame, two-frame
  transition, fitted layout and scroll measurement. The DEV-14 first-frame
  p95 reference is 19.0 ms at ordinary CPU speed and 76.0 ms at 4× throttling.
- Browser CPU is summed process time. The sampled working set includes the
  browser processes. Page-size or page-count claims also need the actual
  compressed input size and image workload.

The Windows bundled-assets probe compressed a two-page color raster PDF
with OCR and a form from 4,804,166 to 41,126 bytes with Balanced settings,
a 99.14% saving for that input. The browser workflows separately check
identical Poppler rendering for the lossless mode. The example starts from
uncompressed synthetic raster streams and should not be generalized to
already optimized documents.

| Corpus input                  | Mode                            | Before bytes | After bytes | Reduction |
| ----------------------------- | ------------------------------- | -----------: | ----------: | --------: |
| Text page                     | Lossless                        |        1,019 |       1,019 |        0% |
| Office PDF                    | Lossless                        |      714,248 |     706,575 |     1.07% |
| Vector geometry               | Lossless                        |        1,829 |       1,829 |        0% |
| Annotations                   | Lossless                        |          926 |         926 |        0% |
| Outlines                      | Lossless                        |          596 |         596 |        0% |
| Multilingual interactive form | Lossless                        |       11,512 |      11,496 |     0.14% |
| Gray scan, 8 bits             | Lossless and Balanced           |    3,133,519 |      15,442 |    99.51% |
| Black and white scan, 1 bit   | Lossless and Balanced           |      392,807 |       3,894 |    99.01% |
| Color scan with text and form | Balanced                        |    4,804,166 |      41,126 |    99.14% |
| Encrypted Adobe PDF           | Refused with protection warning |      154,976 |           — |         — |

Poppler rendered identical pixels for the two scans in both modes.
The scan fixtures had raw pixel streams. Already compressed or layered
files depend on the representation available for safe optimization.

At 144 DPI the independent Poppler comparison measured 31.07 dB PSNR
within the decoded color raster and 35.87 dB across the full page. Text
pixels sampled outside the raster were identical. The standalone lossless
test also compares the complete 72 DPI PNG byte-for-byte.

## Compression workload

The per-preset cells contain output bytes / compression milliseconds.
Each row uses one unique shared image across the listed pages. The
1000 × 800 source fits the High preset without downsampling, so High
and Lossless produce the same output in this fixture.

| Pages | Input bytes |        Lossless |            High |      Balanced |       Maximum |
| ----: | ----------: | --------------: | --------------: | ------------: | ------------: |
|     1 |   2,403,384 | 2,299,010 / 291 | 2,299,010 / 297 |  40,933 / 209 |  17,560 / 107 |
|    10 |   2,408,826 | 2,301,361 / 297 | 2,301,361 / 299 |  43,281 / 200 |  19,909 / 140 |
|   100 |   2,463,657 | 2,325,767 / 297 | 2,325,767 / 291 |  67,699 / 155 |  44,272 / 179 |
|   500 |   2,708,846 | 2,433,837 / 898 | 2,433,837 / 895 | 175,778 / 265 | 152,390 / 264 |
|  1000 |   3,017,095 | 2,569,345 / 899 | 2,569,345 / 902 | 311,280 / 880 | 287,907 / 982 |

The Balanced workload includes the preceding shared-image files and two
multi-image inputs. CPU is the browser process-time delta during analysis
and compression. Validation is part of the compression time. RAM is a
working-set sample at completion and excludes the test runner. Browser
compression-worker count returned to zero for all 22 preset cases and
application requests to external destinations were zero.

| Pages and image use | Input → output bytes | Analysis ms | Compression ms | Validation ms | Save ms | CPU s | Browser MiB |
| ------------------- | -------------------: | ----------: | -------------: | ------------: | ------: | ----: | ----------: |
| 1 shared            |   2,403,384 → 40,933 |         131 |            209 |             8 |     150 |  0.74 |       357.2 |
| 10 shared           |   2,408,826 → 43,281 |         143 |            200 |            13 |      94 |  0.77 |       360.3 |
| 100 shared          |   2,463,657 → 67,699 |         253 |            155 |            18 |      88 |  0.81 |       355.9 |
| 500 shared          |  2,708,846 → 175,778 |         222 |            265 |            50 |      89 |  1.05 |       364.8 |
| 1000 shared         |  3,017,095 → 311,280 |         247 |            880 |            90 |      96 |  1.61 |       383.6 |
| 5 individual        | 12,006,512 → 197,799 |         352 |            268 |             5 |     148 |  0.95 |       386.8 |
| 22 individual       | 52,819,783 → 864,602 |         869 |            906 |             9 |     115 |  2.19 |       388.5 |

The largest verified input was 52,819,783 bytes with 22 independently
stored rasters. The harness retained about 53.7 MB of PDF input and output
at that point. The product's compression worker did not write temporary
PDF files. Admission tests rejected source sizes of 65, 100 and 500 MiB
before any file read. The 1,000-page case measures a shared-image workload.

## Viewer interaction

Chromium 153.0.8010.12 used the same 100-page PDF and 1366 × 768 viewport
as the DEV-14 protocol. Five runs supplied 60 first-frame and panel-fit
samples, 100 two-frame samples and 300 scroll samples per rate. Each DEV-15
cell gives median / p95 / population variance / maximum.

| Task                 | CPU rate | DEV-14 p95 | DEV-15, ms and ms²                  |
| -------------------- | -------- | ---------- | ----------------------------------- |
| First selected frame | 1×       | 19.0 ms    | 15.75 / 21.60 / 13.73 / 31.00       |
| First selected frame | 4×       | 76.0 ms    | 63.85 / 79.20 / 165.89 / 93.30      |
| Two-frame response   | 1×       | 34.9 ms    | 33.05 / 35.00 / 16.20 / 35.10       |
| Two-frame response   | 4×       | 144.9 ms   | 57.00 / 165.90 / 2,278.53 / 376.10  |
| Fitted layout        | 1×       | 104.7 ms   | 93.05 / 122.80 / 1,073.23 / 332.10  |
| Fitted layout        | 4×       | 302.9 ms   | 252.15 / 319.50 / 1,248.58 / 401.30 |
| Scroll interval      | 1×       | —          | 16.90 / 18.10 / 1.83 / 23.30        |
| Scroll interval      | 4×       | —          | 17.25 / 49.60 / 103.61 / 64.10      |

Normal first-frame feedback met the 50 ms gate. The 4× frame and fit
tails remain visible. The measurement does not attribute individual
long frames to React, PDF.js, or the operating system.

## Local storage

The session cleaner preview found no completed session past the one-day
retention threshold. The previous command-policy denial still applies to
`.dev/build/dev14-dev13r-comparison` (55,569,092 bytes). Two generated
Poppler PPM buffers were removed after recording metrics and retaining the
comparison as two PNGs. The two files contained 5,241,632 logical bytes.
Immediately before and after removal, the E: free space rose by 5,242,880
bytes. The test PDFs, visual evidence and reusable caches were retained.
The audit found approximately 218 MB of identical font copies in earlier
standalone comparison builds. Each archived build needs its font assets to
replay the original checks. Earlier verified installers and the existing
quarantine were preserved. A detailed inventory lists logical, hardlink
deduplicated and filesystem-reported bytes separately.

Two idle DEV-15 WebView2 profiles (6,187,484 and 6,507,775 logical bytes)
passed the scoped path, active-process and reparse checks. Recursive
removal was rejected by the execution policy. Their absolute paths and
sizes are in `.dev/logs/dev15-profile-cleanup-blocked.json`.

The highest sampled logical total was 21,837,684,441 bytes. The final
local acceptance sample reported 21,665,753,992 logical bytes and
18,487,992,160 after internal hardlink deduplication. VM storage was zero.
E: reported 2,532,403,793,920 free bytes at that snapshot. That volume-wide
number includes other activity. The isolated cleanup measurement above
records the space reclaimed by this task. Source, cache, build, profile
and evidence paths were confined to the E: project setup.
