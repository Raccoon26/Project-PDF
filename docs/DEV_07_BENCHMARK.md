# DEV-07 performance and resource evidence

Measured 2026-10-14 on AMD EPYC 9V74, 5 visible logical CPUs, Chromium154.0.8037.57.
DEV-06 `bedc6b7d403dec37651b11a9fed2419eec0aa0a0` was exported with `git archive` into a separate
non-Git temporary directory, installed/built with the same pinned tools, then measured with the same
unchanged viewer/reading benchmark scripts. The current checkout and all existing work stayed intact.
The exact generated PDF bytes were copied for the comparison; their SHA256 values are recorded in
[comparison fixtures](benchmarks/dev-07-comparison-fixtures.sha256). Separately generated fixtures
can differ in PDF metadata, so identical paths alone were not accepted as proof of identical inputs.

The earlier Xeon-host baseline is retained as historical evidence only, **not** used to claim speedup.
A first provisional run overlapping native compilation was excluded. Final runs were sequential,
without native compilation/GUI or other browser runners. One comparison sample and a current repeat
are provided; automation/timer/cache/host noise remains. This is not a universal performance guarantee.

## Unedited viewer comparison (milliseconds)

| Pages | First page DEV-06 | First page DEV-07 | Zoom DEV-06 | Zoom DEV-07 | Main heap increase |
| ----- | ----------------: | ----------------: | ----------: | ----------: | -----------------: |
| 1     |             254.9 |             307.9 |        73.0 |        85.6 |             85 KiB |
| 100   |             216.0 |             234.0 |       111.1 |        80.4 |            172 KiB |
| 500   |             236.1 |             242.6 |       124.3 |       142.9 |            165 KiB |
| 1000  |             314.3 |             339.6 |       142.0 |        96.7 |            186 KiB |

First-page time increased by about 7–53 ms in this sample; zoom improved for some inputs and worsened
for others. The new provider/controls/session capability add a small retained cost; no claim of overall
speedup is made. Fonts are not downloaded on ordinary open. First-page priority, bounded Canvas count
and source-text selection remain intact. These measured differences are below a severe responsiveness
regression, with correctness gates unchanged; longer corpus/real hardware profiling remains follow-up.

## Reading comparison (milliseconds)

| Pages | Whole search DEV-06 | Whole search DEV-07 | DEV-07 first result |
| ----- | ------------------: | ------------------: | ------------------: |
| 100   |               411.4 |               431.2 |               237.8 |
| 500   |              1526.9 |              1533.7 |               232.9 |
| 1000  |              2023.9 |              2040.8 |               219.3 |

## Real text editing/output

| Pages / objects | First text input | Keyboard move | PDF export | Output bytes | Embedded font bytes | Main heap / closed heap |
| --------------- | ---------------: | ------------: | ---------: | -----------: | ------------------: | ----------------------: |
| 100 / 1         |         816.9 ms |       15.3 ms |  1757.9 ms |        40167 |                2192 |         5.55 / 5.39 MiB |
| 500 / 25        |         827.3 ms |       10.5 ms |  2151.0 ms |       203902 |                2192 |         6.68 / 5.89 MiB |
| 1000 / 100      |         819.1 ms |       36.5 ms |  2710.0 ms |       444787 |                2192 |         8.67 / 6.29 MiB |

All samples rendered real local multilingual outlines, exported reparsed PDFs, and closed with zero
owned Workers/Canvas/TextLayer/text objects/editor FontFaces. Main heap excludes Worker/native/GPU;
aggregate browser process RSS sampled after output ranged from 667
to 769 MiB and is not a peak or leak estimate.
Canvas count stayed at8; 100 objects used632 DOM elements in the recorded sample. UI heartbeat p95
was31.3 ms, max93.0 ms. The ~820ms initial input includes lazy
font transfer/parser startup, automation and the150ms input debounce. It does not block the UI thread.

## Conservative hints / repeat cleanup

2 logical CPU /2 GiB device hints and4× Chromium CPU throttle exercised5 repeated100-page sessions,
each with25 text objects. This simulates conservative policy and CPU pressure, **not** a physical RAM
limit or a Windows PC. All owned resources returned to zero after close. Closed main heaps (MiB):
5.62, 5.78, 5.92, 6.02, 6.16. The last3 stayed within a2MiB band.
Five cycles are useful regression evidence, not a long-term no-leak guarantee.

## Policies and limits

Existing adaptive render concurrency/cache/prefetch and first-page scheduling remain. Font parsing uses
one additional lazy Worker deliberately even on fast devices, preventing parallel22MiB font parses.
The layout queue is capped at16 waiting jobs; active cancel terminates the parser. Virtual page
previews request sequentially with4MiB/page outline bounds; session preview LRU is4MiB and history16MiB.
Source/search cache and render prefetch continue to shrink under the existing memory-pressure policy.
The local font parser retains at most2 faces, with6 possible browser FontFaces removed on close.
Object limits and explicit memory errors are documented in the user guide; quality is never reduced.

Raw evidence: `docs/benchmarks/dev-07-same-host-before-{viewer,reading}.json`,
`dev-07-after-viewer-repeat.json`, `dev-07-reading-repeat.json`, `dev-07-text-editing-benchmark.json`,
`dev-07-text-conservative.json`. Baseline/current browser and CPU metadata are embedded in each.
Actual Windows/WebView2/low-spec hardware remain unverified. The later unchanged-layout preview reuse
and Escape drag cancellation do not modify the measured parser/output algorithms; final browser
interaction regression still verifies those UI corrections.
