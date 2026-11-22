# DEV-08 performance validation — in progress

## Final Windows candidate — 2026-11-23 JST

The final candidate computes stacking order and geometry once per mounted page, then reuses those
results across the objects on the page. A new matched pass used the same 1-, 100-, 500- and
1000-page files for both builds, with the earlier `502cf14` web artifact as the baseline. Raw
reports and fixture hashes are under `E:\PDFNeko-Dev\benchmarks\dev08-final`.

| Pages | Viewer first page (ms) | Mixed save (ms) | Mixed renderer CPU (ms) | Sampled browser working set (MiB) |
| ----: | ---------------------: | --------------: | ----------------------: | --------------------------------: |
|     1 |              253 → 251 |     1769 → 1778 |               700 → 872 |                     413.4 → 428.9 |
|   100 |              183 → 204 |     1866 → 1891 |             1095 → 1425 |                     490.5 → 501.9 |
|   500 |              247 → 264 |     2263 → 2189 |             1577 → 1711 |                     536.1 → 562.7 |
|  1000 |              283 → 281 |     2812 → 2742 |             4502 → 4711 |                     590.2 → 617.6 |

In the 1000-page case the final increases were 209 ms of renderer CPU and 27.4 MiB of sampled
working set, both about 4.6% in that pair. Save completed 70 ms faster in that sample.
The earlier Windows workspace pair measured increases of 485 ms and 59.2 MiB. The paired runs are
short samples with different generated fixture instances across pairs, so the results cannot
isolate the optimization's contribution.

The remaining cost is acceptable for the tested DEV-08 workload. The wider workspace stayed within
the existing virtualization bounds, the viewer had nine live canvases at 1000 pages in both runs,
and all four outputs passed structural validation and lifetime assertions. The 100-page case still
shows a measurable CPU increase during mixed editing. Repeat profiling is appropriate before
claiming support for substantially heavier documents or lower-spec physical devices.

The final 4× CPU-throttled run repeated the 100-page mixed case five times with two-core and
2-GiB browser hints. The warmed closed main heap spanned 412,420 bytes across the last three
repetitions. The heartbeat was 93.1 ms at p95 and 328.9 ms at maximum. Every repetition passed the
QPDF and resource cleanup checks. CPU throttling and browser hints model a constrained browser
session; they do not measure a physical low-RAM Windows machine.

## Paired Windows measurements — 2026-11-23 JST

Windows Chromium 153.0.8010.12 ran the same PDF and alpha PNG bytes at 1280×720 on an AMD Ryzen 7
4800H with 16 logical processors and approximately 39.9 GiB of visible RAM. The baseline is the
production web output at `502cf14` before the workspace changes. Both runs used the same benchmark
code and one Playwright worker. SHA-256 and raw results are under `E:\PDFNeko-Dev\benchmarks`
in `windows-paired-*.json`.

| Pages | Viewer first page (ms) | Mixed editing save (ms) | Mixed main renderer CPU (ms) | Sampled browser working set (MiB) |
| ----: | ---------------------: | ----------------------: | ---------------------------: | --------------------------------: |
|     1 |              249 → 248 |             1739 → 1758 |                    632 → 794 |                     421.1 → 426.6 |
|   100 |              179 → 218 |             1869 → 1835 |                   992 → 1155 |                     492.6 → 491.9 |
|   500 |              230 → 240 |             2164 → 2208 |                  1317 → 1624 |                     542.1 → 551.0 |
|  1000 |              249 → 256 |             2743 → 2774 |                  4185 → 4670 |                     582.0 → 641.2 |

Mixed workloads used one transparent image, multilingual text and 1, 10, 25 or 100 vector shapes.
QPDF accepted each saved document. After close, every case reached zero tracked Workers, canvases
and Blob URLs. The viewer-only test also completed 12 open/close cycles. At 1000 pages the mixed run
used 485 ms more renderer CPU and 59.2 MiB more sampled working set, while Save As took 31 ms longer.
The viewport increased in the same change. The single paired run cannot attribute the increase to
individual rendering or application costs.

A separate 4× CPU-throttled run with two-core and 2-GiB browser hints repeated the 100-page mixed
case five times and passed the resource checks. The warmed closed main heap moved by 397,388 bytes
across the final three runs. The timer heartbeat was 100.6 ms at p95 and 525.2 ms at maximum.
The Windows working-set samples can count shared bytes multiple times. The renderer CPU counter
and main heap exclude Workers and GPU work. These synthetic Chromium results cover short sessions
and do not establish a long-soak or physical low-RAM WebView2 result.

### Workspace viewport evidence

Captured the same 12-page fixture at each size after the final toolbar correction. Height is the
visible viewport in the first screen with the inspector closed. Both sets of screenshots and the
metrics are under `E:\PDFNeko-Dev\artifacts\workspace\{toolbar-before,toolbar-after}`.

| Window    | Visible document height before → after |
| --------- | -------------------------------------: |
| 1920×1080 |                           593 → 751 px |
| 1366×768  |                           256 → 439 px |
| 1280×720  |                           208 → 391 px |
| 768×900   |                           293 → 531 px |
| 390×844   |                             0 → 473 px |

On 2026-10-28 UTC, Linux / Chromium 154, Intel Xeon Platinum 8573C (5 logical CPUs visible)
used identical generated PDF bytes for the DEV-07 `70b25c7` baseline and current DEV-08 working
tree. Raw reports and hashes are under `docs/benchmarks/dev-08-recovery-*`. One run each is not a
statistical confidence interval. The initial baseline attempt failed because its generated fixtures
were absent; copying the same fixture bytes and rerunning passed.

| Pages | Viewer first page baseline / current (ms) | Mixed objects save (ms) |
| ----- | ----------------------------------------: | ----------------------: |
| 1     |                                 394 / 403 |                    1845 |
| 100   |                                 265 / 263 |                    2297 |
| 500   |                                 369 / 348 |                    2475 |
| 1000  |                                 838 / 855 |                    3024 |

Mixed cases contained one alpha image, multilingual text and respectively 1, 10, 25 and 100 vector
shapes, saved and independently parsed with qpdf. UI timer heartbeat p95/max was 34.8/335.2 ms for
mixed editing, versus viewer-only 34.4/79.6 ms baseline and 33.2/111.8 ms current. These are distinct
workloads and cannot isolate the cause of the maximum pause; further profiling is required. Every
case asserted Worker and Blob URL release after closing the document.

A 4x CPU-throttled test with conservative 2-core/2-GiB browser hints repeated 100-page mixed editing
five times. It passed, with warmed closed-main-heap values 6,881,384–7,275,096 bytes (difference
393,712 bytes); heartbeat p95/max was 67/257 ms. Main JS heap excludes Worker/GPU/native allocations;
RSS is sampled rather than peak, and short synthetic runs cannot prove long-term absence of leaks.
Actual Windows/WebView2 and low-spec hardware remain untested. Final source/CI and native validation
remain open; this record does not declare DEV-08 complete.
