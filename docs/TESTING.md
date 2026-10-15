# Testing and fixture policy

| Level        | DEV-00 evidence / command                                                    | Future responsibility                                               |
| ------------ | ---------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Unit         | `pnpm test`: budgets, cancellation, i18n, SEO, provider failure handling     | Every use case and engine adapter                                   |
| Integration  | Offline service failure + local job checks                                   | Worker/native I/O, save recovery, IPC schemas                       |
| Component/UI | Shared shell language switching and preference persistence                   | Accessible tools, keyboard/focus, errors                            |
| Regression   | Browser static locale/CSP/SEO/offline frontend checks                        | Named tests for every fixed PDF defect                              |
| Performance  | `pnpm test:bench`: policy overhead only                                      | Throughput, first page, peak RSS/heap, UI delay, cancel latency     |
| Large-file   | Corpus structure/policy; no PDF implementation to benchmark yet              | Reproducible GB/thousands-page/batch/folder profiles                |
| Security     | Dependency boundaries, strict native CSP/empty permissions, JSON-LD escaping | Malformed/decompression bombs, file paths, ad isolation, signatures |
| Native       | `pnpm check:rust`: real Tauri and Rust domain                                | Windows/macOS runtime, installer and update tests                   |

`pnpm check` runs format, lint/boundaries, all package/root typechecks, Vitest and both static builds.
`pnpm check:all` additionally runs Rust gates and Playwright. Browser dependencies:
`pnpm exec playwright install chromium` (CI: `--with-deps`). An existing Chromium can be selected
with `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`; that is an alternative browser version and must be recorded.
Playwright's test servers serve built outputs with actual generated security headers. They stop
automatically after tests. No external services/keys or customer files are needed.

Never replace meaningful checks with empty suites, change assertions to conceal failure or merge
failing work as DONE. Distinguish Desktop frontend offline behavior from native GUI/package testing.
A successful Cargo check is compilation evidence, not proof of rendered native UX or PDF operations.

## Fixtures

`tests/fixtures/manifest.example.json` describes future cases. DEV-00 deliberately has no fake
PDF fixture corpus. Add small synthetic or redistributable licensed documents (normally <100 KiB;
review any file >1 MiB). Record provenance, license, SHA-256, generator/version, features covered
and expected outcomes. Never commit private/customer documents, unredacted filenames or real secrets.

Large files/corpora live outside Git. Use deterministic generators or immutable external assets
with SHA-256 verification and an explicit download command. Ordinary tests must not silently fetch
a corpus. A separate benchmark job may retrieve it, verify hashes, enforce time/disk/memory quotas
and publish aggregate results without documents. Git LFS requires explicit justification, not a default.
Malformed/resource-exhaustion cases run in bounded isolated processes. Cleanup only owned temp data.

## Future benchmark reports

Record commit, engine/toolchain, OS/CPU/RAM/GPU, fixture hash and size/page count, concurrency,
limits, cold/warm cache, repetitions, median/p95, peak memory and cancellation latency. Compare
stable dedicated runners; CI timing variation is not a performance promise. Large-file benchmark
execution remains pending until actual engines and fixtures exist.

## DEV-01 implemented tests

The earlier table records DEV-00 history. DEV-01 adds actual Worker PDF workflows and malformed,
password, mixed-size, multilingual and lightweight 1/12/100/500/1000-page fixtures. `pnpm test:e2e`
generates its corpus automatically; see `tests/fixtures/README.md`. New unit tests cover scheduler
ordering/bounds, cancellation slots, layout/input/zoom, source ownership, password/reset, watchdog,
safe error mapping and StrictMode canvas cleanup. Security assertions now expect narrow read-only
native grants instead of DEV-00's empty capabilities; executable CSP restrictions are preserved.

`pnpm bench:viewer` runs a real Chromium benchmark separately from CI's ordinary correctness gate.
It writes `test-results/viewer-benchmark.json`; see `docs/VIEWER_BENCHMARK.md` for measured scope.
`tests/native/viewer.py` is an opt-in actual Linux Tauri/WebKit smoke using tauri-driver and xdotool.
It selects synthetic files through the real OS dialog, verifies range IPC/render/password/replacement
and close. Run the driver/test with loopback-only networking to prove packaged offline behavior.
Windows/macOS native GUI and physical OS drag/drop remain release matrix checks.

## DEV-03 composition and output interoperability

`pnpm check:all` includes the full strict TS/Rust/browser gates. Python 3 and qpdf are required by
independent ZIP/PDF validators; CI installs both. Browser tests verify exact PDF.js page content,
links/destinations/outlines/labels, ZIP CRC/reopen, native HTML drag, multiple file drop, cancellation
without download, live Worker cleanup, supported mixed intake, localized errors and narrow layout.
Synthetic Office-like fixtures reproduce common structures; they are not claimed to be Word exports.

`pnpm bench:composition` exercises 2/10/50 sources and 100/500/1000-page Split, including one-file-per-page.
The opt-in benchmark is separate from timing-sensitive ordinary CI. Reports distinguish main heap,
process RSS, renderer/Worker memory and download handoff. See MERGE_SPLIT_BENCHMARK.md.
`python3 tests/native/composition.py` adds real Linux picker/folder/Save As/ZIP-free local output/qpdf
checks; use the documented offline namespace and a fresh driver for each native suite.

On resumption, inspect current log timestamps/source revision before rerunning. Historical success
is not proof of later code; preserve reviewed aggregate evidence before Playwright clears test-results.

## DEV-04 geometry

Focused domain/output: `pnpm exec vitest run packages/pdf-core/src/geometry.test.ts tests/integration/page-geometry.test.ts tests/integration/geometry-output.test.ts`.
Built browser: `pnpm exec playwright test tests/e2e/geometry.spec.ts`.
Benchmark: `pnpm exec playwright test --config playwright.benchmark.config.ts geometry.benchmark.ts`.
Native: `tests/native/geometry.py` under the documented offline harness. Full acceptance still requires
`pnpm check:all` and bundled native build. Baseline/regression counts and actual platform limitations
are recorded in DEV_04_VALIDATION.md.

## DEV-05 image conversion and shared design

Focused: `pnpm exec playwright test tests/e2e/conversion.spec.ts tests/e2e/design.spec.ts` after
`pnpm build`. TS tests cover headers, geometry, ICC handling, PDF stream preservation and policy/cache.
Browser tests use actual downloads, PDF.js/qpdf, decoded pixels and Python ZIP CRC; no mocked writer.
Run all Playwright invocations sequentially: they share server ports and clean `test-results`.

`pnpm bench:all` now includes three-cycle 3MP conversion, CPU throttling, RSS/process CPU/heartbeat
sampling, cancellation and Worker cleanup. Local-path fixture intake excludes CDP binary upload costs.
Limits and raw reports belong in DEV_05_BENCHMARK.md. Timing evidence is supplementary to correctness.

Native suite: `python3 tests/native/conversion.py`, with Pillow installed for independent image decode,
the bundled debug Tauri executable and a fresh WebKit driver under an external-network-disabled
namespace. Covers all image pickers and Save As codecs, PDF reopen, batch folder, picker cancel,
unsaved image window-close cancellation, unchanged originals and temp cleanup. Pillow is test-only;
production and ordinary browser CI do not depend on Python image decoding.

Actual Windows release matrix: repeat JPG/PNG/WebP with EXIF/alpha/sRGB fixtures on WebView2, native
Save As/folder cancellation/collision, edited-page image output, offline start, DPI scaling 100/150/200%,
keyboard/OS drop and repeated 3MP jobs on physical low-RAM hardware. Linux/CPU throttle do not pass
those gates. Do not start DEV-06 or publish a production release based on this development milestone.

## DEV-06 reading checks

After build/fixtures, run `pnpm exec playwright test tests/e2e/reading.spec.ts` for real selection,
clipboard, original Unicode mappings, geometry/edits, search/cancel, privacy, locales, narrow/HiDPI and
calibration. `pnpm exec playwright test --config playwright.benchmark.config.ts reading.benchmark.ts`
measures 100/500/1000 pages; serialize browser runners because they share ports and output directories.
`tests/native/reading.py` adds actual offline Tauri/WebKitGTK checks using the existing native harness.
Reports distinguish Linux from real Windows/WebView2. Before release, repeat search/copy/context menu,
keyboard/screen reader, DPI/browser zoom, physical ruler and multi-monitor calibration on target PCs.

## DEV-07 text editing

`pnpm exec vitest run tests/integration/text-editing.test.ts tests/integration/text-session.test.ts`
checks real glyph output/fonts/geometry/history and bounded Worker lifecycle. Install `qpdf` and
Poppler (`poppler-utils`) for independent structure, font listing, extraction and actual PPM pixels.
`pnpm exec playwright test tests/e2e/text-editing.spec.ts` after build checks real shared editor flows.
`tests/native/text_editing.py` uses the actual bundled offline Tauri executable and native Save As;
run with the same isolated namespace/driver as previous native suites. Do not claim Linux as Windows.
`text-editing.benchmark.ts` covers 100/500/1000 pages and 1/25/100 objects; run via the existing benchmark
config. Serialize browser/native result writers and preserve reports before starting another runner.
FontTools4.61.1 is only for reproducible asset preparation, not normal build/runtime/test installation.
