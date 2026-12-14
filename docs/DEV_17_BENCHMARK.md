# DEV-17 benchmarks and storage

The production-browser benchmark measures open, search, mark, apply with
verification, Save As, process CPU and working set, and disposal using
1, 10, 100 and 1,000 synthetic PDF pages. Run it with
`pnpm exec playwright test --config playwright.benchmark.config.ts redaction.benchmark.ts`
after building both frontends in the scoped Windows environment. A
case compares the output against independent Poppler text extraction.

## Viewer interaction

Five repetitions of the DEV-16 protocol used Chromium 153.0.8010.12, the
same 100-page fixture and a 1366×768 viewport. Timing columns are median,
p95, population variance and maximum in ms and ms².

| Metric                | CPU | Samples | DEV-16 p95 | DEV-17 median / p95 / variance / max |
| --------------------- | --: | ------: | ---------: | -----------------------------------: |
| First selection frame |  1× |      60 |      26.67 |         15.30 / 21.53 / 8.91 / 23.00 |
| First selection frame |  4× |      60 |      83.37 |      64.55 / 77.82 / 215.45 / 113.90 |
| Two-frame response    |  1× |     100 |      34.91 |        33.10 / 34.61 / 18.37 / 35.20 |
| Two-frame response    |  4× |     100 |     160.59 |   53.75 / 161.93 / 1,605.84 / 174.90 |
| Fitted layout         |  1× |      60 |     115.86 |      93.00 / 108.51 / 94.78 / 129.70 |
| Fitted layout         |  4× |      60 |     337.31 |  250.45 / 347.04 / 1,959.56 / 395.10 |
| Scroll interval       |  1× |     300 |      18.00 |         16.80 / 18.10 / 1.35 / 19.80 |
| Scroll interval       |  4× |     300 |      47.04 |       17.50 / 49.01 / 102.68 / 66.00 |

Normal first-frame feedback meets the 50 ms p95 target. The throttled
layout tail and scroll interval remain performance observations. The
original interaction protocol measures the shared viewer. The following
round trips separately measure redaction work. Results are in
`.dev/logs/dev17-interaction-stats.json`.

## Production browser round trips

Measured on Windows 10 Pro x64, Ryzen 7 4800H, 39.9 GiB available RAM
and Chromium, at 1366×768. Each row is one synthetic run with one mark
per page. Timings include the associated browser operation and result
detection. Working set is the sum of the Chromium process samples at
verified output. CPU time is the browser process total from before open
to verified output.

| Pages | Input → output bytes | Open ms | Search ms | Mark ms | Apply and verify ms | Save ms | Reopen ms | CPU s | Working set MiB |
| ----: | -------------------: | ------: | --------: | ------: | ------------------: | ------: | --------: | ----: | --------------: |
|     1 |          879 → 1,811 |     378 |       284 |      44 |                 399 |     380 |       236 |  1.83 |             308 |
|    10 |       2,967 → 10,848 |     357 |       270 |      49 |                 908 |     243 |       244 |  2.43 |             367 |
|   100 |     24,881 → 102,220 |     361 |       404 |      47 |               1,518 |     461 |       225 |  4.35 |             404 |
| 1,000 |  244,416 → 1,026,632 |     874 |     1,095 |      66 |              26,061 |     699 |       848 | 38.94 |             500 |

The 1,000-page case checks the selected term throughout the output. The
fresh graph, fill paths and readable object format increase the output
size on these small text-only input fixtures. After close, the tracked
Worker, canvas and Blob URL counts returned to zero. The final Chromium
working-set sample was approximately 454 MiB. Peak live Worker count
was two, including the preview Worker. Independent Poppler text checks
passed at all four sizes and the request probe recorded zero external
requests. Raw timings are in `.dev/logs/dev17-redaction-benchmark.log`.

The largest measured input was 24,125,815 bytes. A separate production
browser run with one text mark and a synthetic 23 MiB attachment opened
in 1,656 ms. Apply and verification took 1,395 ms and produced 1,825
bytes. QPDF confirmed the attachment was gone and the file was valid.
Poppler confirmed that the marked text was gone and its neighbor
remained. Cancel removed the active-job control in 14 ms before a
successful retry. The probe recorded zero external requests. The
isolated fixture and saved copy occupied 24,127,640 bytes together.
The engines use memory-backed scratch data during apply. Browser
profile writes are outside this fixture-directory measurement.
See `.dev/logs/dev17-size-limit.log`.

## Storage

Initial logical usage was 22,222,899,362 bytes. Excluding duplicate
hardlinks, usage was 19,041,893,515 bytes. Git-tracked content was
52,259,757 bytes. The Windows 11 checksum-mismatch quarantine occupies
5,060,020,224 bytes and is retained under the existing hardening record.
No new VM was created.

The Turbo inspection selected 180 obsolete cache entries totaling
1,616,488,815 bytes. The automatic execution policy rejected the bulk
deletion. The preview is available in
`.dev/logs/dev17-turbo-cleanup-preview.json`. Review its paths in
`E:\Project-PDF\.dev\cache\turbo` with development processes stopped before
removing those verified entries through the file manager. Two copies of
the generated Wasm public asset were removed, freeing 15,849,084 logical
bytes. The content-hashed bundle asset remains available to each build.
Two verified npm review archives were also removed after matching their
lockfile integrity values. They occupied 6,778,024 bytes. The immediate
E-drive free-space reading increased by 6,782,976 bytes during that operation.
The installed packages, extracted audit copy and lockfile were retained.

Previously blocked cleanup paths still include
`E:\Project-PDF\.dev\build\dev14-dev13r-comparison` (55,569,092 bytes) and
`E:\Project-PDF\.dev\downloads\dev16-engine-review` (3,057,051 bytes).
The two completed DEV-15 WebView2 profile paths and their recorded sizes
(6,187,484 and 6,507,775 bytes) are in
`.dev/logs/dev15-profile-cleanup-blocked.json`. These paths can be reviewed
in the file manager after exiting the listed browsers and builds.

The observed project peak through the cleanup preview was 22,870,268,047
logical bytes. The final inventory command is
`python -B scripts/windows-storage-inventory.py --output .dev/logs/dev17-storage-final.json`.
It records the top 50 files and directories, logical and hardlink-adjusted
bytes, and the independent volume free-space reading. The volume reading
includes activity outside the checkout. The archive cleanup measurement
above covers the immediate cleanup interval.
