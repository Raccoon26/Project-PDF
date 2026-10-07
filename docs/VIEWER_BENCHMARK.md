# DEV-01 measured viewer baseline

Executed 2026-10-07 20:12 JST with `pnpm build && pnpm bench:viewer` on the DEV-01 source
checkpoint (see Git log; no timing claim is inferred from unit tests). Chromium 151.0.7922.173,
Linux, AMD EPYC 7763 64-Core Processor, 5 allocated CPUs, approximately 33 GiB host RAM,
1280×720 viewport/DPR 1. The renderer was PDF.js 6.4.299. All benchmark assertions passed.
Raw aggregate measurements and the fixture hashes/sizes are in `benchmarks/dev-01-baseline.json`.

| Pages | Ready after metadata (ms) | First page (ms) | Next page (ms) | Jump to last (ms) | Zoom (ms) | Canvases at sample |
| ----- | ------------------------- | --------------- | -------------- | ----------------- | --------- | ------------------ |
| 1     | 305.5                     | 344.1           | —              | 30.8              | 81.7      | 2                  |
| 100   | 227.8                     | 253.6           | 67.2           | 139.9             | 202.1     | 9                  |
| 500   | 206.3                     | 260.5           | 40.2           | 80.4              | 280.6     | 9                  |
| 1000  | 338.8                     | 382.3           | 43.5           | 179.4             | 162.4     | 9                  |

The first sample includes lazy engine loading; later documents reuse the module but own new Workers.
Each row is one run, not a median or cross-device SLA. Ready/first/navigation/zoom timings include
browser automation and observation overhead. Canvas counts are snapshots, not a measured peak.
The stress suite separately asserts the 10-page/14-thumbnail DOM and 12,336,000-pixel combined ceiling.
First-page wait after metadata readiness was 25.8–54.2ms; thumbnail wait after page readiness was
3.2–26.1ms. These are observed waits, not isolated parser/raster kernel timing.

12 repeated small/mixed-size-count open/close cycles retained zero canvases and zero document Workers
after every close. Main JS heap after explicit GC went from 5,117,672 to 5,368,028 bytes (about 245 KiB
warmup growth); no document-sized monotonic accumulation was observed. Peak simultaneous document
Worker count was 1. Heap measurements exclude Worker/native/GPU allocations and do not prove total
process memory is constant. The 16ms UI heartbeat had p95 28.7ms / max 108.2ms, including test/GC work.
There was no indefinite UI stall; further rendering/off-thread work remains relevant for heavy scans.

Reproduce with a built app and `pnpm bench:viewer`; it writes a fresh ignored `test-results` report.
Normal CI runs deterministic correctness/stress bounds, not machine-sensitive timing thresholds.
The corpus is deliberately lightweight (synthetic text/vector pages), not a GB-scale/scanned corpus.
Do not generalize these values to low-memory phones, complex fonts/images, Windows/macOS or native
Rust engines. Keep this baseline when adding representative heavy-file profiles in later DEVs.
