# DEV-02 page-management benchmark

Measured 2026-10-08 JST with `pnpm bench:all` against production static assets. Both suites PASS.

Linux, Intel Xeon Platinum 8573C, 5 exposed CPUs, ~33.3 GiB reported host RAM; Chromium 151.0.7922.173.
Single local run of synthetic lightweight PDFs, with cold first load and later warmed assets.
No cross-machine speed guarantee. A concurrent diagnostic Desktop run may affect timing.

| Pages | First visible page | Editing ready | Export/download | Output bytes | Main heap after close |
| ----- | ------------------ | ------------- | --------------- | ------------ | --------------------- |
| 100   | 1097.1 ms          | 1111.4 ms     | 450.4 ms        | 39677        | 4.74 MiB              |
| 500   | 331.4 ms           | 449.1 ms      | 703.4 ms        | 196385       | 4.93 MiB              |
| 1000  | 844.1 ms           | 851.7 ms      | 1132.4 ms       | 392755       | 5.09 MiB              |

At 1,000 pages, click-to-next-animation-frame timings: Select all 2.3 ms, Rotate right 15.9 ms, Undo 8.6 ms, Redo 9.0 ms, Clear selection 3.9 ms.
These include React/UI scheduling, not only domain execution. Reorder correctness and long-drag
autoscroll are covered by browser tests; this benchmark does not isolate drag/reorder latency.

Main-thread 16 ms heartbeat: p95 26.7 ms, maximum 83.8 ms.
Peak sampled browser process RSS sum: 697.7 MiB.
The RSS sum includes browser/renderer/Worker/GPU processes and double-counts shared mappings;
100 ms polling may miss shorter peaks. It is not private memory or per-document allocation.
Main JS heap excludes Worker/native/GPU memory. Worker count and canvas count reach zero on every close.
Across active documents the tests enforce at most 10 page surfaces and 14 thumbnail elements.
All exported 100/500/1000-page files reparse with the expected count and 90-degree rotation.

## Viewer regression

The separate final viewer benchmark displayed 1,000 lightweight pages first at 883.3 ms.
DEV-01 baseline numbers remain historical, not a directly controlled A/B comparison: DEV-02 also
inspects edit capability, and runner/cache load differs. Bounded DOM/pixels, zoom/navigation,
heartbeat and Worker cleanup continue to pass. No page was eagerly rendered solely for export.

## Reproduce and limitations

`pnpm bench:all` runs both real browser suites; `pnpm bench:pages` / `pnpm bench:viewer` select one.
Reports initially appear in ignored `test-results/` (later Playwright runs clear that directory).
Reviewed aggregate evidence and synthetic fixture hashes are retained alongside this document:
`benchmarks/dev-02-page-management.json`, `dev-02-viewer.json`, `dev-02-fixtures.json`.

The current adapter parses the entire source inside its Worker. Editing input is limited to 64 MiB,
output to 128 MiB, pages to 20,000, Worker lifetime to 120 seconds. Viewer cap stays 512 MiB.
These conservative safety limits are not validated scan-heavy/GB capacity claims. Parsed graphs
can be much larger than compressed bytes. Native streaming/Rust engines and heavier-document
recommendations remain future work; no fake Desktop download URL is provided.
