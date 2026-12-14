# DEV-16 benchmark

DEV-15 and its HiDPI follow-up provide the reference for existing viewer
interaction. The reference first-selection p95 was 21.6 ms normally and
79.2 ms under 4× CPU throttling. The DEV-16 target is 50 ms at normal CPU.
The benchmark keeps thumbnail, layout settlement and first frame samples
in their original categories. Encryption has its own timed workflow.

## Viewer interaction

The DEV-15 protocol used the same 100-page PDF, Chromium 153.0.8010.12 and
1366×768 viewport. Five DEV-16 runs supplied the following results. Each
timing cell is median / p95 / population variance / maximum in ms and ms².

| Metric                | CPU rate | Samples | DEV-15 p95 ms | DEV-16                             |
| --------------------- | -------: | ------: | ------------: | ---------------------------------- |
| First selection frame |       1× |      60 |         21.60 | 16.05 / 26.67 / 23.76 / 37.40      |
| First selection frame |       4× |      60 |         79.20 | 61.35 / 83.37 / 555.25 / 220.00    |
| Two-frame response    |       1× |     100 |         35.00 | 33.10 / 34.91 / 26.35 / 35.30      |
| Two-frame response    |       4× |     100 |        165.90 | 52.10 / 160.59 / 1691.00 / 212.20  |
| Fitted layout         |       1× |      60 |        122.80 | 95.95 / 115.86 / 216.13 / 168.30   |
| Fitted layout         |       4× |      60 |        319.50 | 237.85 / 337.31 / 2503.75 / 461.60 |
| Scroll interval       |       1× |     300 |         18.10 | 16.85 / 18.00 / 1.27 / 20.40       |
| Scroll interval       |       4× |     300 |         49.60 | 17.50 / 47.04 / 97.06 / 63.80      |

Normal first-frame latency passed the 50 ms p95 gate. The throttled
tail and fitted-layout time remain follow-up performance items. The security
worker runs only in its own workspace. These interaction figures measure the
existing viewer, while the round trips below measure actual security work.

Alternating Security passwords and metadata on the same 100-page input gave
first-selected-frame p95 of 18.1 ms normally and 75.2 ms at 4× CPU. Each rate
had 20 samples. The security controls exposed their selected state before any
PDF processing was requested. Raw samples are in `.dev/logs/dev16-security-feedback.json`.

## Security round trips

Windows 10 Pro x64, Ryzen 7 4800H, approximately 40 GiB visible RAM and Chromium
153.0.8010.12. Timings include browser control dispatch and result detection.
Working set is the total Chromium process working set sampled after successful
decryption and excludes the test runner. CPU is across all stages of the round
trip. Results for the three page-count fixtures are medians of three runs.
The attachment fixtures each have one sample.

| Pages / attachment | Input → encrypted bytes | Inspect ms | Encrypt ms | Owner auth ms | Decrypt ms | CPU s | Browser MiB |
| ------------------ | ----------------------: | ---------: | ---------: | ------------: | ---------: | ----: | ----------: |
| 1                  |             583 → 1,833 |        212 |        373 |           261 |        230 |  1.71 |       297.2 |
| 100                |          1,798 → 14,118 |        228 |        422 |           252 |        262 |  2.08 |       340.1 |
| 1,000              |        13,376 → 127,532 |        229 |        528 |           365 |        345 |  2.86 |       354.6 |
| 1 / 1 MiB          |   1,049,734 → 1,051,416 |        353 |        460 |           363 |        291 |  2.34 |       403.2 |
| 100 / 10 MiB       | 10,491,082 → 10,503,775 |      1,517 |        900 |           883 |        635 |  6.07 |       566.9 |

All 11 round trips returned to zero security Workers and zero live download
Blob URLs. Peak security Worker count was one. The security workspace makes
zero page canvases. Browser instrumentation found zero external requests.
Output disables object streams to simplify PDF graph verification. This
increases the size of the highly compressible blank-page fixtures. The
10 MiB case adds approximately 13 kB. The 50, 100 and 250 MiB cases were
rejected before the browser fetched the security runtime. The security round
trip measurements therefore cover inputs up to 10,491,082 bytes.

The native Windows run with two synthetic pages processed 349,762 bytes and
saved 350,808 encrypted bytes. Encryption took 1.57 s including the native
Save As dialog and automation. Owner-password rotation took 1.64 s and
decryption took 1.62 s with their Save As dialogs. Raw observations are in
`.dev/test-output/playwright/dev16-benchmark` and `.dev/logs/dev16-native-security-exact.log`.

## Storage

The project started at 21,759,866,341 logical bytes and 18,582,103,997 after
internal hardlink deduplication. Git-tracked content occupied 52,042,534
logical bytes. The inventory reports filesystem size excluding cluster
slack separately and keeps VM storage separate. The initial measurement
is `.dev/logs/dev16-storage-start.json`.

The standard session cleanup preview found zero eligible directories. The
execution policy blocked recursive cleanup for `.dev/build/dev14-dev13r-comparison`
(55,569,092 bytes) and `.dev/downloads/dev16-engine-review` (3,057,051 bytes). The verified
baseline sources and retained evidence allow later cleanup through permitted
project administration. Two individual, superseded diagnostic scripts were
removed normally, freeing 3,547 logical bytes and increasing the immediate
E: free-space reading by 4,096 bytes. The measurement is in
`.dev/logs/dev16-disposable-files-cleanup.json`.

The independent Poppler rendering comparison matched both pages byte for
byte. Two duplicate rendered PNGs totaling 95,444 logical bytes were removed.
The corresponding original pair and recorded SHA-256 proof were retained.
E: had other build writes during that cleanup snapshot. The data and raw
free-space reading are in `.dev/logs/dev16-raster-cleanup.json`.

After validation, six superseded native test PDFs totaling 2,100,566 logical
bytes were removed. The latest complete native PDF evidence and the earlier
run report were retained. The immediate volume free-space reading increased
by 2,486,272 bytes for that cleanup. Across all three cleanup operations,
the logical data removed was 2,199,557 bytes. See `.dev/logs/dev16-native-cleanup.json`.

The highest observed logical total was 22,221,803,952 bytes. The closing
inventory measured 22,176,051,284 logical bytes and 18,995,045,437 unique
logical bytes after hardlink deduplication. The reported filesystem size
excluding cluster slack was 18,995,045,437 bytes. VM storage was zero.
The E: volume reported 2,521,251,811,328 free bytes at this snapshot. The
remaining major groups include 5.06 GB of downloads, 3.68 GB of Turbo cache,
4.53 GB of Rust/Tauri outputs and increments, 2.72 GB of Node dependencies
and 0.65 GB of verified installers. The detailed breakdown is in
`.dev/logs/dev16-storage-final.json`.

For manual cleanup, use the project root and resolved paths above. Close
related build servers and inspect for reparse points first. Retain the DEV-14
metrics, the package lockfile and the build checksums before removing the
reproducible directories with an approved file-management workflow. Verified
release installers, source, Rust caches and distinct test results are retained.
