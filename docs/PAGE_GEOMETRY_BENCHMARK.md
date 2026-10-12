# DEV-04 page geometry benchmark

One actual local Chromium 154 run on 2026-10-11 JST, Linux x86_64, Intel Xeon Platinum 8573C,
5 reported CPUs / 35.7 GB host memory. Raw measurements: `benchmarks/dev-04-geometry.json`.
Synthetic lightweight pages with vector rectangles and text; this is not a scanned/GB or Windows capacity claim.

| Pages | Geometry ready | Crop apply | Resize apply | Export/download | Reopen/render/inspection |
| ----- | -------------: | ---------: | -----------: | --------------: | -----------------------: |
| 100   |         589 ms |     122 ms |        90 ms |          344 ms |                 1,314 ms |
| 500   |         586 ms |      97 ms |        80 ms |          969 ms |                 1,331 ms |
| 1,000 |         861 ms |      99 ms |        97 ms |        1,857 ms |                   888 ms |

The built UI selects all pages, applies a 10-point top Crop then A4 Fit Resize, exports real PDF bytes,
reparses count/size, reopens in the Viewer and closes. Timings include Playwright transport and frame
observation; Crop/Resize columns measure Apply-through-dialog-close, not an isolated matrix microbenchmark.
Plans are also recomputed for immediate dialog validation before Apply. Export includes Worker parsing,
source consistency, vector wrappers, output hashing/reparse and browser download handoff. It scales with
page count; serialization is not streaming and must not be described as zero-copy or constant-memory.

Heartbeat p95 30.7 ms / maximum 77.3 ms. DOM remains at most 10 page containers / 14 thumbnails.
Every close asserts zero canvases and zero Workers. Post-GC main heap: 5.26 / 5.62 / 5.99 MB after close;
active main heap: 5.45 / 6.28 / 7.16 MB. This short sequence does not prove absence of all leaks; no retained
Worker/canvas accumulation or severe interaction stall was observed. Main heap excludes Worker/native/GPU.
Sampled process RSS sum peaked at 699.6 MB, including browser/renderer/Worker/GPU and double-counting shared
mappings. It is not a precise private-memory limit. Existing bounded queues, page/pixel/history caps,
64 MiB mutation input and 128 MiB output limits remain unchanged.

Run after build and fixture generation:
`pnpm exec playwright test --config playwright.benchmark.config.ts geometry.benchmark.ts`.
Resize export cancellation is separately exercised in Browser E2E: no download, dirty plan retained,
export Worker terminated, then all Workers/canvases released on discard/close. Native Save As cancellation
and private output cleanup are covered by real offline GUI and existing Rust tests.
