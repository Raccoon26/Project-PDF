# DEV-05 performance evidence

Measured 2026-10-13 JST on Linux, Chromium 154.0.8037.57, AMD EPYC 7763, 5 visible CPUs,
35,743,784,960 bytes host memory. Node 24.19 / pnpm 11.19. Browser process memory is not free RAM.

## Comparable DEV-04 / DEV-05 workloads

The original morning baseline used AMD EPYC 9V74; it is retained externally but not used for speedup
claims. To remove that hardware confound, the preserved DEV-04 Web production artifact (Turbo key
0346e84bc3bd5c16, main 15ff40d) was served on this same current machine. Then the DEV-05 production
build ran the same four benchmark scripts and **identical PDF bytes**, verified by
[fixture hashes](benchmarks/dev-05-fixtures.sha256). No source reset or worktree was used.
All four before and five after benchmarks passed. Raw data: `docs/benchmarks/dev-05-{before,after}-*.json`.

| Synthetic workload                     | DEV-04 (ms) | DEV-05 (ms) |
| -------------------------------------- | ----------: | ----------: |
| Viewer 1,000 pages: first useful page  |       306.6 |       348.7 |
| Viewer 1,000 pages: zoom               |       140.6 |       108.0 |
| Page management 1,000 pages: export    |       936.5 |       985.2 |
| Crop/Resize 1,000 pages: export        |      1710.1 |      1668.8 |
| Merge 50 sources / 1,000 pages: export |       995.8 |      1012.9 |
| Split 1,000 individual outputs: export |      2777.2 |      2701.3 |

These are single-run regression observations, not statistically established speedups. Some timings
improve and others increase. The roughly 42ms Viewer first-page increase and 49ms page-export
increase are recorded, not hidden. All output validation, cancellation and resource bounds passed.
At the same 100–1,000-page Viewer workloads, retained canvas pixels fell from 4,845,440 to 3,646,680
(24.7%) and 9 to 8 canvases through bounded adaptive prefetch. Main JS heap at 1,000 pages was
6.35 → 6.39 MB; no general heap reduction is claimed. Closing releases Workers/canvases. Lightweight
synthetic PDFs do not prove scan-heavy/GB performance or physical low-spec Windows readiness.

## New conversion workload

Deterministic 2048 × 1536 (3,145,728 pixel) JPEG, 2,750,582 bytes, SHA256
`0f52d934eaafa11bf818acc1d6067aebb1bba05eb18009b9be495e3e388c30d8`.
Three inputs → PDF → three PNGs in ZIP, repeated three times, then cancel ten-file intake.
Each PDF is reopened; outputs are not mocked. Medians over three cycles except single cancellation.

| Environment                          | First preview ms | PDF ms | PNG ZIP ms | Cancel ms | Heartbeat p95 ms | Maximum ms |
| ------------------------------------ | ---------------: | -----: | ---------: | --------: | ---------------: | ---------: |
| 8 GiB/8 cores hints, normal CPU      |            113.3 | 1600.9 |     2011.8 |      34.9 |             21.1 |       73.9 |
| 2 GiB/2 cores hints, 4× CPU throttle |            195.9 | 1744.4 |     3065.0 |      69.3 |             39.8 |      163.3 |

The ordinary/conservative contexts peaked at 1,069.8 / 933.7 MB aggregate browser RSS, including
browser/renderer/codecs/Workers, against initial 492.0 / 491.1 MB. Sampled increases: 577.7 / 442.6 MB.
These are **not** JS job-policy counters. Closed main heaps grew by 0.44 / 0.57 MB over three cycles;
all tracked Workers were gone after document close. A short test cannot establish indefinite leak
freedom. Sampled process CPU equivalents averaged 0.57 / 1.20 cores. RSS/CPU polling at 100ms can
miss brief processes/spikes. Maximum active Workers was 3 during PDF/ZIP operation; image intake and
PDF creation remain serial. CPU throttling is real; 2/8 GiB hints are policy inputs, not RAM caps.

Initial harness versions uploaded multi-megabyte arrays via CDP, creating multi-second heartbeat
artifacts and inflating RSS. Current measurements generate input outside the measured phase, pass
actual local file paths, and exclude fixture preparation. No product work was removed from measured
conversion. Timings include automation and browser download handoff. The output-quality policy is
unchanged: explicit requested DPI, bounded failure rather than silent downsampling.

## Adaptive safeguards and follow-up

Conservative/normal/high tiers: 1/2/3 scheduled tasks, queue 24/28/32, cache 4/12/24 MiB, prefetch
0/1/2, image ceiling 8/16/32 MP. Unknown device information defaults conservative; high workload and
observable heap pressure shrink the policy. Full image decode is serial with reserved headroom;
worker deadlines/cancel, LRU eviction and precise revision/option keys prevent unbounded retained work.

Reproduce with `pnpm bench:all` after builds; serialize runners and preserve JSON before the next
Playwright run cleans test-results. Physical Windows, true restricted-RAM tests, longer soak/adversarial
images and repeated statistical comparisons remain release/performance follow-up. No low-spec Windows
pass or across-the-board speedup is claimed. Required DEV-05 bounded processing and measured regression
infrastructure are implemented; later optimizations must preserve PDF correctness and output quality.
