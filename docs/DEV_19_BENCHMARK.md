# DEV-19 performance and resource validation

The paired browser interaction uses the same 100-page PDF and 1366×768
viewport for both production builds on the same Windows host. It alternates
the order of the DEV-18 and DEV-19 builds. The fixture SHA-256 is
`303253f2c160db5b02078bef1060df04e13595ac65e8aaf28a33a5009efa9533`.
Each repetition preserves the three DEV-18 event boundaries, selected
feedback, two animation frames and completed Fit Width geometry. CDP
also samples layout, style, script and total task time. Panel width and
first-page scale give separate observations within the fitted transition.

### Five matched repetitions during the installed soak

The table reports median / p95 in milliseconds. There are 60 samples for
first selection and fitted geometry, 100 for the original two-frame metric,
and 300 for scrolling per build and throttle rate.

| Observation                     |   DEV-18 at 1× |   DEV-19 at 1× |    DEV-18 at 4× |    DEV-19 at 4× |
| ------------------------------- | -------------: | -------------: | --------------: | --------------: |
| First selected frame            |  16.85 / 24.40 |  16.60 / 30.70 |   67.25 / 87.60 |   65.80 / 96.40 |
| Original two-frame metric       |  33.25 / 34.80 |  33.10 / 34.50 |  64.45 / 196.30 |  57.25 / 152.60 |
| Fitted geometry                 | 99.10 / 121.00 | 98.30 / 126.40 | 267.10 / 400.20 | 266.70 / 589.80 |
| Panel width to first-page scale |  72.55 / 83.10 |  71.90 / 94.20 | 188.45 / 290.50 | 183.50 / 432.40 |
| Scroll intervals                |  16.80 / 18.10 |  16.65 / 18.20 |   18.00 / 52.50 |   17.50 / 49.70 |

Ordinary first feedback meets the 50 ms requirement in this run. The 4×
fitted tail grew under concurrent native soak load. Most of the increase
appeared after width had changed and before first-page scale settled. The
median 4× fitted time stayed near 267 ms in both builds. Median CDP layout,
style and script CPU time across the sequence also fell from 115/917/938
ms to 100/758/814 ms. Those CPU counters describe work across the batch.
The wide-tail pair is kept in `.dev/logs/dev19-interaction-summary.json`.

### Five matched repetitions without the native load

The same fixture, browser, viewport and five-pair protocol were rerun
after the native workloads exited. There was no concurrent packaging build.

| Observation                     |   DEV-18 at 1× |   DEV-19 at 1× |    DEV-18 at 4× |    DEV-19 at 4× |
| ------------------------------- | -------------: | -------------: | --------------: | --------------: |
| First selected frame            |  14.00 / 18.50 |  13.65 / 17.60 |   58.40 / 69.40 |   57.55 / 68.60 |
| Original two-frame metric       |  33.10 / 34.60 |  33.20 / 34.50 |   45.55 / 67.20 |   45.15 / 60.30 |
| Fitted geometry                 | 83.10 / 101.10 | 83.50 / 100.50 | 228.55 / 273.90 | 223.15 / 254.80 |
| Panel width to first-page scale |  64.15 / 75.00 |  64.50 / 75.20 | 168.15 / 206.20 | 162.90 / 193.20 |
| Scroll intervals                |  16.70 / 18.10 |  16.75 / 18.10 |   16.90 / 43.30 |   16.85 / 42.10 |

The idle run did not reproduce the 4× p95 regression seen under native
load. After-build fitted geometry still reached 344.4 ms in one sample.
Software 4× throttling and desktop scheduling both affect this path. The
result supports the ordinary 50 ms gate and leaves the throttled tail as
a performance limitation. No timing boundary changed between the runs.
See `.dev/logs/dev19-interaction-idle-summary.json` and the test output
identified by `.dev/logs/dev19-interaction-idle-status.json`.

The 1,000-page workload exercises the existing Redaction search, apply,
verify, output and independent reopen gates. Keep the measured apply-to-save
control duration separate from download completion and CPU time. The
[DEV-18 record](DEV_18_BENCHMARK.md) gives the reference protocol and results.

| Pages | DEV-18 apply median, 5 samples | DEV-19 apply median / max, 3 samples | DEV-19 output bytes |
| ----: | -----------------------------: | -----------------------------------: | ------------------: |
|     1 |                         928 ms |                         387 / 888 ms |               1,811 |
|    10 |                         926 ms |                         912 / 951 ms |              10,848 |
|   100 |                       1,515 ms |                         959 / 961 ms |              91,128 |
| 1,000 |                       5,507 ms |                     4,696 / 5,370 ms |             915,476 |

For 1,000 pages the median was 876 ms to open, 248 ms to save after
verification and 859 ms to reopen. Browser CPU through verification was
10.10 seconds, output working set 501.03 MiB and closed working set
493.88 MiB. The previous medians were 12.14 seconds, 518.81 MiB and
510.38 MiB. Output size stayed at 915,476 bytes. These are separate runs
of the same workload on the same machine. This milestone changed neither
the redaction engine nor its verification. Treat timing differences as
observations of the existing path. Raw results are in
`.dev/logs/dev19-redaction-perf.log` and `.dev/logs/dev19-redaction-summary.json`.

The installed WebView2 soak alternates a one-page and a mixed-page fixture.
It checks document close, replacement, actual native intake and rendering,
without forcing garbage collection. The Windows process tree supplies
summed working set, private bytes, CPU seconds, handles and the GPU
process contribution. The renderer supplies JS heap and embedder heap.
Dedicated VRAM and standalone WASM linear-memory usage require separate
instrumentation. Shared mappings can appear in more than one process's
working set. Worker, Canvas and Blob URL counts measure document-owned
resources and complement the process measurements.

The first installed candidate ran for 1,802.07 seconds, completed 600
open/close cycles and 513 in-place replacements, and made zero observed
external requests. Across 57 samples the peak was two Workers and nine
Canvas elements. The final closed document had zero Workers, Canvas
elements and active Blob URLs.

| Measurement                        | Initial | Peak sampled | Final closed document |
| ---------------------------------- | ------: | -----------: | --------------------: |
| Process-tree working set (MiB)     |  357.54 |       708.67 |                708.67 |
| Process-tree private bytes (MiB)   |  277.23 |       658.26 |                639.91 |
| GPU subprocess private bytes (MiB) |  191.93 |       304.77 |                273.05 |
| Renderer JS used heap (MiB)        |    3.40 |        17.73 |                 15.89 |
| Renderer embedder heap (MiB)       |    2.26 |        17.15 |                 17.15 |
| Renderer backing storage (MiB)     |    0.61 |         1.93 |                  1.92 |
| Process-tree handles               |   3,071 |        3,554 |                 3,531 |

The sampled process tree accumulated 1,711.78 CPU seconds during the run.
The last eight samples stayed within 685.82–708.67 MiB working set and
3,523–3,548 handles. Working set still grew and private bytes varied.
This run establishes document-resource cleanup with residual WebView2
allocations and does not establish a memory plateau. The DEV-18 browser
reference ended at 1,700.93 MiB after 2,732 opens. The installed app uses
WebView2 with native picker round trips and completed 1,119 opens. Those
different engines and operation counts prevent a direct memory savings
claim. See `.dev/logs/dev19-native-soak-summary.json` for raw sample links
and the [installed acceptance record](DEV_19_VALIDATION.md) for setup scope.
