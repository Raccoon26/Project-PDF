# DEV-07 CI recovery — 2026-10-23 JST

Historical pre-delivery status (superseded by final hosted acceptance below): Pushed source2631b5e passes both events
with263 TS /16 Rust /82 Browser/native builds. Final readiness regression makes the suite83, passing
twice locally with core12/post-edit10/readiness10 and final resource benchmarks3, no retries/flakes.
Final83-case Push+PR and merge/main CI are still mandatory. This record supersedes dated acceptance.
PR #20 remains the sole DEV-07 PR; no merge is authorized while a required defect/check remains.

## Recovery and comparison

The available execution workspace is Windows, not the previous Linux cloud workspace. Its clean
checkout started on main `bedc6b7d403dec37651b11a9fed2419eec0aa0a0`. Normal fetch/switch recovered
`dev/dev-07-pdf-text-editor` at remote/PR HEAD `9f7fb4bc1a5d3d2b7da8c3acfd08e399a5e57a62`.
No reset, clean, rebase, worktree, force push or deletion of earlier work was used.

Directly inspected full web job logs:

| Run                                                                              | Event / checkout | Result                                                                    |
| -------------------------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------- |
| [38662783763](https://github.com/Raccoon26/Project-PDF/actions/runs/38662783763) | push / 9f7fb4b   | TS248/builds passed; browser79 passed,1 failed,1 flaky; native job passed |
| [38662788325](https://github.com/Raccoon26/Project-PDF/actions/runs/38662788325) | PR / merge ref   | TS248/builds/browser81 and native job passed                              |

Both used Runner2.337.0, Ubuntu24.04.5 image20261012.334.1, provisioner20261012.601,
Node24.19.0, pnpm11.19.0, Playwright1.63.0/Chromium153.0.8010.12 build1243 and two browser workers.
Push region was westus; PR region westcentralus. Both restored the same pnpm cache key.
The logs establish timing-sensitive failures, not a different Node/Chromium dependency selection.
The PR success does not invalidate the push failure.

## Action runtime and DEP0169

Old SHA `f40ffcd9367d9f12939873eb1018b921a783ffaa` declares Node20 and bundles a pnpm8.15.9
self-installer. Hosted runners forced its execution onto Node24 and emitted the runtime warning.
The project already pins Node24.19.0 and pnpm11.19.0; changing those pins is unnecessary.

Evaluated [v4.4.0](https://github.com/pnpm/action-setup/releases/tag/v4.4.0),
SHA `fc06bc1257f339d1d5d8b3a19a8cae5388b55320`: its action.yml declares node24 but its installer
still uses the legacy pnpm bundle. It fixes the runtime warning without fixing DEP0169.

Selected [v6.0.10](https://github.com/pnpm/action-setup/releases/tag/v6.0.10),
SHA `0977fd99725f1db4007ccb2928dbb4e90d06cc86`, rather than the newer pnpm12-oriented release.
Inspected action.yml, installer and committed bootstrap lock: Node24; npm ci with integrity-locked
pnpm11.19.0, followed by the packageManager-pinned target. MIT action; no application dependency
or repository lockfile change. Existing read-only permissions, persist-credentials:false, setup-node
cache and frozen project installation remain unchanged. Both references in the sole workflow changed.
Source ef0a951 hosted installation/cache/runtime verification passed both events; no Node20 warning
or DEP0169 in all four complete job logs. Final follow-up head must repeat both events.

Reproduced the old bootstrap under Node24.19.0 with --trace-deprecation using the official pnpm8.15.9
tarball (the old action lock pins that version). The exact bundled code path is:
`url.parse → toNerfDart (dist/pnpm.cjs:116936) → getAuthHeadersFromConfig (:116988) →
createGetAuthHeaderByURI (:117054) → createClient (:117117) → createNewStoreController`.
This is registry authentication configuration in bootstrap tooling, before project pnpm installation,
not PDF content processing. No warning filters, insecure-Node overrides or verification bypasses were used.

## Keyboard readiness

Navigation was already server-rendered disabled until AppShell's hydration snapshot becomes client-ready.
Playwright focus() does not wait for a disabled element to become focusable; it can return without
moving focus. The test then sent Enter to the prior active element. Assertions now require enabled
and actual focus before Enter. Delayed-module coverage verifies disabled navigation/intake/language,
then real keyboard activation and file opening after release. Language now shares the same readiness
guard, preventing a pre-hydration selection that has no change handler. No sleep or timeout increase
was applied to the existing failing design test.

## PDF stream and document ownership

PDF.js MessageHandler.sendWithStream requires an Error reason in its cancel callback. Its assertion
runs before setting isClosed and sending CANCEL. Old extractText called reader.cancel() without a
reason and discarded rejection. The native stream closed while PDF.js still considered it open;
late ENQUEUE/CLOSE messages caused the two recorded DOM exceptions.

readTextStream now supplies PdfError(cancelled), cancels once, awaits acknowledgement, releases the
reader lock even on failure, skips cancellation after normal EOF, and propagates protocol failures.
Malformed geometry/item/character limits and Unicode contents are unchanged. A regression test against
the old extracted code failed two cases (undefined reason and concealed protocol failure); all five
stream cases plus two document-job cases pass after correction.

DocumentJobs owns a session abort signal and pending render/text/metrics promises. At most64
unsettled acknowledgements are retained; admission checks occur before new I/O, including when
caller cancellation has already released a scheduler slot. Metadata traversal remains two-at-a-time.
Close rejects new
operations, cancels/drains old operations before loading-task/Worker destruction, and retains the
existing one-second hard-termination safety deadline. Old session callbacks cannot start new work.
Operation errors still reach their owners; drain settlement is not blanket error suppression.
Local range reads remain bounded/cancellable, with no new document copies or external transport.

New real-Worker coverage gates one multi-chunk text read, navigates beyond page overscan, observes
cancellation, releases the read, and checks navigation/zoom/replacement/close/reopen and zero Workers
under conservative hints and 4x CPU throttle. Initial test-development failures were recorded:
adjacent pages remained mounted, a menu was incorrectly called Viewer instead of View / Edit, and
repeated dense overlapping-glyph rendering measured throughput rather than cancellation. These were
test setup defects; no old output assertion was removed. Preliminary full suites later passed82/82
twice; final verification follows the additional performance correction below.

## Additional Windows regressions found by the full suite

The first whole-browser run stopped with78 passed /4 failed. It was not retried or accepted, and the
second run was not started. The failures were two1000-page search deadlines and two selection tests.
Search yielded once per page and each normalization chunk. Profiling a MessageChannel-only prototype
still measured3.57s in1001 task yields and3.78s waiting on text streams,8.03s elapsed. The final design
uses a maximum two-page read-ahead window within the existing device/render scheduler (one under
conservative policy/pressure), preserves result order, and coalesces publication/yields in bounded
eight-page batches. First result is immediate and slower-page progress publishes at least every50ms
when a page completes. Normalization remains cancellable in1024-grapheme chunks. Both channel ports
close on delivery or abort. Same-host/same-byte profiling then measured3.44s elapsed; see the benchmark.
All pages/normalization chunks, result/count/highlight assertions and existing deadlines are retained.

Geometry diagnostics disproved an initial font-loading hypothesis: fonts were loaded and the
same-frame text offset was126.45px (inside the original120–150px bounds). Separate bounding-box calls
straddled toolbar/viewport movement, then mouse drag used stale screen coordinates. The test now
waits for actual Canvas/edit-inspection readiness, scrolls to a stable span and snapshots span/page
rectangles atomically. Geometry bounds and real pointer/native-copy assertions remain unchanged.
Windows clipboard encodes multiline native copy as CRLF. Its raw expected string now explicitly uses
OS line endings and polling waits for the actual clipboard write; Unicode/content/newline counts
remain exact. The application does not override native copy or alter source text.

Two concurrent browser instances on this8GB Windows host each independently budgeted their PDF
Workers from the same hardware hints. Paired1000-page tasks exceeded five-second startup/search
assertions, while the standalone measured search completed in3.44s. Playwright now runs one browser
on Windows development hosts, keeping two on hosted Linux. All tests, assertions and their deadlines
remain; the4x CPU/conservative-device lifecycle stress remains. This is test-host budget isolation,
not a claim that simultaneous browser instances always finish within five seconds.

## Additional performance validation, retained failures

The260-test source gate and two independent82/82 browser suites passed without retries/flakes. The
next five-case performance run passed viewer, search profiler and both text-editing/resource cases,
but warm-cache search completed before automation could click Cancel. The benchmark now holds one
newly-created real search MessageChannel task only during cancellation, then releases it after the
cancelled state. Initial gating incorrectly intercepted an existing React scheduler channel and
prevented Cancel UI publication; limiting the gate to a newly-created channel corrects instrumentation.
Neither failure was accepted as success or hidden by retries/deadline changes.

The corrected measurement subsequently exposed an unchanged five-second search assertion failure at
864/1000 pages. The independent profiler also measured5.23s, versus the earlier3.44s recovery sample;
the two earlier whole-suite passes were not taken as proof of stability. TextPage subscribed to the
entire search results array, rebuilding unchanged visible highlights and forcing layout every progress
publication. A page-local stable snapshot now invalidates only for that page's matches, active match
or search revision. Scale/text readiness still invalidate the layout effect. Navigation, geometry,
highlight/copy and exact1000-result assertions remain; a focused snapshot test covers unchanged
other-page progress and invalidation on selection/content/clear. Fresh gates are required after this
correction. Same-byte profiled elapsed time improved5.23s→1.07s; the original reading benchmark passed
all100/500/1000-page deadlines and resource checks. Final whole gates/repetitions follow, not selective
retry of the failed assertion. Self review also moved metadata admission outside its async body, so rejected work cannot
briefly fill tracking with more rejected promises beyond the64-unsettled-operation limit.

## Chronological checks and environment limits (final acceptance is below)

The first refreshed whole-browser suite completed73/82, not a pass. Eight failures were missing
Python/QPDF paths; the remaining post-rotation search deadline reached944/1000 at five seconds.
No second full run started and no merge followed. Post-edit CPU diagnostics captured Canvas/text
already ready, disproving the suspected render-overlap cause. Profiling measured2.87s before and
2.89s after the follow-up on this host: no post-edit speedup is claimed. Repeated normalization was
the largest attributed JS function (~274ms); native/Worker work and program time dominate. Progress
previously published every8 pages regardless of time; it now publishes first/final/50ms progress,
reuses one immutable Intl.Segmenter and yields after8ms processing or32 small pages, excluding Worker
wait from the CPU budget. Normalization's1024-grapheme cancellation remains. New tests ensure cached
bursts neither flood UI subscribers nor starve a real cancellation task, even with a stationary clock.
Focused13 and reading/normal-search/post-edit diagnostic3 pass. Refreshed whole source263 and post-edit
regression10/10 pass; first final full suite82/82 passes without retries/flakes, second runs with verified
validators. Logs dev07-resumed-source-263.log, post-edit-10.log and browser-{1,2}.log (same prefix).
All source CI check runs at ef0a951 report zero annotations; old9f7 checks had one each (failed web two).
The connector does not expose annotation-body endpoints; actual original warning text/job logs and
the new action.yml/runtime plus complete successful logs provide the cause/removal evidence.

Hosted source logs also contain an external bootstrap notice: pnpm/action-setup sets PNPM_HOME to
dest/node_modules/.bin, which its pnpm11 self-update recognizes as legacy v10 layout. It refreshes
shims, and the action already adds PNPM_HOME/bin before the bootstrap path. Exact11.19.0, install,
store path/cache and all jobs pass. Official v6.0.10 installer source confirms this code path; latest
v6.1.0 changes support for pnpm12, not a minimal reason to alter this project's bootstrap again.
Retain this nonblocking migration notice visibly; no environment/log suppression or action fork.
Two native jobs also lost a benign cache reservation race to concurrently successful cache writers;
the web jobs saved the pnpm key and native cache saved normally. A warm final run must verify restore.
Git's default-branch initialization hint is also nonblocking setup text. No TS/Rust/browser errors,
test retries/flakes or deprecated Node APIs were present in the successful source CI logs.

- Frozen installation passed with the unchanged lockfile and pnpm11.19.0.
- A later refreshed gate initially ran without the per-process validator PATH:258/261 passed,
  two QPDF ENOENT failures and the Windows Python alias failed. The prepared tools are not global
  installs. Reapply their PATH/PYTHONHOME and verify qpdf/python3/pdftotext before the full gate;
  do not skip independent validators. Failed log dev07-source-gate-261.log is retained.
  The first refreshed browser command also omitted this setup; its conversion/EXIF tests invoke
  independent Python validators and hit the Windows alias. dev07-delivery-browser-1.log is not
  accepted as a complete pass; allow it to finish, then run both full suites with the same verified
  validator environment. No image assertion or independent implementation is removed.
- Full serialized pnpm check passed: format/lint/boundaries/types, TS260, Web/Desktop production,
  followed by two independent82/82 browser suites. Final page-local highlight optimization adds one
  test: refreshed source gate now PASS261 with all validators, builds, types/lint/boundaries. Final
  browser repetitions/suites follow; do not mislabel the earlier suites as final.
- Core design/stream/readiness12 and related Viewer/text/conversion58 repeated browser cases passed
  without failures, retries or flakes before the additional Windows reading corrections.
- Initial full TS runs had process-start/test timeouts while native/build/browser work overlapped.
  Vitest now bounds concurrent workers to2; serialized255 subsequently passed. The29-worker summary
  was total workers created, not proof of29 simultaneously running. Contention is inferred from
  overlap/isolation evidence; no per-process CPU trace was captured. No deadline was relaxed.
- Existing two CI failure scenarios passed six local repetitions on the original build with corrected
  focus readiness; this alone is not stream-fix acceptance.
- Windows cargo fmt passed; Rust compilation and Tauri build are environment-blocked by missing MSVC
  link.exe. A discovered PDB name collision is corrected by separating the library crate name
  pdf_desktop_lib from the executable. Linux hosted compilation/tests must verify this change.
- Windows native GUI/WebView2, physical IME, manual screen reader and low-spec physical hardware
  remain UNVERIFIED. Previous92 offline Linux checks are historical, not a fresh native run here.
- Independent Windows validators prepared outside Git: QPDF12.4.2 official SHA256
  db87077e683630c1217e0e8f9a20a9749d952ab676e881c3689187763a5de25d;
  Poppler26.09.0 Windows asset digest
  7a6f256a0ddf7536182246a5733331bf4677cbcc34f4663774947ad34556c8d0;
  bundled Python3.12.14. They are test tools, not shipped dependencies.
- Nonblocking local-tool messages so far: Poppler absent system display-font lookups for Symbol/
  ArialUnicode; Rolldown plugin timing diagnostics; runner color-environment conflict. No filters added.
  The real-Worker lifecycle test also fails on browser console.error and exposes console warnings,
  in addition to checking page exceptions and zero owned Workers; no cancellation text filter exists.

Windows checkout core.autocrlf=true caused289 untouched files to fail the LF formatter. New
.gitattributes establishes LF for text and explicit binary rules for PDFs/fonts/images/archives/WASM;
normalizing the checkout produced no unrelated content changes. Formatter and repository diff confirm it.
Windows performance reports now mark /proc RSS unavailable (null) instead of falsely reporting zero.

## Security and dependency review

pnpm audit inspected629 entries and reported zero vulnerabilities in every severity. Cargo-audit0.22.2
was obtained from the official RustSec release and verified against asset SHA256
0a7316540862c13d954f648917ceacca593747baed6eec180fafa590be2710ab. RustSec DB commit
640bf5a9f06e66d8721e8772766531fe77c8630d (2026-10-22) inspected432 locked packages: zero vulnerability
entries and two informational warnings. No ignore list, warning filter or audit relaxation was added.

- [RUSTSEC-2024-0370](https://rustsec.org/advisories/RUSTSEC-2024-0370.html): proc-macro-error1.0.4
  is unmaintained, without a patched release. It arrives via glib-macros/GTK's build-time proc macros.
- [RUSTSEC-2024-0429](https://rustsec.org/advisories/RUSTSEC-2024-0429.html): glib0.18.5's specialized
  VariantStrIter API is unsound; fixed in>=0.20. Tauri2.12.1/Wry0.57.0/WebKit2GTK/GTK0.18 use this
  older Linux GLib line. Confirmed source packages are present; searching application and downloaded
  registry source finds array_iter_str usage only in GLib's own tests/docs/definition, with no current
  production caller. Windows does not build this Linux GTK path. This is a specific reachability
  assessment, not a blanket assurance about third-party unsafe code. An isolated GLib0.20 update would
  not replace the incompatible0.18 types required by the GTK stack. Keep the warning visible and
  review a coordinated upstream GTK/Tauri update, and re-audit before introducing this API.

These unchanged transitive informational findings are recorded as nonblocking maintenance with the
above scope evidence; no known exploitable PDF path was discovered. Runtime dependencies, lockfiles,
permissions, CSP, network/ad/updater separation and original-document save guards are unchanged.

## Final local acceptance and remaining delivery

Final local gate263 TS/33 files, format/lint/boundaries/types and Web/Desktop production builds PASS.
Final83 Browser E2E pass twice independently (166 cases), core12, post-edit10, stage-readiness10 and
final actual-output/resource benchmarks3 PASS, with zero failed/retried/flaky cases. Final83 suites
include every original DEV00–07 regression plus the new delayed inspection Worker case. Earlier
failed82-case runs remain failures and are not substituted. No local browser/server is retained.

Pushed source2631b5ee11d7b6d657b542f5410968d1d271210e passes Push39920523885 and PR39920528983:
263 TS /16 Rust /82 Browser/all builds, both attempt1, no failure/retry/flaky. All four complete logs
are inspected: Node20/DEP0169 absent, warm pnpm and Rust cache restores, unchanged visible home-layout
notice and no cache reservation warning on warm hits. Push web job's Ubuntu mirror fetched25.9MB in
9min9s (47.3kB/s); Chromium downloads were normal. The run passed inside its unchanged15-minute
budget. This was package-mirror latency, not PDF/E2E failure, and no speculative browser-cache or
timeout change was added. New83-case readiness test still needs exact-head hosted verification.

Final local logs: dev07-final-83-browser-{1,2}.log, dev07-final-core-12.log,
dev07-ready-stages-10.log, dev07-resumed-post-edit-10.log, dev07-resumed-source-263.log and
dev07-final-resource-benchmarks.log. Final reports: docs/benchmarks/dev-07-final-*.json.

Next: final diff/docs/artifact/security review, conventional checkpoint/normal push, remote SHA match,
all exact-head83-case Push+PR jobs/logs/annotations and review/conflict/protection check. Merge only
with expected head/merge method merge, then verify main SHA/two parents/main CI and retained DEV
branch. Repository auto_merge is disabled, so this agent enforces the condition before the ordinary
merge API call; no setting/protection is changed. No DEV08/installer/release. Windows native GUI and
physical-platform limits remain explicitly unverified. Final delivery result is authoritative in
PR #20 and Git, rather than predicted hashes in a pre-merge document.

## DEV-07 final hosted acceptance — 2026-10-25 JST

Implementation and required source validation DONE. Verified source
`42924e52aefb122206d354f6f856e3b045dae0d2` equals remote PR #20 head.
Push [39923962459](https://github.com/Raccoon26/Project-PDF/actions/runs/39923962459) and
PR [39923971350](https://github.com/Raccoon26/Project-PDF/actions/runs/39923971350) both passed on
attempt1:263 TypeScript /16 Rust /83 Browser, both production builds and bundled native build.
All four full job logs inspected: no failure/retry/flaky, Node20 warning or DEP0169. The visible pnpm
legacy-layout auto-repair notice and reviewed RustSec INFO findings remain classified in CI recovery.
PR is conflict-free with no requested review and main reports protected:false; no protection changed.

The prior cloud draft at9f7fb4b was preserved in Git stash and an external patch before a normal
fast-forward to the newer verified remote work. It is superseded by the committed stream/job/search
fixes, not silently discarded or applied over newer work. No feature was reimplemented.

This documentation checkpoint changes no product behavior. Final documentation-head Push+PR checks
must complete before the authorized Merge Commit; verify main/two parents/post-merge CI and retain
DEV branch. Current merge SHA/state is authoritative in [PR #20](https://github.com/Raccoon26/Project-PDF/pull/20)
and Git, rather than a predicted hash. No next DEV/installer/updater/release is started.

Fresh Linux delivery verification, 2026-10-25 JST: frozen install and rebuilt Tauri executable PASS.
All seven actual offline GUI suites PASS92/92 (text10, reading13, viewer10, pages16, composition15,
geometry15, conversion13), with empty external routes and independent saved-output checks. Reports
refreshed in docs/validation/dev07; logs dev07-delivery-{install,native-build,offline}.log. This
updates the earlier historical-only Linux note; Windows/WebView2/physical hardware remain unverified.
