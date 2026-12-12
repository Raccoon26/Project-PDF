# DEV-13 performance and storage

## Windows storage

The checkout started at 29,030,776,608 logical bytes with zero VM bytes.
The detailed pre-clean measurement was 29,031,350,099 bytes. Scoped Cargo
cleanup removed two obsolete Release profiles, `.dev/build/cargo/release`
and `.dev/build/cargo/x86_64-pc-windows-msvc/release`. Cargo reported
4,556,857,390 logical bytes (4,069 + 5,676 files). The immediate post-clean
checkout total was 24,474,492,709 bytes. Volume free bytes increased by
about 4.18 GB across the measurements, which include other filesystem
activity and allocation overhead.

The second scoped cleanup targeted reproducible `pdf-desktop` Debug outputs
under `.dev/build/cargo/debug`. Cargo's preview, path checks, reparse scan
and process check preceded deletion. Cargo removed 8,219 files. The
checkout fell from 24,779,661,548 to 19,262,857,593 logical bytes, a
5,516,803,955-byte decrease before rebuilding the active native app.

The next audit found 3,535,789,999 bytes of internal hardlink aliasing and
174,215,264 bytes of distinct files duplicated above the 16 MiB cutoff.
The large duplicate groups contain CJK fonts in historical frontend
builds. The two verified Beta installers use 652,099,294 bytes. The
remaining large items include the Debug Cargo cache and the historical
5,060,020,224-byte quarantined checksum-mismatch download. See the
preservation decision in [Beta hardening](WINDOWS_BETA_HARDENING.md).

The runner blocked recursive cleanup previews of the checked idle
`.dev/build/dev11-final-web` (54,968,818 bytes) and
`.dev/build/dev11-final-desktop` (60,236,531 bytes). The old DEV-10 smoke
build and DEV-12B temporary-profile policy restrictions remain recorded.
Use [Windows development](WINDOWS_DEVELOPMENT.md) to preview from an
authorized process. The regular maintenance target is now 10–15 GB.
For those two DEV-11 build folders, close the test servers and confirm
the paths still resolve beneath `.dev/build` with no reparse points.
Preview each explicit folder with `Remove-Item -LiteralPath <folder>
-Recurse -WhatIf` in an authorized PowerShell session. Keep the logs,
screenshots and verified installers. The DEV-12B profiles need the
separate completed-session check to qualify for pruning.

Detailed reports are in `.dev/logs/dev13-storage-inventory-before.json`,
`.dev/logs/dev13-storage-after-release-clean.json` and
`.dev/logs/dev13-storage-inventory-current.json`. The final report is
`.dev/logs/dev13-storage-inventory-final.json`.

After rebuilding and testing, the checkout measured **20,887,120,480**
logical bytes and **17,713,469,011** bytes after hardlink deduplication.
The final volume free-space increase was **6,740,893,696** bytes against
the detailed initial inventory. The tracked files used 51,445,891 bytes.
The source and assets category including untracked work used 51,956,304
bytes. VM storage was zero. The largest retained categories were the
quarantined download (5.06 GB), Cargo outputs and registry (4.87 GB),
Node dependencies and pnpm store (4.90 GB logical, 2.30 GB after hardlink
deduplication), and Turbo cache (3.26 GB). Test PDFs, screenshots, videos,
generated fixtures and test results used about 152 MB before profiles.

The current reusable checkout includes active toolchain reuse, compilation
caches, the two verified installers and the retained evidence. A 13–14 GB
unique-byte core footprint is an estimate from the retained source,
dependencies, usable native build, frontends, installers and quarantine,
with test evidence. The full 10–15 GB target was not reached with all
available caches kept. Controllable test and development data stayed
under the scoped E-drive checkout. No development tools were installed
on C: or D:. Windows owns normal OS logging and registration.

## Form benchmark

The synthetic browser benchmark covers 1, 100 and 1,000 pages, dense and
distributed fields, renderer CPU throttling, saving, reopening and cleanup.
Run `pnpm exec playwright test --config playwright.benchmark.config.ts forms.benchmark.ts`
after building the frontends. Renderer heap measures JavaScript heap.
Use the measured runtime and methodology when comparing to DEV-12B.
The host was Windows 10 Pro x64 build 19045 with an AMD Ryzen 7 4800H
(8 cores, 16 threads) and 42,812,522,496 bytes of system RAM. CPU throttling
was applied to Chromium's renderer. Physical low-memory devices remain
separate from these samples.

The first pass reported 35.7–47.1 ms first-frame p95 without throttling
and 159.8–206.3 ms at 4× CPU throttling. Delaying the panel layout from
the initial disclosure-button update keeps selection feedback responsive
while the visible field layer and tool panel mount. The final samples
report that feedback and the separate full inspector open time.

| Pages / fields | CPU throttle | Open / edit / save / reopen (ms) | Disclosure p95 (ms) | Panel ready (ms) | CPU (s) | JS heap / working set (MiB) | PDF bytes |
| -------------- | ------------ | -------------------------------- | ------------------- | ---------------- | ------- | --------------------------- | --------- |
| 1 / 100        | 1×           | 1,093 / 108 / 1,212 / 919        | 78.7                | 175              | 5.02    | 13.8 / 400.6                | 44,099    |
| 1 / 100        | 4×           | 1,467 / 531 / 1,688 / 2,363      | 35.1                | 716              | 8.25    | 12.1 / 433.3                | 44,099    |
| 100 / 100      | 1×           | 907 / 70 / 891 / 957             | 47.4                | 63               | 3.79    | 25.4 / 467.7                | 45,382    |
| 100 / 100      | 4×           | 2,239 / 423 / 1,466 / 2,791      | 40.6                | 734              | 8.98    | 19.8 / 466.2                | 45,382    |
| 1,000 / 1,000  | 1×           | 1,426 / 54 / 1,662 / 1,486       | 40.5                | 63               | 4.91    | 21.0 / 530.3                | 428,024   |
| 1,000 / 1,000  | 4×           | 1,895 / 290 / 1,928 / 1,988      | 27.3                | 314              | 9.55    | 29.3 / 544.7                | 428,024   |

The script records 12 toggles per sample. CPU is a browser process-time
delta, and working set is the sum across the measured Chromium processes.
This includes shared pages and is separate from renderer JS heap. The
normal-rate p95 remains above DEV-12B's 21.6 ms reference. The 4×
disclosure samples were below its 67.3 ms reference. The workloads differ.
The distributed cases mounted three fields and three canvases. A dense
one-page case mounted 100 fields with one canvas. Closing each document
released the remaining worker, canvas and observed page Blob URLs.

A separate test imported 1,000 values in 203 ms, reset them in 117 ms
and undid the reset. Flattening and saving took 3,289 ms. The 998,905-byte
output retained all 1,000 pages with zero active fields and passed qpdf.

At 2× device scale, the 390×844 form fixture had a 495.2 px closed
workspace and 267.3 px with the bottom panel open. The 683×384 form
workspace retained 201.4 px using a side panel. At 1366×768, the same
fixture measured 484.2 px with the panel open or closed. The original
DEV-12B 511 px desktop figure was observed under a different workflow.
Screenshots and all six viewport measurements are in the scoped test
output. The ordinary viewer workspace tests remain in the full gate.
