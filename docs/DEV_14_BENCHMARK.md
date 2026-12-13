# DEV-14 benchmarks and storage

The starting checkout used 20,995,595,298 logical bytes, with zero VM data.
The previous inventory reported 17,821,914,392 unique logical bytes after
internal hardlink deduplication. Current measurements and raw samples use
ignored `.dev` directories in the E: checkout. Use the existing browser,
PDF validators and Cargo cache. Review reproducible temporary outputs and
preserve baseline evidence, installers, source and Git history.

The same 100-page interaction benchmark measures the first selected frame,
the legacy two-frame response and fitted panel completion independently.
The comparison Web build comes from the DEV-13R delivery cache
`4eb233fcf7ebc554`. Both builds used Chromium 153.0.8010.12, 1366 × 768,
the same fixture and the same Windows 10 Ryzen 7 4800H host with 39.9 GiB
of physical RAM. Five runs per build yield 60 samples for selected and fitted
frames and 100 samples for the legacy measurement per CPU rate.

Timing cells show median / p95 / population variance / maximum, in ms
with variance in ms².

| Workload             | CPU rate | DEV-13R rerun                       | DEV-14                              |
| -------------------- | -------- | ----------------------------------- | ----------------------------------- |
| First selected frame | 1×       | 15.95 / 21.50 / 11.73 / 25.20       | 15.45 / 19.00 / 7.33 / 21.10        |
| First selected frame | 4×       | 66.25 / 84.50 / 463.13 / 184.20     | 61.75 / 76.00 / 129.36 / 88.40      |
| Legacy two frames    | 1×       | 33.05 / 35.10 / 16.03 / 38.40       | 33.10 / 34.90 / 18.15 / 36.60       |
| Legacy two frames    | 4×       | 59.25 / 101.10 / 395.86 / 138.70    | 54.15 / 144.90 / 1,120.00 / 216.30  |
| Fit completion       | 1×       | 95.05 / 111.60 / 209.57 / 174.50    | 90.50 / 104.70 / 86.35 / 117.60     |
| Fit completion       | 4×       | 258.85 / 379.50 / 2,628.08 / 472.50 | 240.05 / 302.90 / 1,341.44 / 415.10 |

The 1× first-frame result meets 50 ms. The 4× first selected frame and
fitted layout improved, while the 4× legacy two-frame tail widened.
The five 4× legacy per-run p95 values ranged from 64.0 to 115.8 ms in the
baseline and 64.8 to 168.5 ms in DEV-14. Long-task counts during the
combined probe ranged from 11 to 31 and 3 to 18, respectively. The
benchmark observes frame intervals and long tasks without attributing
each tail sample to a specific worker or render phase. The ordinary
50 ms feedback gate passes. The legacy throttled tail remains a limit.
All raw runs and the full aggregation are in `.dev/test-output/dev14-benchmarks`.

## Form performance

Two independent runs per build and rate used identical generated PDFs.
The first cases have 100 fields. The 1,000-page cases have 1,000 fields.
CPU is the summed process-time delta. Working set is the sampled browser
process total. Times are medians, and form disclosure p95 pools 24
samples per case and rate.

| Pages / rate | DEV-14 open / save / reopen (ms) | Form disclosure p95 (ms) | CPU (s) | Working set (MiB) | Output bytes |
| ------------ | -------------------------------- | ------------------------ | ------- | ----------------- | ------------ |
| 1 / 1×       | 949 / 646 / 890                  | 37.5                     | 3.18    | 424.33            | ≈44,108      |
| 1 / 4×       | 1,313 / 871 / 1,663              | 28.7                     | 6.17    | 446.45            | ≈44,108      |
| 100 / 1×     | 917 / 590 / 919                  | 43.0                     | 3.24    | 479.24            | 45,382       |
| 100 / 4×     | 1,371 / 805 / 1,517              | 34.5                     | 6.18    | 479.44            | 45,382       |
| 1,000 / 1×   | 1,453 / 1,610 / 1,497            | 35.8                     | 4.81    | 542.63            | ≈428,025     |
| 1,000 / 4×   | 2,459 / 1,709 / 2,246            | 26.4                     | 9.67    | 560.88            | ≈428,025     |

At 1,000 pages, the DEV-13R rerun saved in 1,559 ms at 1× and 1,705 ms
at 4×. DEV-14 increased the sampled working set from 537.45 to 542.63 MiB
at 1× and from 558.65 to 560.88 MiB at 4×. Browser CPU changed from
4.53 to 4.81 s and from 9.15 to 9.67 s respectively. The protected
reorder and save took 2,017 / 2,318 ms in DEV-13R and 2,028 / 2,428 ms
in DEV-14 at 1× / 4×. Its output remained 428,261 bytes. Reopening the
reordered output took 912 / 1,983 ms in DEV-13R and 1,177 / 2,300 ms in
DEV-14. The small sample and higher reopen time remain documented.

In two additional runs, three successive copies of a 1,000-page form
became editable in 100–120 ms each. Editing each copy took 68–104 ms
through the browser harness. Saving 1,003 pages and fields took 1,987
and 1,990 ms with a 430,869-byte output and a roughly 480 MiB combined
working set. QPDF and raw field values confirmed independent copies.
Both builds passed the 1,000-field import, reset and flatten test. Close
returned tracked Workers, canvases and Blob URLs to zero in the form
lifecycle probes. The ordinary form benchmarks recorded zero external
HTTP requests.

## Cleanup evidence

The documented session cleaner removed 11 completed temporary sessions
and 53,229,293 logical bytes. The focused recursive cleanup of
`.dev/build/dev14-dev13r-comparison` (55,569,092 bytes) was rejected by
the command execution policy. The comparison artifact remains on E:.
Source, verified PDFs, the compressed comparison input and reusable
caches remain available. The pnpm store resolves to
`.dev/cache/pnpm-store/v11`. Cargo targets, browser profiles and outputs
also stay in the scoped E: checkout.

The local acceptance inventory measured 21,365,798,707 logical bytes and
18,188,242,699 bytes after internal hardlink deduplication. This was the
highest snapshot during local acceptance, compared with 20,995,595,298 bytes
at the start. VM storage was zero. E: reported 2,532,850,352,128 free bytes,
2,397,360,128 fewer than the preceding DEV delivery snapshot. This volume
change includes other filesystem activity. The session cleaner recorded
logical removal size and did not take separate volume snapshots immediately
before and after its run.
