# Interruption / resume protocol

## Active recovery — 2026-10-23 JST

LATEST: HEAD/remote ef0a9514fafed3ba66a491d2cbf0745e58d226f3, source push39903217990 and PR39903221463
PASS261/16/82/native build, logs fully inspected. PR #20 open; no merge. Additional uncommitted search
progress/Segmenter changes and post-edit diagnostic source/report are preserved. Focused13 and three
benchmarks pass. Full263/post-edit10 and first refreshed full E2E82/82 now pass without retries/flakes.
Second full suite is running in dev07-resumed-browser-2.log (first: browser-1, gate: source-263,
post-edit repetition: post-edit-10, all prefix dev07-resumed-). Next normal follow-up checkpoint/push.
dev07-delivery-browser-1.log is a failed73/82 run (8 missing validators,1 search deadline); no run2.
Do not rerun without the per-process Python/QPDF/Poppler setup documented in TESTING/recovery.
No Playwright server is intentionally running now. Earlier notes below are dated checkpoints.

Latest checkpoint supersedes early notes below: source is uncommitted/partly staged at9f7fb4b.
Preliminary check260 and two independent82/82 browser runs passed with no failed/retry/flaky cases. Earlier
focused12/related58/final-reading12 also passed. Final source includes
bounded/coalesced search, cancellable task yield, admission64, stable geometry and exact CRLF copy tests.
The later benchmark found another five-second search deadline; page-local stable highlight snapshots
remove unchanged layout, same-byte profiler5.23→1.07s and original reading benchmark now pass.
Current gate261 and final focused24 passed; logs dev07-source-gate-with-validators.log and
dev07-final-focused-24.log. Current run two full E2E sequentially, dev07-delivery-browser-{1,2}.log;
Windows worker budget1, CI Linux2. Inspect before restarting. Four other
performance cases passed; raw reports are in docs/benchmarks/dev-07-ci-*.json. Refresh full E2E twice,
then final docs/review,
commit/push/exact-head jobs/conditional merge remain. RustSec INFO and all failed attempts
are classified in DEV_07_CI_RECOVERY.md. Native MSVC/WebView2 GUI still environment-blocked/unverified.

DEV-07 remains IN PROGRESS on `dev/dev-07-pdf-text-editor`, recovered9f7fb4b, PR #20 open.
Read [current CI recovery audit](DEV_07_CI_RECOVERY.md) before the historical handoff below.
Source fixes exist for Action Node24/bootstrap, Error-reason text stream cancellation, session drain,
keyboard readiness and Windows PDB target naming. Final source261 passes; earlier browser suites
precede the last highlight optimization, so two refreshed full suites are still required.
Final performance/repeat results, docs/checkpoint/push/exact-head CI/merge remain pending.
Windows Rust/Tauri is blocked by absent link.exe; do not relabel it as passing or assume WebView2 GUI.
Inspect active sessions and ignored dev07-*.log before relaunching. Do not overlap Playwright servers.
Local validators are under the OS temp pdfneko-dev07-tools folder; no project runtime dependency changed.
No running server should be reused across Playwright invocations. No DEV08/installers/force/reset.

## Historical DEV-07 checkpoint — 2026-10-15 UTC

Existing work is preserved on `dev/dev-07-pdf-text-editor`. DEV-06 base and remote main
at recovery: `bedc6b7d403dec37651b11a9fed2419eec0aa0a0`.
Terminal, files, attached instruction and GitHub preflight PASS. Source `23bbeeae94f5e821bcb3b5e452b24d32c7ff3105` pushed/verified; PR #20 exists;
new unrelated Dependabot PRs are not DEV-07 evidence and were not modified.

- A: shared Web/Desktop real vector text editor, licensed embedded/subset fonts, JA/KO/EN/Unicode,
  coordinates, page/history/search/raster integration, local resource limits and actual output checks.
- A: frozen install; full format/lint/types/boundaries/build gate; **248 TypeScript /16 Rust /81 browser**
  PASS (no retries); bundled native build and **92 offline Linux native checks** PASS.
- A: final inspector focus correction verified by lint/types/build, all10 text browser cases and rebuilt
  offline native text10; same-host benchmarks, screenshots, security/dependency and requirements audit.
- B/E: first hosted CI failed one offscreen-page DOM assertion and two intake cases were flaky.
  Both causes reproduced and fixed; focused12 and full248/16/81 local gates now PASS.
  Rebuilt native viewer10 + text10 also PASS offline; exact-head hosted CI remains conditional.
- C/D: no missing implementation requirement known. Actual Windows/WebView2, physical
  OS IME, low-spec hardware and manual screen reader remain explicitly unverified release follow-up.

CJK subset glyph loss was caught by independent rendered-pixel tests and fixed with lossless glyph
padding; output extraction alone was insufficient. No rasterization or test weakening was used.
See [validation](DEV_07_VALIDATION.md), [benchmark](DEV_07_BENCHMARK.md),
[coverage](REQUIREMENTS_COVERAGE.md) and [guide](PDF_TEXT_EDITING.md).
Next: final staged artifact/secret review, commit/push, exact-head CI/PR review and authorized conditional
merge; retain DEV branch and verify main CI. DEV-08/installers/updater remain outside scope.

## Historical DEV-06 handoff — 2026-10-13 JST

Implementation/validation DONE. Source `19928c128872691c865ba13c0d2918b388c2013e` equals verified remote source;
[source CI 38376547534](https://github.com/Raccoon26/Project-PDF/actions/runs/38376547534) passed both hosted jobs, with 233 TS /16 Rust /70 Browser and no flaky/retry result.
[PR #11](https://github.com/Raccoon26/Project-PDF/pull/11) is the only DEV-06 PR. Inspect its current head/state first: if merged, verify main and do
not recreate it. This documentation checkpoint changes no application/test behavior. All local evidence
(82 offline native checks, benchmarks, builds/security) remains applicable to source19928c1.

Remaining delivery at this write: normal documentation push, remote SHA match, final-head push/PR CI,
mergeability/protection and flaky inspection; only then Merge Commit, verify two parents/ancestry/main,
post-merge main CI and retained DEV branch. Git/PR outcomes supersede this dated pre-merge handoff.
Physical Windows/WebView2, low-spec hardware/ruler and manual screen reader remain release follow-ups.
Working tree was clean on recovery; only final docs are changed now. No source defect/partial feature
or failed test remains. Do not restart DEV-06; do not begin DEV-07, installer or updater.

Usage limits may interrupt any command, edit, build or commit. Repository state wins over chat memory.
On “이어서 해줘” (continue), use the existing checkout and this exact order:

1. `git status --short --branch` — identify branch and partial/untracked files.
2. `git diff` and `git diff --cached` — audit both working tree and staged changes.
3. `git log -8 --oneline --decorate` — identify actual checkpoints; do not duplicate commits.
4. Read `PROJECT_STATUS.md`.
5. Read `DEV_PROGRESS.md`.
6. Identify the current DEV and its state; also read master spec, architecture, AGENTS and coverage.
7. Restore tool activation/dependencies as needed, then `pnpm build` and native `cargo check --workspace --all-targets --locked`.
8. `pnpm test`, `pnpm check:rust`, then relevant browser/regression checks (or `pnpm check:all`).
9. Classify failures/incomplete work: code defect, unfinished changes, missing tools, network/credential
   blocker or stale documents. Restore build/test before adding features.
10. Continue the existing implementation at the first unmet requirement. Do not start over because
    files are partial; do not assume completion because a file/commit exists.

Inspect active processes and logs before relaunching; do not kill unrelated services. If a lockfile
was being written, validate it with frozen installation before relying on it. Never reset user work.
Document contradictory findings and correct status after verifying the actual state.

## Checkpoint template

```text
DEV / branch / state:
Last tested commit (git log, not an assumed hash):
Completed changes:
Uncommitted/partial changes:
Commands passed (date, versions, results):
Commands failed / skipped / still running:
Local environment activation / services / logs:
Concrete next command and expected result:
Blocker requiring outside action:
Requirements coverage reviewed:
```

Update both status/progress before interruptions and at logical checkpoints. Store logs outside Git
or in ignored output directories, with sanitized summaries in `docs/VALIDATION.md`. Do not claim
remote CI, publishing, release signing or fresh-machine restoration without evidence.

## Historical DEV-05 handoff — 2026-10-13 JST

DEV-05 implementation/validation DONE. Source checkpoint 452cc1ecb5a0bf862bf81278cf272651bfc61961;
remote 0cb5a77c42aef3187e322204116078cd9e2a9022 was verified and all four hosted push/PR checks passed.
PR #10: https://github.com/Raccoon26/Project-PDF/pull/10. First inspect whether it is already MERGED;
if so do not duplicate the PR or restart DEV-05. Verify merge SHA/main ancestry and preserve DEV branch.
If still open, the final documentation checkpoint follows 0cb5a77: check its exact-head CI, remote SHA
and mergeability before the already-authorized merge commit. No force push/reset/rebase.

Executed: frozen install, format/lint/boundaries/types, 227 TS / 16 Rust / 53 Browser, both frontend
builds, bundled Tauri native build, 69 actual offline Linux GUI checks, dependency/local-only audit,
four same-host baseline and five final benchmarks. Raw reports in docs/benchmarks and docs/validation.
Actual Windows/WebView2/low-spec hardware remains unverified; manual release plan is in TESTING.md.

Activate `. /workspace/.toolchains/activate.sh`. Processes do not survive snapshots. Serialize
Playwright runners; they share ports and clean test-results. Source evidence is preserved; repeat checks
only for changed source or a new concern. Runtime logs are `/workspace/.toolchains/dev05-*.log`.
That historical checkpoint required separate DEV-06 authorization, which was subsequently provided. Merged features remain maintained under the new policy;
nonblocking improvements in PDFNEKO_FOLLOWUP.md cannot excuse a mandatory safety/functionality/CI failure.

## Historical DEV-06 implementation checkpoint — 2026-10-13 JST

Branch `dev/dev-06-text-search-navigation`; starting HEAD/remote main
`dc401089ff12e193327a92025cb0306a11cfdeb5` (DEV-05 PR #10 merged, main CI passed).
DEV-06 is authorized and now IN PROGRESS; older “no DEV-06” entries describe earlier milestones.
Initial Git clean; no prior DEV-06 work/PR; existing implementations preserved.

Implemented first text/search/precision-zoom slice in pdf-core/text.ts, pdfjs/text.ts, ViewerController,
search.ts, print-size.ts, TextPage/ReadingTools and shared locale/CSS resources. Request preserved in
docs/dev/DEV-06_REQUEST.md; architecture/validation docs describe ownership and remaining gates.
Baseline frozen install + 227 TS + same-host Viewer benchmark passed. First changed suite 232 TS passed.
Focused browser checks are actively running (logs `/workspace/.toolchains/dev06-*.log`).
Not DONE: final regression/native/performance/security/coverage/delivery remain. Current source is
uncommitted; inspect actual Git/status and active sessions before resuming. Do not discard/reimplement.
Next: finish `tests/e2e/reading.spec.ts` geometry/Unicode/edits/cancel/HiDPI checks, then full gates.
Activate `. /workspace/.toolchains/activate.sh`; serialize Playwright runners. No outside blocker known;
physical Windows and display-ruler accuracy remain explicitly unverified.

## DEV-06 final local acceptance checkpoint — 2026-10-13 JST

Branch `dev/dev-06-text-search-navigation`; base/last committed HEAD and origin/main at checkpoint
`dc401089ff12e193327a92025cb0306a11cfdeb5`. No DEV-06 remote branch/PR yet at that read; subsequent
Git commits/PR state supersede these pre-delivery values. Working tree contains the complete DEV-06
source/tests/docs, not unfinished experimental code. See `git status --short` for the exact file list.

Implemented/verified: TextLayer/native copy/Unicode/search/highlights/edit invalidation, navigation,
precision zoom/calibration, shared localized design, bounded queue/cache/DOM, all prior-feature regressions.
Final local PASS: frozen install, format/lint/boundaries/types,233TS/16Rust/70Browser (no retries), both
frontend builds and bundled native build,82 actual offline Linux GUI checks, advisory/local-only audit,
Viewer before/after + reading100/500/1000 + four existing-feature benchmarks. No known local error or
mandatory partial/unimplemented feature; physical Windows/ruler/assistive technology remains unverified.
Latest docs and CSS attribution are documentation-only after these behavioral checks.

Exact next action: final format/diff/staged review, conventional source commit, normal push and remote
SHA verification, create the sole DEV-06 PR, inspect all final-head GitHub checks including flaky output,
then merge commit only if green/mergeable/no blocker. Verify final main/two-parent merge/ancestry and
post-merge CI; retain DEV branch. Do not mark delivery complete while hosted checks remain pending.
Activate `. /workspace/.toolchains/activate.sh`; logs dev06-final-*.log; no local test/server left running.
GitHub permission works. DEV-07/installers/updater are not authorized. Prior partial entries are historical.
