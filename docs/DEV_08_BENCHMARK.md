# DEV-08 performance validation — in progress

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
