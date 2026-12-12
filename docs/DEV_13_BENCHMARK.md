# DEV-13 performance and storage

## Recovery rail performance

Five independent runs per build used the unchanged DEV-12B interaction
benchmark, 1366 × 768 and the same 100-page fixture in Chromium
153.0.8010.12. The comparison Web bundle came from the DEV-12B delivery
cache `3b6c33e4278d92aa` identified in `dev12b-delivery-check-all.log`.
The host used its balanced power plan. Thermal measurements are unavailable.

Values are median / p95 / population variance / maximum in ms (variance
in ms²). First selected frame and fitted viewport have 60 samples per
build and CPU setting. Legacy two-frame timing has 100.

| Workload             | CPU throttle | DEV-12B rerun                     | DEV-13 recovery                 |
| -------------------- | ------------ | --------------------------------- | ------------------------------- |
| First selected frame | 1×           | 30.0 / 39.8 / 49.3 / 45.1         | 16.1 / 25.4 / 16.7 / 30.0       |
| First selected frame | 4×           | 98.3 / 223.6 / 2958.8 / 341.9     | 63.7 / 83.4 / 182.6 / 104.9     |
| Two-frame toggle     | 1×           | 33.3 / 49.9 / 125.1 / 97.6        | 33.2 / 34.4 / 25.7 / 39.2       |
| Two-frame toggle     | 4×           | 96.4 / 224.4 / 4034.1 / 457.9     | 49.8 / 109.1 / 776.0 / 235.5    |
| Fit completion       | 1×           | 128.3 / 149.5 / 364.7 / 176.2     | 92.6 / 121.6 / 164.0 / 136.3    |
| Fit completion       | 4×           | 600.6 / 1010.7 / 40073.6 / 1379.0 | 246.9 / 401.1 / 10260.6 / 813.3 |

Recovery first-selected-frame p95 per run was 30.0, 19.7, 27.7, 18.6
and 17.3 ms normally, and 104.9, 88.9, 66.9, 83.3 and 76.1 ms at 4×.
The normal result meets 50 ms. The remeasured DEV-12B baseline shows a
slower tail than its historical 21.6 and 67.3 ms. Run order and host load
remain sources of variation. The current 4× p95 still exceeds the 67.3 ms
historical reference. Raw samples are in `.dev/test-output/dev13r-interaction-*`.

## Recovery form performance

The first repeated runs below cover production Web opens and saves.
The disclosure p95 pools 36 samples for each document size and rate.
Times are in ms. CPU is the browser process-time delta, and RAM is the
combined process working set. Open, save, reopen, CPU and RAM are medians.

| Pages / fields | Rate | Open / save / reopen  | Form disclosure p95 | CPU (s) | RAM (MiB) | Output bytes |
| -------------- | ---- | --------------------- | ------------------- | ------- | --------- | ------------ |
| 1 / 100        | 1×   | 922 / 751 / 405       | 39.4                | 3.1     | 416.3     | 44,102       |
| 1 / 100        | 4×   | 1,270 / 1,254 / 1,723 | 30.2                | 7.5     | 436.2     | 44,102       |
| 100 / 100      | 1×   | 935 / 599 / 931       | 39.4                | 3.1     | 459.7     | 45,382       |
| 100 / 100      | 4×   | 1,503 / 850 / 1,329   | 55.2                | 7.1     | 471.1     | 45,382       |
| 1,000 / 1,000  | 1×   | 1,516 / 1,794 / 1,475 | 45.0                | 5.7     | 530.1     | 428,024      |
| 1,000 / 1,000  | 4×   | 2,462 / 2,107 / 2,693 | 42.6                | 10.6    | 544.9     | 428,024      |

This form disclosure waits for editable inspection. The legacy rail test
waits for visible canvas and thumbnail work before measuring. Disclosure
uses the first frame with the expanded state, while inspector layout and
visible inputs are measured as a separate completion. Many runs show more
renderer CPU time at 4× despite shorter disclosure samples for a subset
of documents. Frame phase and pending work affect the two results.

Two successful structural runs cover a real 1,000-page, 1,000-field
reorder with a pending CJK change. Median normal open, save and reopen
were 1,809, 2,357 and 2,233 ms. At 4× these were 1,500, 2,698 and
3,329 ms. Browser CPU and working set were 7.0 s and 474.2 MiB normally,
and 12.2 s and 483.5 MiB at 4×. The output is 428,261 bytes. QPDF and
byte-level inspection verified all field and page references. Workers
and canvases returned to zero after close. A first 4× reopen exceeded
the probe's default 5 s readiness wait. Its PDF output passed the independent
checks. The recovery probe now explicitly closes the current document
and uses the existing 40 s form readiness timeout during reopen.

Two exact-source runs reversed the CPU order for ordinary form opens.
The pooled normal-rate disclosure p95 at 1, 100 and 1,000 pages was
30.2, 29.5 and 34.2 ms, with 24 samples per case. The 4× values were
30.6, 22.6 and 22.8 ms. Canvas counts at the start of the reversed runs
were 1, 3 and 3 at both rates. The separate dense-document phase probe
waits for field layout between interactions. In that probe, event
delivery, the DOM commit, the first selected frame and visible input
layout p95 were 0.2, 1.1, 25.9 and 57.4 ms at 1×. At 4× they were
0.7, 2.7, 111.0 and 277.5 ms. Each rate had 24 samples. The observer
recorded zero and 15 long tasks respectively. Reversing the sample
order retained the rapid-toggle inversion for two workloads. Waiting
for the actual panel between toggles exposed the slower frame and
layout work under throttling. DOM acknowledgement stayed fast at both
rates. The legacy rail metric above uses its unchanged two-frame
protocol. The diagnostic remains separate from that metric.

Recovery reuses the validated field index while applying a pending form
plan. It still validates widget ownership after editing and again after
reparsing the output. In the two final structural runs, save and reopen
medians were 1,990 and 908 ms at 1×, and 2,227 and 1,638 ms at 4×.
Save p95 and maximum were 2,018 and 2,240 ms respectively, with save
variance 792.9 and 157.0 ms². The initial structural open stays at 1×
for both cases. Throttling applies to the edit, reorder, save and reopen.
Browser CPU was 5.3 s and 9.6 s, and working set was 483.7 and
483.3 MiB. Output stayed at 428,261 bytes. The ordinary 1,000-field
1× save median was 1,592 ms, with 542.2 MiB working set and 4.3 s
of browser CPU. Closed documents returned to zero workers and canvases.
The ordinary form probe also returned to zero tracked Blob URLs.
Raw evidence is in `.dev/test-output/dev13r-forms-final` and
`.dev/test-output/dev13r-form-frames`.

## Recovery storage

Logical project storage started at 20,887,480,648 bytes. Before cleaning,
the detailed inventory measured 21,220,414,087 logical bytes and
18,046,752,378 unique logical bytes. The Turbo cleanup removed 161 old
reproducible archives and 322 matching metadata files, totaling
510,547,659 logical bytes. The scoped command measured an increase of
865,533,952 free volume bytes while other test processes were active.
This volume delta includes concurrent filesystem activity.
The restored comparison bundle and its two expanded TAR scratch files
accounted for an additional 166,803,474 removed bytes. The compact
historical cache archive and comparison reports are retained. Combined
recovery cleanup removed 677,351,133 logical bytes. Rebuilding the Web
and Desktop frontends and running the Windows native build after cache
cleanup succeeded.
The end-of-validation inventory recorded 20,995,227,120 logical bytes
and 17,821,565,411 bytes after internal hardlink deduplication. Development
and test writes used the project-scoped E: paths. The previous policy
block on legacy profile and build-folder cleanup still applies to those
specific paths. Controllable project output stayed in the checkout, and
the host retained its usual Windows-managed records.
The earlier Cargo cleanup was retained, along with checked installers,
the quarantined download, source and test evidence. VM storage remains zero.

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
