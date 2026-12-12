# DEV-11 benchmark

Measured on Windows 10 Pro x64, AMD Ryzen 7 4800H, 39.9 GiB RAM and
Chromium 153.0.8010.12. The 100- and 1,000-page synthetic PDFs include
alternating sizes, original text, notes and internal links. The larger workloads
include text, repeated PNG, page numbers and running fields. The 1,000-page
workload also cancels an export and retries. Each workload closes its document
and verifies zero live page Workers, canvases and Blob URLs.

| Pages | Open (ms) | Preview (ms) | Edit (ms) | Apply (ms) | Save (ms) | Reopen (ms) |
| ----: | --------: | -----------: | --------: | ---------: | --------: | ----------: |
|     1 |       392 |          349 |        16 |         53 |       526 |         335 |
|   100 |       335 |          388 |        16 |         52 |     1,240 |         848 |
| 1,000 |       892 |          357 |        17 |         51 |     8,540 |       1,879 |

| Pages | Active browser workset (MiB) | Active main heap (MiB) | CPU seconds, idle to closed | Output bytes | Canvas count, active | Peak page Workers |
| ----: | ---------------------------: | ---------------------: | --------------------------: | -----------: | -------------------: | ----------------: |
|     1 |                          579 |                    7.9 |                        3.77 |        4,214 |                    3 |                 3 |
|   100 |                          613 |                   10.4 |                        6.19 |      430,643 |                    9 |                 3 |
| 1,000 |                          716 |                   16.4 |                       13.06 |    4,264,527 |                    8 |                 3 |

Reparsing each file found one Type0 font. The 100- and 1,000-page files each
held one image stream and one alpha mask. Placement streams and varying page
text account for much of the file growth. The 1,000-page source was 295,946
bytes. Browser workset includes other Chromium processes and may stay above
the preceding idle sample after closure. Main heap excludes Worker and GPU
memory. These are observations from one run on the stated machine.

The unchanged viewer benchmark also passed for 1, 100, 500 and 1,000 pages.
The 1,000-page first render took 264 ms, with nine active canvases. UI heartbeat
p95 was 24.8 ms. The DEV-10 bookmark workload uses a different edit and output
pattern, so its save time and memory figures do not establish a direct baseline
for repeated decorations.

Run `pnpm exec playwright test --config playwright.benchmark.config.ts decoration.benchmark.ts viewer.benchmark.ts`
with the scoped Windows environment and qpdf on PATH. JSON evidence and the
synthetic PDF outputs are under `.dev/test-output/playwright`.
