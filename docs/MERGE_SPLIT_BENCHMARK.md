# DEV-03 Merge / Split benchmark

Executed 2026-10-09 JST on the workflow slice above 279cd53, subsequently checkpointed as 957def2.
Later UX/validation/docs fixes did not change the measured serializer/ZIP workload. No repeat was needed.
Runner: `pnpm fixtures:generate && pnpm exec playwright test --config playwright.benchmark.config.ts composition.benchmark.ts`.
Result: PASS. Raw aggregate evidence: `benchmarks/dev-03-composition.json` (host/browser metadata included).
No customer document or PDF binary is included in this report.

| Merge sources / pages | Intake ready | Preview ready | Reorder → next frame | Validated download handoff |
| --------------------- | -----------: | ------------: | -------------------: | -------------------------: |
| 2 / 100               |     244.7 ms |      455.7 ms |               4.2 ms |                   201.6 ms |
| 10 / 500              |     858.1 ms |      861.1 ms |               5.5 ms |                   513.4 ms |
| 50 / 1,000            |   2,374.1 ms |    2,377.5 ms |              16.4 ms |                   909.8 ms |

| Split pages | Intake / preview |       Every 10 pages | Two custom ranges |        One file per page |
| ----------- | ---------------: | -------------------: | ----------------: | -----------------------: |
| 100         | 121.1 / 318.3 ms |  177.8 ms (10 files) |          164.6 ms |     454.6 ms (100 files) |
| 500         | 125.7 / 349.2 ms |  440.9 ms (50 files) |          479.5 ms |   1,399.6 ms (500 files) |
| 1,000       | 225.5 / 417.6 ms | 699.3 ms (100 files) |          883.4 ms | 2,785.1 ms (1,000 files) |

Each output was independently read from the ZIP with Python's CRC-checking ZIP implementation, then
reopened with pdf-lib and its expected page count checked. Runtime validation checks exact source stream
hash/count/geometry/rotation for every generated output. Separate integration tests use PDF.js for exact
text/order/link/outline/label mapping; these benchmark count assertions alone are not that proof.

Page rows stayed at ≤12 and output rows at ≤20. After every workspace clear, canvas count and live
Playwright Worker count were zero. Main-thread post-GC heap after clear ranged from ~4.4 to ~5.0 MB;
active heap was ~4.5–5.2 MB. Peak sum of Chromium-process RSS samples was 736,317,440 bytes (~702 MiB).
RSS includes browser/renderer/Workers/GPU and double-counts shared mappings; it is not private allocation
or a per-document figure. Main JS heap excludes Worker/native/GPU memory. Sampling was every 100 ms.

One run, synthetic lightweight text/vector PDFs, a capable Linux cloud runner. This is not scanned PDF,
GB, low-memory mobile, Windows/macOS or long-term leak certification. Timing ends at validated download
handoff and does not include the browser-controlled disk destination. Limits remain in force; do not
remove them based on these numbers. Repeat only after relevant implementation/performance changes.
