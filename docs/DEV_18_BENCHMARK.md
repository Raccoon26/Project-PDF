# DEV-18 benchmarks

DEV-17 and DEV-18 comparisons reuse the production Web and Desktop builds,
Chromium 153.0.8010.12, a Ryzen 7 4800H Windows 10 Pro x64 system and a
1366×768 viewport. The rendering comparisons use the original 1× and 4×
CPU protocol. Full-suite fixture generation updated PDF timestamps between
the initial runs. The alternating interaction comparison uses one exact
100-page file for both builds.
The startup suite uses independent browser launches and reloads after
hydration. The lifecycle suite tracks 100 opens and closes followed by
100 local file replacements, with no forced garbage collection.

## Repeated Redaction workload

The five repeats preserve the geometry and retained text of the
standard-font synthetic fixture. The same sequence measures local
open, search, mark, apply and verify, save, and independent PDF.js reopening
in the browser. The table reports the apply-and-verify wall time to the
Save As control. Download completion is recorded separately.

| Pages | DEV-17 median / p95 | DEV-18 median / p95 | Output bytes before → after |
| ----: | ------------------: | ------------------: | --------------------------: |
|     1 |     389 ms / 797 ms |     928 ms / 943 ms |               1,811 → 1,811 |
|    10 |     907 ms / 910 ms |     926 ms / 933 ms |             10,848 → 10,848 |
|   100 |   955 ms / 1,391 ms | 1,515 ms / 1,574 ms |            102,220 → 91,128 |
| 1,000 | 24.794 s / 28.097 s |   5.507 s / 6.167 s |         1,026,632 → 915,476 |

At 1,000 pages the median end-to-end application time fell 77.8%, median
combined browser CPU since the pre-open sample fell from 38.56 to 12.14
seconds, and output shrank 10.8%. Median post-application working set was
527.71 → 518.81 MiB. Its highest sampled value rose 542.46 → 576.32 MiB.
The median after closure was 492.48 → 510.38 MiB. All observed Redaction
Workers, Canvas and Blob URLs cleared on workspace exit. Browser process
working set includes retained browser caches and allocator pages.

The smaller documents have higher observed wall times in the separate
suite runs. The first new one-page worker returned in 275 ms against
255 ms in the baseline probe. Playwright's next observation of the Save
As control was 601 ms after the new worker reply. Seven alternating
same-file trials recorded the actual DOM transition after the confirm
click. Median Save As readiness was 380.9 → 364.1 ms, with median
worker return 273.8 → 266.5 ms. That direct run did not reproduce the
previous one-page locator-observed slowdown. Those timestamps are in
`.dev/logs/dev18-small-redaction-timing.log`. At 100 pages the same
seven-pair DOM timing was 1,045.3 → 853.7 ms to Save As and 772.6 → 622.2 ms
to the Worker reply. The final PDF.js/DOM phase was 238.9 → 252.6 ms.
See `.dev/logs/dev18-100-redaction-timing.log`.
Raw phase samples, variance and maximums are in
`.dev/logs/dev18-final-paired-statistics.json`.

## Stage profile

The instrumented browser measured these individual runs. The main-thread
timestamps include message delivery and are separate from the repeat
statistics. The worker's final reply precedes PDF.js reopening.

| 1,000-page timing point          |    DEV-17 | DEV-18 first | DEV-18 final |
| -------------------------------- | --------: | -----------: | -----------: |
| First page edit reported         |    335 ms |       565 ms |       485 ms |
| Final page edit reported         | 22,145 ms |     2,381 ms |     2,276 ms |
| Rewrite and graph check reported | 23,004 ms |     3,144 ms |     2,952 ms |
| PDFium residue check reported    | 23,455 ms |     3,680 ms |     3,458 ms |
| Worker return                    | 23,463 ms |     3,683 ms |     3,460 ms |
| Save As available after PDF.js   | 24,880 ms |     5,040 ms |     5,511 ms |
| Progress messages                |     1,002 |           38 |           38 |

The first optimized build includes a 72 ms browser long task in this
profile. Raw measurements are in `.dev/logs/dev18-redaction-stage-baseline.log`
and `.dev/logs/dev18-redaction-stage-first.log` and
`.dev/logs/dev18-final-stage.log`.

## Viewer, startup and other local operations

| Observation                                                   |       DEV-17 |       DEV-18 |
| ------------------------------------------------------------- | -----------: | -----------: |
| Chromium process launch through interactive Open, median of 5 |       447 ms |       377 ms |
| Cold page navigation through interactive Open, median of 5    |       185 ms |       169 ms |
| Warm page reload through interactive Open, median of 5        |       101 ms |        87 ms |
| First rendered page, 1-page synthetic PDF                     |       642 ms |       290 ms |
| First rendered page, 100-page synthetic PDF                   |       422 ms |       213 ms |
| First rendered page, 500-page synthetic PDF                   |       621 ms |       255 ms |
| First rendered page, 1,000-page synthetic PDF                 |       917 ms |       300 ms |
| 1,000-page viewer navigation / zoom                           | 250 / 153 ms | 175 / 188 ms |
| Viewer UI heartbeat p95                                       |      52.7 ms |      35.0 ms |
| 1,000-field overall flatten and save                          |      3.575 s |      3.206 s |
| 1,000-page structural form save, ordinary CPU                 |      2.310 s |      2.232 s |
| 1,000-page form field edit at 4× throttling                   |       810 ms |       401 ms |
| 1,000-page form save at 4× throttling                         |      3.159 s |      3.053 s |
| 52,819,783-byte balanced compression, 22 unique images        |       894 ms |       909 ms |
| 1,000-page AES-256 encryption, median of 3                    |       609 ms |       507 ms |
| 1,000-page decryption, median of 3                            |       357 ms |       371 ms |
| AES-256 with synthetic attachment, input 10,491,082 bytes     |       987 ms |       887 ms |
| Decryption of the same synthetic attachment                   |       706 ms |       788 ms |

Unless noted, each row is one observation. The compression case produced
864,602 bytes in both builds. Its pre-compression analysis took 852 →
1,386 ms, with unchanged analysis logic. The large encryption case
produced 10,503,775 bytes in both builds. Its browser working-set sample
after decryption was 953.3 → 632.6 MiB, with retained browser resources
from earlier cases in the same benchmark. One 1,000-page 4× form case used
16.04 → 12.93 CPU seconds from its pre-open sample and 852.1 → 568.8 MiB
of browser working set. Those samples include cache and host variation.

The broad production checks completed reading, page editing, merging,
splitting, compression, conversion, security and forms workloads. The
baseline 50-file intake exceeded the benchmark's first five-second
observation window while still progressing. Both builds subsequently
passed the same composition assertions with a 20-second observation
window for that benchmark. No product test limits changed. See
`.dev/logs/dev18-broad-baseline.log`, `.dev/logs/dev18-final-broad.log`,
`.dev/logs/dev18-composition-retry-baseline.log` and
`.dev/logs/dev18-final-composition.log`.

The 262,144,856-byte synthetic reader PDF contained one page and a
250 MiB embedded attachment. With browser hints set to two cores and
2 GiB memory, the first page rendered in 3,447 ms. PDF.js read 530,264
source bytes across five slices, none larger than 262,144 bytes. The
page closed with no Canvas and the observed app requested no external
origin. See `.dev/logs/dev18-final-large-reader.log`. This exercises
large-file range reading on an existing workstation. Image-heavy
mutation and physical low-memory systems have separate limits.

## Alternating interaction comparison

Five repetitions alternate build order in independent browser contexts.
Both use `pages-100.pdf` with SHA-256
`303253f2c160db5b02078bef1060df04e13595ac65e8aaf28a33a5009efa9533`.
The comparison retains the original selected-frame, two-frame, width and
page-scale transition, and scroll observation conditions.

| Observation           | Rate | Samples per build | DEV-17 median / p95 | DEV-18 median / p95 |
| --------------------- | ---: | ----------------: | ------------------: | ------------------: |
| First selected frame  |   1× |                60 |    13.85 / 18.61 ms |    13.70 / 19.78 ms |
| First selected frame  |   4× |                60 |    59.25 / 76.03 ms |    58.55 / 73.27 ms |
| Two animation frames  |   1× |               100 |    33.10 / 34.80 ms |    33.00 / 35.00 ms |
| Two animation frames  |   4× |               100 |    47.25 / 94.88 ms |   48.00 / 101.30 ms |
| Fitted layout         |   1× |                60 |   84.80 / 105.30 ms |   84.60 / 110.77 ms |
| Fitted layout         |   4× |                60 |  236.85 / 283.16 ms |  231.60 / 328.37 ms |
| Scroll frame interval |   1× |               300 |    16.90 / 18.10 ms |    16.90 / 18.10 ms |
| Scroll frame interval |   4× |               300 |    16.90 / 41.25 ms |    16.90 / 42.94 ms |

The 1× first-frame requirement of 50 ms and the 35 ms two-frame target
were met. The 4× selected-frame p95 improved by 2.76 ms, while the fitted
layout tail rose by 45.21 ms despite a 5.25 ms lower median. The largest
fitted-layout samples came from the last pair in both builds. The 4×
selected-frame, layout, two-frame and scroll challenge targets remain
open. During the earlier separate runs the 4× selection p95 varied
79.62 → 98.92 ms and the 4× fitted-layout p95 410.98 → 424.57 ms.
Those runs also overlapped different background activity and regenerated
the fixture. The paired data preserves both orders, including the slower
final pair. All raw observations, maxima and variances are retained in
`.dev/logs/dev18-interaction-same-fixture-statistics.json` and the associated
Playwright output.

## Repeated file lifecycle

Independent browser sessions each opened and closed 100 documents,
then opened an initial document and replaced it 100 times. They alternate
the same two local files. At the end the last document closes and the test
requires zero live Workers, Canvas and Blob URLs. No forced garbage
collection is used.

| Measurement                               |     DEV-17 |     DEV-18 |
| ----------------------------------------- | ---------: | ---------: |
| Initial browser working set               | 224.39 MiB | 221.14 MiB |
| Final active browser working set          | 598.57 MiB | 522.70 MiB |
| Highest sampled browser working set       | 625.98 MiB | 551.23 MiB |
| Browser working set after closing         | 566.48 MiB | 491.68 MiB |
| Job session CPU time                      |   125.69 s |   128.48 s |
| Wall time                                 |    64.55 s |    65.55 s |
| Worker / Canvas / Blob URLs after closing |  0 / 0 / 0 |  0 / 0 / 0 |

The matched browser retained 74.80 MiB less after the document closed,
with browser working set still above its initial sample. The single
paired run measures reachability and working set at its checkpoints.
Cached browser pages are outside the tracked resource counts.
See `.dev/logs/dev18-fixed-cycle-before.log` and
`.dev/logs/dev18-fixed-cycle-after.log` and the adjacent `lifecycle.json`
output for per-cycle timings.

## Windows startup and bundle sizes

The native probe launched the bundled Windows debug executable three
times with a fresh WebView2 profile and three times with the same profile
on a second launch. The enabled Open control is the readiness point.
Median fresh-profile startup was 781 → 674 ms. Median reused-profile
startup was 739 → 674 ms. The first launch in each series took 2,537 and
1,055 ms, respectively. These launches share the host's operating-system
file cache. The median fresh-profile process-tree working set was 356.4 →
356.7 MiB. Neither sequence observed an off-origin app request.
See `.dev/logs/dev18-native-startup-before.log` and
`.dev/logs/dev18-native-startup-after.log`.

| Local asset or build                                                | DEV-17 bytes | DEV-18 bytes |
| ------------------------------------------------------------------- | -----------: | -----------: |
| Observed startup JavaScript, uncompressed localhost response bodies |      662,427 |      662,922 |
| Full Web production directory                                       |   67,591,860 |   67,595,136 |
| Full Desktop frontend directory                                     |   67,543,041 |   67,546,322 |
| Windows debug executable with bundled frontend                      |   47,465,984 |   47,467,520 |
| Local fonts                                                         |   45,844,695 |   45,844,695 |
| PDF.js Worker                                                       |    1,264,342 |    1,264,342 |
| PDFium Wasm                                                         |    7,924,542 |    7,924,542 |
| QPDF Wasm                                                           |    2,200,791 |    2,200,791 |

Startup requested no PDFium or QPDF Wasm. Engines still initialize on
demand. The offline packaging gate records the compressed NSIS file,
installed bytes and included WebView2 runtime. The DEV-17 reference was
330,590,216 bytes for NSIS and 38,802,906 installed bytes, with a
295,406,344-byte offline WebView2 installer. See the
[DEV-17 packaging job](https://github.com/Raccoon26/Project-PDF/actions/runs/49326400251/job/151783312970).

## Reproduction

Run `pnpm exec playwright test --config playwright.benchmark.config.ts
--repeat-each=5 interaction.benchmark.ts redaction.benchmark.ts` against
each production build. Use `lifecycle-scale.benchmark.ts` for startup
and repeated resources. Interpret the separate CPU and working-set
metrics as browser-process measurements. Physical low-memory hardware
and GPU presentation are separate compatibility checks.
