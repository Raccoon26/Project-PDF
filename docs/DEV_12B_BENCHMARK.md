# DEV-12B benchmark

Compare the restored DEV-12A Web distribution with the DEV-12B production
build on the same Windows host and Playwright Chromium. Use the same committed
synthetic fixture generators, 1366 × 768 interaction viewport, and the
existing large-document workloads. The dedicated interaction benchmark
retains the legacy 20 two-frame rail toggles and records selected-frame and
completed fit timings separately. It pauses the comparison only until the
observed viewport is settled. CSS paint and physical display timing are
different measurements.

The 4× renderer throttle approximates slower execution on the same host.
RAM and display measurements describe the development host. Optional measurements
stay outside the correctness CI gate and the raw JSON remains under
`.dev/test-output/dev12b`.

```powershell
pnpm exec playwright test --config playwright.benchmark.config.ts interaction.benchmark.ts viewer.benchmark.ts signatures.benchmark.ts --repeat-each=3
```

## Toolbar and rail

Three runs per build. Values are median / nearest-rank p95 / population
variance across the raw samples, in ms and ms². The legacy rows preserve the
earlier second-frame protocol. The selected-frame measurement records the
next frame with the updated pressed state. Fit completion requires the
expected viewport width and page scale.

| Workload                | Renderer        | DEV-12A                | DEV-12B               |
| ----------------------- | --------------- | ---------------------- | --------------------- |
| Legacy two-frame toggle | Normal          | 33.3 / 34.8 / 10.9     | 33.2 / 34.1 / 13.0    |
| Legacy two-frame toggle | 4× CPU throttle | 72.2 / 110.7 / 713.4   | 42.0 / 119.1 / 1067.3 |
| First selected frame    | Normal          | 16.0 / 19.3 / 6.3      | 13.8 / 21.6 / 6.0     |
| First selected frame    | 4× CPU throttle | 58.9 / 89.8 / 171.5    | 55.4 / 67.3 / 120.6   |
| Fit completion          | Normal          | 68.8 / 71.5 / 17.8     | 80.9 / 92.6 / 38.3    |
| Fit completion          | 4× CPU throttle | 215.5 / 315.6 / 3309.3 | 213.9 / 250.0 / 690.3 |
| Scroll frame interval   | Normal          | 16.8 / 18.1 / 1.3      | 16.8 / 18.1 / 0.9     |
| Scroll frame interval   | 4× CPU throttle | 16.9 / 39.8 / 50.4     | 16.8 / 35.2 / 51.4    |

The fast path updates the button before scheduling document layout. The rail
reuses only its bounded thumbnails on a quick reopen and releases them after
a sustained 180 ms close. Throttled main-thread long tasks fell from 23 to 4.
The normal selected-frame p95 meets the 50 ms target. Throttled selected
feedback and the legacy pooled tail remain above target. The panel fit tail
and the legacy median improved under throttle. Normal fit completion became
slower. A one-frame resize batch worsened the throttled tail. The 40 ms burst
settle and the bounded preview reuse performed better.

Four 30-move pointer runs per throttle and build measured event-to-preview
mutation p95 of 2.2 → 2.2 ms normally and 7.9 → 7.5 ms under 4× throttle.
Animation-frame spacing p95 stayed near 16.7–16.8 ms. The probe observes DOM
updates before display. See `interaction-base`, `interaction-reuse` and
`pointer-drag-benchmark.json` in the local evidence directory.

## Viewer and signature workload

Three runs per build. Values are median / nearest-rank p95 / population
variance, in ms and ms² for the viewer. With three samples, the p95 is the
largest measured sample. Each viewer run uses the same 1, 100, 500 and 1000
page fixtures and waits for a real canvas before recording completion.

| Pages | First canvas, DEV-12A → DEV-12B                     | Navigation, DEV-12A → DEV-12B                        |
| ----: | --------------------------------------------------- | ---------------------------------------------------- |
|     1 | 276.79 / 295.76 / 86.29 → 266.77 / 287.56 / 109.59  | 28.63 / 33.15 / 5.10 → 31.10 / 37.95 / 12.61         |
|   100 | 260.84 / 408.84 / 6689.57 → 217.44 / 217.60 / 41.99 | 157.31 / 189.52 / 1261.20 → 196.79 / 200.06 / 615.27 |
|   500 | 261.84 / 279.36 / 93.70 → 256.24 / 270.32 / 78.42   | 196.08 / 208.42 / 857.37 → 198.19 / 227.15 / 552.38  |
|  1000 | 370.92 / 442.05 / 3777.52 → 307.75 / 312.46 / 39.44 | 192.66 / 209.49 / 918.79 → 151.27 / 194.98 / 447.60  |

The repeated runs improved 500-page first paint modestly and 1000-page first
paint and navigation. The 100-page navigation median increased. The 1000-page
signature save median was 2.641 → 2.662 s. Its cumulative browser CPU median
was 6.48 → 6.79 s and active working set median was 527.73 → 533.80 MiB.
The active output stayed at 1,012,653 bytes for the synthetic 1000-page
scenario. Both builds peaked at two Workers and released the tracked
canvases, Workers and Blob URLs on close. The increased signature CPU and
the measured navigation regressions remain performance limitations.

Raw samples are in the `bench-base` and `bench-final` folders under the
DEV-12B evidence directory. The first interaction probe encountered a
transition still pending after the legacy burst. The separated timing now
starts after the observed geometry has returned to its initial state.
