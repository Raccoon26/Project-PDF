# DEV-07 performance and resource evidence

## Final Windows rerun — 2026-10-23 JST

Final source full263 and two83-case suites, core12/post-edit10/readiness10 repetitions all pass without
failed/retried/flaky results. Final actual-output/resource benchmarks3 pass on N350/8 logical cores,
8.25GB/Chromium153.0.8010.12. Raw dev-07-final-{viewer,text-editing,text-conservative}.json reports
supersede earlier timing samples for current resource acceptance; historical matched comparisons remain.

| Pages / added objects | First input | Real PDF export | Main heap / closed heap |
| --------------------- | ----------: | --------------: | ----------------------: |
| 100 /1                |       874ms |          1733ms |           5.52 /5.34MiB |
| 500 /25               |       863ms |          2714ms |           6.67 /5.85MiB |
| 1000 /100             |       852ms |          3654ms |           8.63 /6.25MiB |

Output reparses with real searchable/embedded text; retained maximum643 DOM/9 Canvas. Text heartbeat
p95 40.1ms/max83.8ms. Viewer first page383/307/304/893ms for1/100/500/1000 pages; zoom70–209ms,
heartbeat p95 31.6ms/max75.4ms. Five2-core/2GiB-hint sessions at4x CPU close with zero owned resources;
closed main heaps5.58,5.75,5.89,5.97,6.12MiB (last three within0.23MiB). These are short synthetic
samples, not a long-term leak, physical RAM cap or universal speed guarantee. Windows RSS remains
null/unavailable; main heap excludes native/Worker/GPU. Native WebView2 is unverified.

2026-10-23 correction: the original measurements below remain historical Linux evidence. Stream
cancellation now sends an Error and awaits acknowledgement, while session teardown drains in-flight
work under the existing hard deadline. No parser/font/output algorithm, cache budget, quality policy
or document copy was added. Fresh corrected-source timing/resource checks below are Windows Chromium
evidence; do not claim Linux /proc RSS measurements as Windows memory evidence. See [recovery](DEV_07_CI_RECOVERY.md).

## Recovery search profile — Windows, 2026-10-23

Intel Core3 N350,8 logical CPUs,8.25GB host memory, Chromium153.0.8010.12. Identical generated1000-page
fixture SHA25651b73858d125bc7c0b2725de897fe24aa6d7fce040ddd6d92239c268545e10ab.

| Recovery implementation                      |  Elapsed | Aggregate stream waits | Task yields / aggregate wait |
| -------------------------------------------- | -------: | ---------------------: | ---------------------------: |
| Per-page MessageChannel prototype            | 8028.3ms |               3778.5ms |               1001 /3571.2ms |
| Bounded read-ahead and coalesced publication | 3438.7ms |               5254.8ms |                 126 /721.0ms |

Read-ahead waits overlap, so aggregate waits are not additive elapsed time. This is an instrumented
single sample comparison within the recovery, not a DEV06 baseline or universal speedup. Counters also
include the initial visible-page extraction. The before report's host/hash metadata was annotated
after capture; unchanged fixture mtime predates baseline capture. Raw reports:
dev-07-ci-search-before.json and dev-07-ci-search-after.json under docs/benchmarks. Original per-page
timers alone were not the only bottleneck: reducing task count, UI publication/layout and Worker idle
gaps mattered. Test deadlines and exact1000-page assertions were preserved.

Subsequent measurement exposed a five-second deadline failure at864/1000 pages. Whole-suite passes
were not used to dismiss it. TextPage rebuilt unchanged visible highlights/layout on every search
progress array. Its new page-local stable snapshot retains visible matches across other-page progress,
while selection/content/revision/scale/readiness still invalidate. Same-host/same-byte instrumented
comparison (fixture SHA256cb8523083e5ccc518b35ed823ab04eac31e7d48d79901d0fdc9ced9b2378de5b):

| Highlight subscription     |  Elapsed | Aggregate stream waits | Task yields / aggregate wait |
| -------------------------- | -------: | ---------------------: | ---------------------------: |
| Whole search snapshot      | 5228.0ms |               8121.4ms |                126 /1075.0ms |
| Page-local stable snapshot | 1070.0ms |               1498.8ms |                 126 /155.9ms |

Reports: dev-07-ci-search-before-highlight.json / dev-07-ci-search-after-highlight.json. This isolates
a recovery architecture correction on one synthetic input; it is not a cross-host or general speedup.
The reading workload also passes all original deadlines for100/500/1000 pages. Only cancellation
measurement holds one newly-created real search task, ensuring Cancel exists even with warm caches;
normal first-result/whole-search timings are ungated. Failed instrumentation attempts remain recorded.

Fresh Windows text editing:100/500/1000 pages with1/25/100 added objects exported real PDFs in
2410/2616/11246ms; first text input947/876/874ms. Source text/font bytes/output checks remain exact;
these slower physical-host timings must not be compared as a regression against the historical EPYC
Linux numbers. Text editing retained at most643 DOM elements and9 canvases. Five conservative2-core/
2GiB-hint,4x CPU sessions closed with zero owned resources, heaps5.56→6.13MiB (last three within0.23MiB).
Viewer12 repeat-close heaps5.58→5.94MiB, peak2 Workers; close assertions require zero Workers/Canvas.
Main heap excludes Worker/native/GPU, and Windows process RSS is explicitly null/unavailable. Samples
and short soak bounds are not a long-term no-leak guarantee. Fresh raw reports are the
dev-07-ci-{viewer,reading,text-editing,text-conservative}.json files under docs/benchmarks.

The later post-rotation deadline failure was retained rather than dismissed by successful hosted CI.
CPU diagnostics show Canvas/text already ready, and2.87s before/2.89s after the follow-up; no speedup
is claimed there. New progress scheduling is time-bound, with reused segmentation and CPU-aware/
32-page capped yields. Its normal profiler sample is942ms/32 yields on a different generated fixture
hash, so it is a separate observation, not another matched speedup claim. Raw reading/search-progress
and both post-edit diagnostic JSON reports are under docs/benchmarks. Full source263, post-edit10 and
first refreshed82-case suite pass; second whole suite is pending at this checkpoint.

## Historical Linux comparison — 2026-10-14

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
