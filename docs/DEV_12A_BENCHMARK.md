# DEV-12A interaction benchmark

The comparison uses the 100-page synthetic fixture on Windows 10 Pro x64
and Chromium 153.0.8010.12 at 1366 × 768. A repeated toolbar task toggles
the thumbnail rail and observes the second animation frame. A second
sequence scrolls the same document. The two-frame result estimates a paint
opportunity and includes layout and scheduling.

Chromium's 4× CDP CPU throttling simulates a slower renderer on the same
AMD Ryzen 7 4800H host with about 40 GiB RAM. Physical 4 GB and 8 GB systems
remain unmeasured. The existing viewer benchmark covers 1, 100, 500 and
1,000 pages.

## Interface

| Renderer        | Rail toggle, two-frame p95 | Scroll interval p95 | Scroll interval median |
| --------------- | -------------------------: | ------------------: | ---------------------: |
| Normal          |             34.8 → 34.8 ms |      18.1 → 17.8 ms |         16.7 → 16.7 ms |
| 4× CPU throttle |            119.9 → 84.3 ms |      35.2 → 29.7 ms |         16.6 → 16.6 ms |

The normal two-frame estimate was under 50 ms. The constrained renderer
improved but remained above that target. The sample is a repeated rail toggle
while Fit Width is active, with no physical input-device or GPU timing claim.
This workload initially regressed under throttle. The final implementation
settles short resize bursts, defers layout below immediate control updates and
promotes existing queued jobs as pages move into view.

The Save button kept the same 119 × 34 CSS px box through default, hover,
press and keyboard focus. The blue surface changed
from `#2F6FCC` to `#245AB0` and `#1E4B94`. Keyboard focus used a 2 px outline.

## PDF rendering and save

| Pages | First painted page, DEV-12 → DEV-12A | Navigation, DEV-12 → DEV-12A | Zoom, DEV-12 → DEV-12A | Active canvases |
| ----: | -----------------------------------: | ---------------------------: | ---------------------: | --------------: |
|     1 |                         250 → 269 ms |                   24 → 33 ms |             91 → 76 ms |           3 → 3 |
|   100 |                         176 → 251 ms |                  96 → 145 ms |            106 → 63 ms |           9 → 8 |
|   500 |                         224 → 254 ms |                  83 → 111 ms |            79 → 122 ms |           9 → 8 |
| 1,000 |                         236 → 335 ms |                  68 → 104 ms |            77 → 121 ms |           9 → 8 |

Both existing benchmark suites passed. The larger visible viewport showed
more content in the same window. Several scripted readiness and navigation
timings increased. The 1,000-page signature save took 3.04 → 2.63 s and
its output was about 1.01 MB. Active Chromium workset was 690 → 674 MiB.
Cumulative browser CPU between opening and closing that case was 5.42 → 6.43 s.
Both runs used a peak of two page Workers. The final document close released
its canvases, Workers and tracked Blob URLs. Measurements include process
and host variation and do not establish a universal throughput claim.

The UI captures use the restored DEV-12 Web production cache and the final
layout build. A subsequent hidden-input accessibility fix leaves the measured
layout, canvas and mutation code unchanged. The full gate exercised that fix
in addition to the measured code. Raw data stays under
`.dev/test-output/dev12a/{before-delivery,after-final}` and
`.dev/test-output/playwright`. See `.dev/logs/dev12a-final-benchmark-session.txt`
for the corresponding PDF benchmark folder.
