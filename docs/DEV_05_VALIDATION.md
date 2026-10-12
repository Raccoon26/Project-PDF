# DEV-05 validation and resume audit

Status: IN PROGRESS, 2026-10-13 JST. No completion or merge claim.
Branch: `dev/dev-05-image-conversion-design`. Verified base/main:
`15ff40dbb74b58b425b8d89fbc781c9a3d369b8e` (PR #9). Existing work preserved.

## Requirement classification

| Area                                   | Class | Evidence / outstanding work                                                                                                        |
| -------------------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------- |
| DEV-00–04 baseline                     | A     | Frozen install; 213 TS / 14 Rust / 37 browser before changes; four workload benchmarks                                             |
| Original request and design references | A     | Three attached documents and five images read, copied with provenance                                                              |
| Image → PDF                            | A     | Actual JPG/PNG/WebP, order, EXIF 1–8, alpha, RGB ICC, original/Letter/custom, qpdf/PDF.js reopen                                   |
| PDF → images                           | A     | All codecs, decoded pixels, current/selected/range/all, DPI, Crop/Rotate/UserUnit, ZIP CRC, unchanged source/history               |
| Errors and cleanup                     | A     | Invalid/animated input, rollback of a partly failed intake, cancel/retry, stale preview, Worker disposal                           |
| Shared UI/design                       | B     | Shared tokens and panels, primary open/save, JA/EN/KO keyboard and 390px layouts passed; final screenshots/review pending          |
| Native image I/O                       | B     | Earlier actual Linux offline conversion: 11 checks; final rebuilt all-suite native regression pending                              |
| Adaptive performance                   | B     | Scheduler/byte cache/pressure tests; 3MP repeated conversion + real CPU throttle measured; final full benchmark comparison pending |
| Full regression and security audit     | B     | 226 TS and lint/typecheck pass; latest full gate and final audits pending                                                          |
| Actual Windows GUI / low-spec Windows  | D     | Unavailable; explicit production release hardware gate, Linux is not Windows evidence                                              |
| Git delivery                           | D     | Verified checkpoint, push, single PR, exact-head CI and conditional merge remain                                                   |

A refers to the listed focused evidence, not to a claim that the whole milestone has passed.
The final gate must still cover integration after the most recent changes.

## Executed checks and corrections

- Baseline frozen install / full gate and four benchmarks passed; records outside checkout in
  `/workspace/.toolchains/dev05-baseline-results/test-results/`.
- 226 TypeScript tests / 26 files, lint/boundary and typecheck passed on resume.
- 10 focused conversion browser tests passed. Three new localized narrow-layout/design tests passed.
- Earlier full gate passed 43 browser tests before later additions; that is not a final-head result.
- Earlier bundled Tauri conversion GUI passed 11 checks with external networking disabled.
- Newly found intake rollback, native close guard and preserving dirty edits on Viewer ↔ image-export
  navigation were fixed. Existing close/replacement guards and busy protection remain.
- RGB JPEG ICC data stays embedded with the original JPEG stream; PNG ICC/nonstandard color encoding,
  CMYK JPEG and unsupported animated/metadata cases are explicitly refused, not silently converted.
- First screenshot/test attempts selected both the native file input and the visible chooser button;
  selectors were corrected. A simultaneous benchmark runner deleted a download artifact: runners are
  now serialized. Neither failure was suppressed; the 10-test conversion rerun passed.
- The initial benchmark transferred large buffers through CDP and measured that harness overhead.
  Local-path input avoids this artifact. Corrected 3MP run passed both ordinary and 4× CPU-throttled
  contexts; final machine/method/raw results will be in DEV_05_BENCHMARK.md.

## Remaining acceptance work

1. Final visual comparison and documentation; preserve screenshots and native/benchmark evidence.
2. Frozen install, format/lint/types, TS/Rust, whole browser suite, both builds and bundled native build.
3. All five offline native suites; full before/after workload benchmarks and security/history audit.
4. Synchronize status, coverage, release matrix, resume and user/architecture instructions.
5. Normal commit/push, remote SHA, PR and all exact-head CI before merge-commit delivery.

Actual Windows/WebView2, macOS, low-spec Windows, OS drag/drop and physical HiDPI remain production
release matrix work. No DEV-06, cloud processing or real advertising SDK is included.
