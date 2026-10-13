# DEV-06 performance evidence

Measured 2026-10-13. Raw JSON in `docs/benchmarks/dev-06-*.json`; timings include automation overhead.
No universal speedup, leak-free certification or actual Windows hardware result is claimed.

## Comparable final Viewer pair

`dev-06-final-before-viewer-benchmark.json` and `dev-06-final-after-viewer-benchmark.json` use the same
AMD EPYC 7763 host (5 exposed CPUs, 35,743,784,960 reported RAM bytes), Chromium 154.0.8037.57,
1280×720 viewport and identical synthetic PDF bytes (hashes in `dev-06-fixtures.sha256`). Baseline serves
the retained DEV-05 production build, Turbo key `1b633aa9da55404d`, verified against the DEV-05 final
build log. No source checkout/reset/history rewrite was used. After serves the DEV-06 production build.
These are one measured sequence each, not statistically powered trials; changed available viewport
height is part of the product change and affects mounted page/canvas counts.

| Pages | First page ms before → after | Navigation ms | Zoom ms       | Main JS heap MB |
| ----- | ---------------------------- | ------------- | ------------- | --------------- |
| 1     | 399.3 → 298.8                | 43.1 → 47.9   | 89.4 → 99.7   | 4.673 → 4.835   |
| 100   | 268.2 → 229.2                | 220.9 → 93.4  | 186.5 → 85.8  | 5.336 → 5.640   |
| 500   | 363.8 → 322.2                | 291.8 → 112.8 | 110.2 → 130.4 | 5.829 → 6.180   |
| 1000  | 395.6 → 328.9                | 213.3 → 120.7 | 174.6 → 121.9 | 6.393 → 6.727   |

Costs include ~0.16–0.35 MB additional main heap, official PDF.js measurement canvas and text DOM.
The 100-page next-page measurement increased 75.0→138.4ms; one-page navigation/zoom and 500-page zoom
also increased. These variations and new text work are not hidden by the faster large-document rows.
At 1000 pages, retained canvas pixels were 3,646,680→3,681,600; both sampled 8 canvases. Twelve repeated
closed-document cycles grew 0.290→0.308 MB (warm caches/runtime included), with zero surviving document
Workers/canvases after close. Heartbeat p95 was 38.6→26.7ms; maximum 87.2→40.4ms.

Earlier `before/after-viewer` and `reading` JSON (without `final-`) were both measured on EPYC 9V74.
The host changed during the session, so those are retained historical evidence, not mixed with the
final EPYC 7763 pair. Input hashes were rechecked before the final pair.

## Real text/search workload

`dev-06-final-reading-benchmark.json`, same final host/browser; exact count, visible highlight and
cleanup assertions, one extraction at a time, 180ms input debounce included:

| Pages | First page / text ready ms | First result ms | Complete ms | Result navigation / zoom ms | Cancel ms |
| ----- | -------------------------- | --------------- | ----------- | --------------------------- | --------- |
| 100   | 430.2 / 435.7              | 231.3           | 529.6       | 113.3 / 87.5                | 46.4      |
| 500   | 333.9 / 340.3              | 227.7           | 1530.5      | 98.9 / 87.2                 | 41.4      |
| 1000  | 339.1 / 352.4              | 236.0           | 2051.4      | 122.3 / 74.7                | 40.5      |

Each sampled 2 mounted TextLayers, 4 text spans, 6 canvases and 171–173 total DOM elements at the final
page. Main heap was 5.81/7.45/9.19 MB; closed heap 5.47/5.85/6.10 MB. All layers/canvases/document
Workers were released after close. Heartbeat p95 22.1ms/max55.7ms. Extracted text cache is estimated
4 MiB, reduced to 1 MiB under pressure; results cap at 10k, per-page input at 20k items/500k characters.
Normalizing yields each 1024 graphemes. Visible rendering retains scheduler priority over search.

## Prior-feature regression and limits

Page-management, composition, geometry and conversion benchmark scripts all passed; raw `dev-06-*`
reports retain output/queue/cleanup and constrained conversion scenarios (conservative settings and
4× CPU throttling). No new baseline claims are made for unchanged conversion engines.

CDP heap excludes PDF.js Worker/native/GPU/process RSS. Lightweight synthetic PDFs are not giant
scanned-PDF or long-term memory-soak evidence. Browser throttling is supplemental, not a real low-spec
Windows machine. Follow-up: longer corpus/soak runs, additional complex font/column layout and physical
Windows/WebView2 measurements. Required output accuracy, text quality and cancellation were retained.
