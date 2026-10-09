# DEV-03 validation — DONE

Reviewed 2026-10-09 JST. Branch `dev/dev-03-merge-split`; verified DEV-02 base
`4c1fe3a6c6fce1d907fa0a47f6d304e9f335b4f3` is an ancestor. Original accepted scope:
`dev/DEV-03_REQUEST.md`, sections 0–64. main remains externally merged `32aac6f`;
no reset, rebase, main mutation or force push was performed.

## Recovery and verified history

- Baseline before DEV-03: frozen install, full 110 TS/9 Rust/18 browser, both frontend builds,
  bundled native build and actual offline Viewer/page management PASS.
- `b5a91a9`: tested planner and compatibility-preserving serializer checkpoint.
- `279cd53`: bounded Worker/controller and compatibility runtime; 164 TS/9 Rust/18 browser PASS.
- Interrupted workflow edits were preserved and completed, not recreated. Earlier intermediate A–E
  classifications and failures remain in DEV_PROGRESS. The table below supersedes them.

## Current requirement audit

A = implemented and verified; B = implementation complete, remaining final delivery check;
C = partial; D = absent; E = regression/blocker. No A is inferred solely from a helper interface.

| Requirement                                          | State                  | Evidence                                                                                                                                      |
| ---------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Verified DEV-02 ancestry, unchanged earlier features | A                      | Git ancestry; full prior baseline and final Viewer/page-management regression                                                                 |
| Multiple picker/drop, duplicate input identities     | A                      | planner/controller tests, multi-file drop E2E, native multiple picker                                                                         |
| Merge source reorder/add/remove                      | A                      | pure model, labeled keyboard buttons/drag, actual UI save/reopen                                                                              |
| Cross-document page reorder/remove/preview           | A                      | stable page/source identities, exact PDF.js content mapping, native HTML drag and keyboard alternative, bounded preview                       |
| Merge local export/original protection               | A                      | validated Worker output, Web download and native Save As/qpdf/original byte comparison                                                        |
| Range/per-page/every-N/custom/selected Split         | A                      | strict parser tests, all modes in browser; native per-page folder flow                                                                        |
| Output names/counts/preview/warnings                 | A                      | preview pagination, invalid-range rejection, Unicode ZIP names, 1000-output stress                                                            |
| Safe Web multi-output                                | A                      | separate ZIP Worker; independent Python CRC/exact bytes + reopen every stress output                                                          |
| Native multi-output/collisions                       | A                      | scoped folder/private staging, Rust transaction tests and actual offline folder/collision flow                                                |
| Progress/cancel/cleanup                              | A                      | controller/transport tests; real browser cancel without download and Worker termination; native staging cleanup                               |
| Exact output validation                              | A                      | reparse count/geometry/rotation/content-stream SHA-256; independent PDF.js source-page text/destination mapping                               |
| Cross-viewer interoperability                        | A (tested engines)     | PDF.js + qpdf + actual WebKit/PDF.js native reopen; proprietary viewer matrix remains release scope                                           |
| Word/Office-like compatibility                       | A                      | generated office-like.pdf with catalog, metadata, links, outlines and labels through real Merge/Split; not an actual Office export            |
| URI/internal links, annotations, catalogs            | A                      | allowlisted safe actions, source-based target remap; removed-target warning; ownership/resource integration tests                             |
| Bookmarks/labels Phase 1                             | A                      | hierarchy roots/pruning/destination remap and displayed-label policy; independent PDF.js assertions                                           |
| Forms/signature safety/reason codes                  | A                      | simple/complex/XFA/AP classification, Sig/ByteRange/Perms refusal, typed localized reasons; forms remain view-only                            |
| Password/viewer/page management/history              | A                      | complete browser/native regression; encrypted intake is explicit and existing password-open flow retained                                     |
| JA/EN/KO, keyboard/responsive/accessibility          | A (scope)              | complete typed resources, keyboard save/reorder, labeled controls, focus/dirty dialogs, 390px test; PDF-UA text layer remains future          |
| Performance/resources                                | A (measured workloads) | 2/10/50 sources, 100/500/1000 pages, every-N/custom/per-page stress; bounded DOM and zero Workers after clear                                 |
| Security/privacy                                     | A (reviewed scope)     | no PDF network flow; CSP/exact ACL/boundary tests; original/no-clobber/path/resource gates; JS advisory audit clean                           |
| Historical requirements/docs                         | A                      | REQUIREMENTS_COVERAGE, master/follow-up/architecture/release/testing/workflow/benchmark documents                                             |
| Final native build offline rerun                     | A                      | actual isolated Linux: Viewer 10 / page management 16 / composition 15 checks PASS, including folder cancel; retained validation JSON reports |
| Final checkpoint/push/SHA/clean tree                 | A                      | Source 957def2 pushed, actual remote equality and clean tree verified; final docs checkpoint follows same normal delivery checks              |
| Partial/absent required implementation               | None identified        | Future/release obligations below remain explicit, not silently dropped                                                                        |
| Current regression/external blocker                  | None known             | Failed intermediate checks diagnosed and corrected, final gates below PASS                                                                    |

## Final automated gate

| Command                                                         | Executed result                                                                       |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| pnpm install --frozen-lockfile                                  | PASS                                                                                  |
| pnpm format:check / lint / typecheck                            | PASS; network boundaries included, strict TS, no source lint warning                  |
| pnpm test                                                       | 20 files, **175 tests PASS**                                                          |
| pnpm check:rust                                                 | fmt, clippy -D warnings, locked test/check PASS; **14 tests** (11 Desktop + 3 domain) |
| pnpm test:e2e                                                   | **26 PASS** (8 composition + 6 foundation + 6 page management + 6 viewer)             |
| pnpm build                                                      | Web static production and Desktop frontend PASS                                       |
| pnpm --filter @pdf/desktop tauri build --debug --no-bundle --ci | Linux native executable with bundled assets PASS                                      |
| pnpm audit:deps                                                 | No known vulnerabilities reported                                                     |
| composition benchmark                                           | PASS; retained raw measurements and limits in MERGE_SPLIT_BENCHMARK                   |

Local evidence: `/workspace/.cache/dev03-final-{install,check-all,native-build,audit,offline}.log`.
No skipped/disabled tests or empty-suite substitutes. Rust binary/doc targets have zero tests;
those are not added to the 14 executed-test count. Hosted GitHub Actions is configured, not claimed
executed by this local evidence. Chromium 151/system executable and WebKitGTK on Linux were used.

## Corrections found by validation

- GTK folder automation stayed in Recent mode; actual folder save resumed after navigating out of
  Recent and confirming the real chooser. No product filesystem bypass.
- New tool navigation moved thumbnail coordinates; Playwright auto-scrolled the outer page mid-drag.
  Show both endpoints before pointer-down, keep actual native drag plus exact output/Undo assertions.
- Review pinned the composition drag source across virtual scrolling, clamped the visible range
  after removal, pruned selection and separated native save/browser handoff feedback.
- qpdf was installed but absent from PATH; verified local binary was exposed and CI now installs it.
- The generated form has hierarchical Kids: its expected reason is forms-complex, not forms-simple.
  Both classifications and AP presence are separately tested; no capability refusal was relaxed.

## Security, preservation and release limits

User sources remain local/read-only; UI imports contracts rather than pdf-lib/raw filesystem APIs.
PDF bytes, metadata, filenames, passwords and preview data never enter ads/updater/network. No
telemetry or PDF processing endpoint was introduced. No rating/review/share/promotion/login modal or
automatic watermark exists. Unknown/unsafe structures fail before saving, with specific safe reasons.

Native batch publication is atomic per file, not globally atomic. Preflight collision writes nothing;
a late race can retain earlier validated files and reports partial-output. Never delete those through
unsafe path rollback. Staging cleanup only removes owned names. Hard links are required. Disk-full/
permission errors are mapped, but physical full-disk/power-loss/unusual filesystem tests remain release
matrix work. No arbitrary shell or generic filesystem plugin is exposed.

Supported structures/metadata policies are in PDF_COMPATIBILITY. Forms, tags, layers, attachments,
complex/unknown catalogs, encryption and signatures remain specifically reasoned refusals. No image
flattening. Office-like synthetic success does not certify all Word/Office/Acrobat/Preview documents.
Future forms need inherited fields, widget ownership, AP/state correctness and name-collision handling.

Input/output/page/time limits remain; pdf-lib parses whole graphs and compressed input caps do not
hard-bound decompressed memory. Synthetic lightweight timings do not establish scanned/GB/low-memory
capacity. Browser success is validated download handoff, not disk-persistence proof. Native dialogs
must be dismissed before cancellation completes; publication already begun cannot reliably be undone.

Windows/macOS native GUI, signing/Setup.exe/Portable, physical OS drop, proprietary viewer matrix,
Actual Print Size, crash recovery, native streaming kernels, PDF-UA/text accessibility, launch SEO,
ads/updater execution and mobile remain explicit later work. They are not represented as completed
DEV-03 functionality. See master spec and RELEASE_CHECKLIST for durable requirements.

## LOCAL-ONLY processing audit — confirmed 2026-10-09 JST

Read the current core/controller/engine/browser/native/network adapters, manifests, permissions and
boundary checks. No processing API, upload, document-storage service, PDF-job database or remote
OCR/Office fallback exists. Optional network contracts accept placement/version information only;
no PDF objects/bytes/names/metadata/thumbnails enter them. Actual Linux offline suites passed with no
external routes. Static worker/font/decoder assets are packaged resources, not document uploads.
Master/architecture/AGENTS/coverage/release docs now explicitly prohibit remote processing and forced
ad viewing/feature gating/free-user watermark; future signatures remain local within supported scope.
Settings effectiveness is covered by language/zoom and actual Split mode/range/count/name output tests.
These doc clarifications do not change the source that passed the final full gate above.

## Final source and delivery ledger

Source checkpoint: `957def22f039bbc55c63cd17e0ecf4f1f6b1df78`. Normal push succeeded, remote and upstream
matched HEAD and working tree was clean. Source is the implementation exercised by the recorded full
final gate and offline runs; subsequent edits are documentation only. Prior checkpoints b5a91a9 and
279cd53 remain in history. Final documentation commit records DONE and is delivered with format/diff
checks, normal push and equality/clean-tree verification; its exact SHA comes from the branch tip.
No unresolved DEV-03 blocker; production release limitations above remain explicit.
