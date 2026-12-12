# DEV-10 Windows benchmark

Windows 10 Pro x64 build 19045, AMD Ryzen 7 4800H, 39.9 GiB RAM and
Chromium 153.0.8010.12. The mixed synthetic PDFs have one link, named
destination, bookmark and note per page. The larger documents use
16-level outlines and a label rule every five pages. The scenario opens the
PDF, shows the outline, edits one title, navigates to the last page, saves,
reopens and closes. qpdf checked every output.

| Pages and links |  Ready | Outline panel | Title commit |     Save | Reopen |      Input → output |
| --------------: | -----: | ------------: | -----------: | -------: | -----: | ------------------: |
|               1 | 386 ms |        106 ms |        58 ms |   258 ms | 326 ms |     1,102 → 1,166 B |
|             100 | 342 ms |         94 ms |        63 ms |   376 ms | 342 ms |   33,128 → 35,816 B |
|           1,000 | 903 ms |         98 ms |        61 ms | 1,582 ms | 864 ms | 327,884 → 354,669 B |

| Pages | Browser CPU from idle to active | Active summed working set | JS heap active → closed | Peak Workers | Active → closed canvases |
| ----: | ------------------------------: | ------------------------: | ----------------------: | -----------: | -----------------------: |
|     1 |                          1.27 s |                   511 MiB |           7.0 → 7.7 MiB |            2 |                    3 → 0 |
|   100 |                          0.98 s |                   557 MiB |         11.0 → 10.2 MiB |            2 |                    9 → 0 |
| 1,000 |                          1.64 s |                   620 MiB |         16.3 → 11.2 MiB |            2 |                    9 → 0 |

Each close also reduced active Workers and tracked Blob URLs to zero. Browser
working set includes shared pages and runtime caches. It reached 643 MiB after
the last close, so this sample verifies resource teardown without establishing
a working-set plateau. The output size includes the new outline tree and any
retained indirect objects in the order-preserving save.

The prior DEV-09 checkpoint reported 899 ms to open and 1,293 ms to save an
annotation workload with a 25 ms maximum ink commit. The two workloads exercise
different edits and structures. The new timings do not establish a change in
annotation performance. The existing viewer baseline also passed.

To repeat in the scoped Windows environment, run
`pnpm exec playwright test --config playwright.benchmark.config.ts navigation.benchmark.ts viewer.benchmark.ts`.
The raw recorded samples are under `.dev/test-output/playwright`; the run log
is `.dev/logs/dev10-benchmark.log`.
