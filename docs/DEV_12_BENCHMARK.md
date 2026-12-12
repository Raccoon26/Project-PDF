# DEV-12 benchmark

Measured on Windows 10 Pro x64, AMD Ryzen 7 4800H, 39.9 GiB RAM and
Chromium 153.0.8010.12. The workload opens generated PDFs, draws one vector
signature, imports a transparent 2,500 × 1,600 stamp, explicitly saves and reuses
it from the library, then applies the stamp to all pages. The 1,000-page case
cancels a pending save and retries. qpdf checks the final output and a second
parser verifies page and image object counts.

| Pages | Open (ms) | Draw and preview (ms) | Confirm ink (ms) | Import stamp (ms) | Apply stamp (ms) | Save (ms) | Reopen (ms) |
| ----: | --------: | --------------------: | ---------------: | ----------------: | ---------------: | --------: | ----------: |
|     1 |       915 |                   188 |               70 |               171 |               53 |       887 |         337 |
|   100 |       350 |                   183 |               58 |               178 |               43 |     1,223 |         853 |
| 1,000 |       848 |                   180 |               40 |               151 |               42 |     3,036 |         935 |

| Pages | Active browser workset (MiB) | Main heap (MiB) | CPU seconds, idle to closed | Input bytes | Output bytes | Canvas count, active |
| ----: | ---------------------------: | --------------: | --------------------------: | ----------: | -----------: | -------------------: |
|     1 |                          611 |            14.1 |                        4.79 |       1,018 |      246,856 |                    3 |
|   100 |                          646 |            12.7 |                        4.14 |      36,670 |      322,147 |                    9 |
| 1,000 |                          690 |            13.2 |                        5.42 |     361,976 |    1,012,132 |                    8 |

Each file contains one shared image and one alpha-mask stream. The 1,000-page
file adds placement instructions while retaining the shared assets. The peak
was two page Workers. Closing each document returned Workers, canvases and
tracked Blob URLs to zero. Workset includes all sampled Chromium processes and
does not measure all allocations in PDFNeko or prove an absence of leaks.

Inspection and reporting took 348 ms for an independently signed 14,328-byte,
two-revision PDF and 853 ms for an independently signed 8,396,039-byte PDF.
Those numbers include local open, verification, UI state and automation.
All pages in the page-count workload are lightweight synthetic fixtures.
The unchanged viewer benchmark also passed at 1, 100, 500 and 1,000 pages.

Run `pnpm exec playwright test --config playwright.benchmark.config.ts signatures.benchmark.ts viewer.benchmark.ts`
with the scoped Windows environment and qpdf. Set `PDFNEKO_LARGE_SIGNED_SAMPLE`
to the independently signed local sample for the large-coverage case.
The raw measurement and outputs are under `.dev/test-output/playwright`.
