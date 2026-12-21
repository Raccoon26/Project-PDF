# Interruption / resume protocol

## BETA-04 limited public release

Inspect `dev/beta-04-release-record`, `dev/beta-04-release-preparation`, `git status`,
`.dev/logs/beta04-*.log` and `.dev/logs/beta04-storage-start.json`.
Version `0.1.0-beta.4` is a [limited public prerelease](https://github.com/Raccoon26/Project-PDF/releases/tag/v0.1.0-beta.4).
Beta 1–3 remain available. The release tag targets `7b2281f4`, while the
verified package build commit is `7821d99`.
The foundation gate, package build, exact Beta 3 upgrade, installation
cancellation/recovery, installed layout/batch OCR, native redaction and
Defender scan passed. The clean build checkpoint is `7821d99`, and the
verified installer is in `.dev/artifacts/beta04/offline` (see
`BETA_04_VALIDATION.md`). Preserve this exact package. All installed PDF/OCR
regression paths, the 12-case business OCR corpus, three encoded-CID
redactions, 31-minute sustained OCR lifecycle, independent-reader copies,
matched performance, Defender and storage audit completed. The test app was
uninstalled and the synthetic user PDF was preserved. The soak report is
`.dev/test-output/beta04-ocr-soak/1797779943083/report.json`. Local acceptance
is READY_WITH_LIMITATIONS. All five applicable hosted checks passed and
PR #52 merged. After owner approval, the five draft assets were verified
and the release was published. Each public download was streamed and
matched to the original files. Use `.dev/logs/beta04-public-*.json` and the
[published release record](WINDOWS_BETA_04.md) to verify those results.
The final publication state is LIMITED_RELEASE_PUBLISHED. The external
`E:\PDFNeko-Dev` and `E:\.pnpm-store\v11` inventories are read-only.
Website deployment, external development-folder cleanup and DEV-25 require
separate authorization.

## DEV-24 layout and batch

Inspect `dev/dev-24-advanced-ocr-layout`, `git status`,
`.dev/logs/dev24-*.log` and [the validation record](DEV_24_OCR_LAYOUT.md).
The focused test and layout Browser E2E logs preserve earlier failures.
The latest `pnpm check:all` passed 608 tests in the scoped Windows environment
(`dev24-check-all-final-ui.log`). Product commit `977169d` passed installed
offline layout and standard multilingual checks. The verified internal QA
installer is under `.dev/artifacts/dev24-layout/offline-qa-final`. Matched
performance and independent redaction evidence are in the DEV-24 record.
The final package/input diff and storage inventory passed, with remaining
storage and recognition limitations documented. The next steps are hosted
Push/PR Foundation and Windows Packaging checks, applicable review and rules,
and the post-merge Main checks. Use `pnpm check:all` again if
product inputs change. The benchmark scripts are
`tests/performance/dev24-layout-accuracy.mjs`, `dev24-layout-feedback.mjs`
and `tests/native/windows_ocr_layout.mjs`. Preserve Beta 3, the verified QA
evidence and reserved quarantine. No DEV-25 or public Beta 4 publication
is authorized.

## DEV-23 searchable PDF

Inspect `dev/dev-23-searchable-pdf`, `.dev/logs/dev23-*.log` and the
[searchable PDF record](DEV_23_SEARCHABLE_PDF.md). Product head `a362228`
passed 583 local tests, both hosted Foundation runs and PR Windows
Packaging. The final installed Windows workflow and performance run passed.
The package inputs are in `.dev/logs/dev23-row-final-package-inputs.json`.
The shadow recognition limitation reproduced on the matched DEV-22/23
native apps. Local acceptance is READY_WITH_LIMITATIONS. PR #50's original
Linux Poppler failures were resolved by preserving printed-row order across
OCR fragments, with the exact extraction and partial redaction assertions
retained. Inspect `dev23-row-fix-check-all.log`, `dev23-row-final-native.log`,
`dev23-row-final-performance.log` and the actual final PR/CI and rules before
merging. After merging, check Main Foundation and Windows Packaging CI and
synchronize Main by fast-forward. Repeat `pnpm check:all` when product
inputs change. Serve the production web build on port 4430 and run
`node tests/performance/dev23-searchable-app.mjs` for a matched performance
run. The verified QA installer is under
`.dev/artifacts/dev23-searchable/offline-qa-row-final`. Preserve the
published Beta 3 and existing evidence.

## DEV-22 OCR preprocessing

Inspect `dev/dev-22-ocr-preprocessing`, `git status`, and `.dev/logs/dev22-*.log`
before rebuilding. The unchanged DEV-21 accuracy comparison is already stored
in `.dev/benchmarks/dev22-ocr/dev21-accuracy.json`. Do not replace it with a
DEV-22 build. Run `pnpm check:all` in the scoped Windows shell. Serve the
production Web build on port 4430 and run `node tests/performance/dev22-ocr-accuracy.mjs`
for the candidate and `node tests/performance/dev20-ocr-app.mjs --preprocessing`
for timing. Run `node tests/native/windows_ocr_multilingual.mjs --preprocessing`
against the installed offline QA build. Preserve the published Beta 3.

## DEV-21 multilingual OCR

Inspect `dev/dev-21-multilingual-ocr`, local source changes and
`.dev/logs/dev21-*.log` before rebuilding. The measured Fast/Best
comparison and remaining accuracy limits are in [DEV-21 OCR](DEV_21_OCR.md).
Run the full gate in the scoped Windows shell, check the offline package,
and execute `node tests/native/windows_ocr_multilingual.mjs` against its
installed app. Preserve the existing Beta 3 and the DEV-20 evidence.

## DEV-20 local OCR

Inspect `dev/dev-20-local-ocr`, the working tree, `.dev/logs/dev20-*.log`
and [DEV-20 validation](DEV_20_VALIDATION.md) before rebuilding. The
production Browser E2E subset is `pnpm exec playwright test tests/e2e/ocr.spec.ts`
after both frontends are built. Synthetic files and measurements are in
`.dev/benchmarks/dev20-ocr`. The local QA setup belongs under
`.dev/artifacts/dev20-ocr`. Preserve the previously published Beta 3 and
its verified artifacts.

## DEV-19 Beta 3 prerelease

DEV-19 used `dev/dev-19-beta-03-release-preparation` from Main `f517643`.
The verified Beta 2 installer at `.dev/artifacts/beta02/offline` serves as
the upgrade reference. The checkout-local Beta 3 release artifacts are
under `.dev/artifacts/beta03/offline`. Read `.dev/logs/dev19-*.log` and the
[acceptance record](DEV_19_VALIDATION.md) for the original validation.
The approved prerelease and tag are public. Separate approval applies to
website publication. [GitHub prerelease](https://github.com/Raccoon26/Project-PDF/releases/tag/v0.1.0-beta.3)

The clean package source checkpoint is `52ce7a5`. Read
`.dev/logs/dev19-exact-native-status.json` for installed workflows and
`.dev/logs/dev19-exact-native-soak.log` for the same-package resource run.
The soak runner writes `dev19-exact-native-final-status.json` after
removing its scoped test installation. Keep the checksum already passed by
the installed suite. A package metadata or documentation change can be
verified without regenerating the unchanged Setup payload.
Use `.dev/logs/beta03-release-public.json` for the public attachment and tag
verification and `.dev/logs/beta03-previous-releases.json` for the earlier
release snapshots.

## DEV-18 performance

Use `dev/dev-18-perf-01` from Main `1126683`. Inspect the current Git diff
and `.dev/logs/dev18-*.log`. The DEV-17 baseline frontend copies are in
`.dev/build/dev18-dev17-baseline`. Reuse the five-run comparison and keep
each Playwright run in its own scoped Windows session. The focused check
is `pnpm exec playwright test redaction.spec.ts document-security.spec.ts
compression.spec.ts interaction.spec.ts lifecycle.spec.ts` after building
both frontends. Use the [validation record](DEV_18_VALIDATION.md) for the
full local and hosted gates. The last local Foundation run passed 540
tests. The actual Windows workflows completed with independent PDF
evidence under `.dev/logs/dev18-native-*.log`. The final repeated
interaction statistics and storage snapshot are under `.dev/logs`.
Find the delivery PR from the exact branch HEAD before repeating GitHub
checks or undertaking another milestone.

## DEV-17 permanent redaction

Use `dev/dev-17-redaction-sanitization` from Main `08f6739`. Inspect the
current diff and `.dev/logs/dev17-*.log` before repeating previous work.
Build both frontends in scoped Windows development, then run
`pnpm exec playwright test redaction.spec.ts` and
`pnpm exec vitest run tests/integration/redaction.test.ts`. Reuse the
existing QPDF and Poppler tools. The packaged-assets Windows test uses
`node tests/native/windows_redaction.mjs` with `PDFNEKO_NATIVE_EXE`.
The local aggregate passed 537 tests. Its record is
`.dev/logs/dev17-acceptance-gate.log`. Use the exact DEV head for hosted
Push Foundation, PR Foundation and PR Windows Packaging. Check applicable
review rules and both Main workflows after the merge. See the
[validation record](DEV_17_VALIDATION.md).

## DEV-16 PDF security

Use `dev/dev-16-encryption-permissions-metadata` from Main `056d8eb`. Inspect
the current diff and `.dev/logs/dev16-*.log` before rerunning a build. Run
`pnpm exec vitest run tests/integration/document-security.test.ts` and
`pnpm exec playwright test document-security.spec.ts` after the production build.
Use `node tests/native/windows_security.mjs` in the scoped Windows environment
with `PDFNEKO_NATIVE_EXE` set to the packaged-assets debug build. See the
[validation record](DEV_16_VALIDATION.md) and [benchmark](DEV_16_BENCHMARK.md).

## DEV-15 PDF compression

Use `dev/dev-15-pdf-compression` from merged DEV-14 `67cbeaf`.
Inspect staged and unstaged changes and `.dev/logs/dev15-*.log` before
repeating validation. The [validation record](DEV_15_VALIDATION.md)
captures the checkpoints. Run
`pnpm exec vitest run tests/integration/compression.test.ts` and
`pnpm exec playwright test compression.spec.ts` after a production build
using the scoped Windows environment. Use `pnpm check:all` for Foundation,
then review the exact branch and PR CI plus applicable review rules.

The HiDPI preview follow-up uses `fix/dev-15-compression-preview-hidpi` from
the DEV-15 merge `e27658b` (PR #39). The focused command is
`pnpm exec playwright test compression.spec.ts --grep 'high DPI compression preview'`.
Use `.dev/logs/dev15-hidpi-check-all.log` for the full local gate.

## DEV-14 advanced AcroForms

Use `dev/dev-14-advanced-forms-compatibility` from DEV-13R Main `080484c`.
Inspect staged and unstaged diffs and check `.dev/logs/dev14-*.log` before
repeating a build. Use the scoped [Windows development](WINDOWS_DEVELOPMENT.md)
setup with the installed QPDF and Poppler executables. Run
`pnpm exec vitest run tests/integration/forms.test.ts tests/integration/form-structure.test.ts`
for PDF-byte tests and `pnpm exec playwright test forms.spec.ts page-management.spec.ts`
after a production build. The tracked acceptance commands and remaining
gates are in [DEV-14 validation](DEV_14_VALIDATION.md). Preserve PR #37, the
Beta releases and the previous DEV's storage evidence.

## DEV-13 AcroForms

Use `dev/dev-13-acroforms` from merged DEV-12B `a974f84` (PR #36). Review
the index, working diff and [validation record](DEV_13_VALIDATION.md).
`df501f8` preserves the original recovery input. Follow the scoped Windows
setup. Run `pnpm exec vitest run tests/integration/forms.test.ts tests/integration/form-structure.test.ts`
for a narrow check, or build and run `pnpm exec playwright test forms.spec.ts page-management.spec.ts composition.spec.ts`.
Use `pnpm check:all` for the complete local gate. Native evidence belongs
in `.dev/test-output/dev13-native`. The form compatibility matrix tracks
product gates separately from external reader and device coverage.

## DEV-12B interface polish

Use `dev/dev-12b-ui-completion` from merged DEV-12A `5e84523`. Review Git and
`.dev/logs/dev12b-*.log` first. The exact baseline Web build is stored in
`.dev/artifacts/dev12b-base-web`; captures, performance samples and controls
are under `.dev/test-output/dev12b`. See [the gate record](DEV_12B_VALIDATION.md).

## DEV-12A shared interface

Use `dev/dev-12a-global-ui-ux` from Main `ddcbcc2`. Inspect Git status and the
[validation record](DEV_12A_VALIDATION.md), then read the current
`.dev/logs/dev12a-*.log` files before rerunning a build. Synthetic screen
evidence and control inventories are under `.dev/test-output/dev12a`.
Use the scoped environment, existing PDF validators and native fixture scripts.

## DEV-12 signatures

Use `dev/dev-12-signatures` from Main `47f0ccc`. Read the staged and unstaged
diff and [validation record](DEV_12_VALIDATION.md) before repeating work. Local
logs start with `.dev/logs/dev12-`. Use the scoped Windows environment and
existing qpdf and Poppler before rerunning `pnpm check:all`. The final local
gate passed 444 tests. Check exact-head Push, PR and Main Actions on the
delivery PR before rerunning jobs. Preserve the existing Beta releases and
keep private keys out of Git.

## DEV-11 page decorations

Use `dev/dev-11-watermarks-page-numbers` from Main `f4995fa`. Inspect staged
and unstaged changes first. Read `.dev/logs/dev11-*.log`, the
[validation record](DEV_11_VALIDATION.md) and [measurements](DEV_11_BENCHMARK.md)
before rerunning checks. Reuse the scoped Windows setup and existing PDF tools.
Verify the exact branch and PR checks, real branch rules and Main checks before
changing delivery status. Preserve the existing Beta releases.

## DEV-10 navigation

Use `dev/dev-10-links-outlines-labels` from Main `d3c2f48`. Inspect the local
staged and unstaged diff before changing code. Use the scoped Windows environment
and inspect `.dev/logs/dev10-*.log` and the focused Playwright results before
rerunning the full gate. Local acceptance passed. Start with the exact-head
GitHub checks before merging. The [DEV-10 record](DEV_10_VALIDATION.md)
captures the executed checks and compatibility limits.

## DEV-09 annotations

Use `dev/dev-09-annotations-ink`, based on Main `a2df020`. Inspect the staged and
unstaged diff and `.dev/logs/dev09-*.log`. Read [DEV-09 validation](DEV_09_VALIDATION.md)
before running another build. The working browser fixtures and actual Windows Save As
outputs are in `.dev/test-output/dev09-*`. Full local and GUI acceptance passed.
Check the PR and latest branch/Main CI before changing delivery state. Keep existing
Beta artifacts and Git history.

## Windows Desktop BETA-02

Resolve the checkout with `git rev-parse --show-toplevel` and apply the
[Windows development setup](WINDOWS_DEVELOPMENT.md). Read the BETA-02 acceptance and
storage reports under `.dev/logs` and the package manifest under
`.dev/artifacts/beta02/offline`. The tested image correction comes from `a1a5287`.
Reuse the good Windows 10 results for that exact installer and inspect any later product
diff before treating its acceptance as current.

Use the existing `dev/windows-beta-hardening` checkout from Main `754d6e6` and
[PR #27](https://github.com/Raccoon26/Project-PDF/pull/27). Inspect local and remote Git,
the `beta02-release-handoff.json` report under `.dev/logs`, and the package manifest.
The owner approved a limited public prerelease for Windows 10 Pro x64 with existing
WebView2 Evergreen. Verify exact-head Push and PR checks and applicable GitHub rules.
After the normal merge, verify both Main workflows and publish the exact accepted package.
If the release already exists, verify its tag and hosted asset digests before proceeding.

Windows 11, Arm64, low-memory testing and clean offline setup without WebView2 remain
follow-up compatibility work. The failed LTSC trials and their guest logs are retained.
Keep the Windows 11 IoT download in `.dev/downloads/quarantine` after its official
checksum comparison failed. Use verified media or a licensed device for future QA.
See the [BETA-02 evidence](WINDOWS_BETA_HARDENING.md) for release and follow-up details.

## Windows Desktop Beta

Check out the existing `dev/windows-desktop-beta` branch in `E:\Project-PDF` after checking
the working tree and exact refs. Its base is DEV-08 merge `8ce207b`. Use the environment and
reproducible packaging commands in [Windows Desktop Beta](WINDOWS_BETA.md). Inspect the Windows
package manifest and `E:\PDFNeko-Dev\logs\windows-beta-*` before repeating installation or
checks. Keep existing test output directories and use a new one for each installer candidate.
Resume the unchecked delivery stages in the [release checklist](../RELEASE_CHECKLIST.md).

## DEV-08 Windows continuation — 2026-11-22 and 2026-11-23 JST

Use the existing `dev/dev-08-image-shape-editor` checkout on E. The Windows workspace recovery
was pushed as `dbb5c0d`. Check current Git status and the branch SHA before making further
changes. The Windows environment script and exact tool paths are in
[Windows development](WINDOWS_DEVELOPMENT.md).

Consult [DEV-08 validation](DEV_08_VALIDATION.md) for the Windows test and independent PDF results,
and [DEV-08 benchmark](DEV_08_BENCHMARK.md) for performance evidence. The saved synthetic artifacts
and build logs live under `E:\PDFNeko-Dev`. Use `pnpm check:all` and the Windows no-installer
Tauri build to verify the current code, then check exact-head Push and PR CI. Use only a merge commit
after the required checks and reviews and verify CI on the merged Main SHA.

## DEV-08 workspace recovery — 2026-10-28 JST

This execution workspace differs from the prior session: the prior uncommitted DEV-08 edits,
local DEV07 stash and `/workspace/.toolchains/dev08-*` logs were not present. We did not delete
or reset them. The only recoverable DEV-08 checkpoint is remote branch
`dev/dev-08-image-shape-editor` at `cb7927d189f4926244fde9d00cd2e10308957c45`, based on
main `70b25c78fa0a668ffbbb5ab9da1193ff6966551d`; push CI 40183801297 passed for that
checkpoint only. No DEV-08 PR exists. Earlier local validation claims below cannot be repeated
from their missing logs; re-run and preserve new evidence before acceptance. The working tree
contains new recovery fixes and tests; inspect `git status` before continuing. Current work is
in progress: native image picker, image metadata safety, object selection and draft recovery,
independent PDF validation and memory-lifetime review. Full performance, browser/native,
security and final exact-head Push/PR CI gates remain open; do not merge yet. Actual Windows
GUI is unavailable in this Linux environment. Next: finish current focused fixes, run typecheck,
lint, focused TS and browser tests, followed by all required gates and documented benchmarks.

## DEV-08 — IN PROGRESS (2026-10-25 JST)

Branch dev/dev-08-image-shape-editor, base main70b25c78fa0a668ffbbb5ab9da1193ff6966551d.
DEV07 PR20/main CI40178090714 PASS, preserved; no prior DEV08 branch/PR/work at recovery.
Actual environment Linux: Node24.19.0/pnpm11.19.0/Rust1.94.0, CI Chromium153 and system Chromium154.
This is not Windows/WebView2. No environment initialization error; old DEV07 stash retained.

Implemented first shared slice: graphic objects + immutable image assets + mixed order, existing
PageEditor history/resize clips, PNG/JPEG/WebP local Worker admission, JPEG metadata removal without
DCT recompression, PNG metadata filtering/alpha, ICC output, vector rectangle/ellipse/line/arrows,
shared text/graphic selection/drag/resize/nudge/Inspector, endpoints/order/rotate/aspect/drafts.
Preview Blob URL sharing and bounded asset/preview budgets are being reviewed; no full PDF per drag.

Evidence: focused output/history5 + existing text-output12 PASS; full TS268/typecheck/lint/boundaries
and both production builds PASS before the last small preview ownership/budget correction. Four new
real-browser mixed/shape/JPEG/WebP save/reopen cases PASS, existing text10 passed during initial run.
Initial browser run2 failures exposed placement interception by existing objects; explicit tool-entry
placement priority corrected it. A second case needed reselecting a restored object after Undo;
no assertion was removed and no failed execution is counted as passing. Logs dev08-* in .toolchains.

NOT DONE: final coordinate/cross-renderer pixel/order/alpha proof; asset adversarial/error/cancel/retry/
close coverage; graphic pointer endpoint/resize and page operations matrix; JA/EN/KO/narrow/forced colors;
resource/1/100/500/1000-page matched benchmarks; full historical gates/E2E/native/security/dependency
review; final docs/requirements audit and Git delivery. No DEV08 PR/merge claim.

Next: finish focused edge/output/UI validation and self-review of asset lifetime/admission, then full
check:all/native/offline/benchmark/security; preserve verified checkpoints by normal commit/push.
Never discard current work or replay the older DEV07 stash. No future DEV/installer/updater/release.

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

## DEV-07 delivery checkpoint — 2026-10-23 JST

Inspect Git before trusting this dated record. Branch dev/dev-07-pdf-text-editor; latest pushed source
2631b5ee11d7b6d657b542f5410968d1d271210e. PR #20 stays the sole PR. Source push39920523885 and
PR39920528983 both pass263/16/82 and native build; full logs show no Node20/DEP0169 and warm caches.
Uncommitted final readiness regression/docs/reports add the83rd browser case. Full83 passes twice
independently; final core12, post-edit10, readiness10 and resource benchmarks3 pass. No retry/flaky
acceptance. Failed earlier runs remain in CI recovery and ignored dev07-*.log.

Current required next work: inspect final diff/stage for outputs/secrets, format documentation,
conventional checkpoint and normal push; verify remote SHA; inspect every exact-head Push+PR job,
log and annotation. Only after all conditions pass, merge PR #20 with a merge commit/expected head,
verify main SHA/two parents/post-merge main CI and preserve the DEV branch. No reset/clean/rebase/
force push, duplicate PR, next DEV, installer or release. Do not call a passing PR run sufficient.

Final local evidence logs: dev07-final-83-browser-{1,2}.log, dev07-final-core-12.log,
dev07-resumed-post-edit-10.log, dev07-ready-stages-10.log, dev07-final-resource-benchmarks.log and
dev07-resumed-source-263.log. Actual reports: docs/benchmarks/dev-07-final-*.json. No intentionally
running Playwright/server/native process remains after these commands. Never overlap browser writers.

Both source and browser gates need independent Python/QPDF/Poppler in the same terminal process.
Prepared tools are in $env:TEMP/pdfneko-dev07-tools, Python runtime under the Codex runtime cache;
set PATH/PYTHONHOME and verify python3 --version, qpdf --version, pdftotext -v before invoking gates.
Per-process settings do not persist between tools. Windows Store aliases are not Python validators.
Native Windows Rust/Tauri is blocked by missing MSVC link.exe; Linux hosted16/build pass. Fresh native
GUI/WebView2, physical IME/manual assistive technology are unverified, not inferred from Chromium or
historical Linux92. Remaining external notices/security INFO are classified in DEV_07_CI_RECOVERY.md.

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

Fresh Linux delivery verification, 2026-10-25 JST: frozen install and rebuilt Tauri executable PASS.
All seven actual offline GUI suites PASS92/92 (text10, reading13, viewer10, pages16, composition15,
geometry15, conversion13), with empty external routes and independent saved-output checks. Reports
refreshed in docs/validation/dev07; logs dev07-delivery-{install,native-build,offline}.log. This
updates the earlier historical-only Linux note; Windows/WebView2/physical hardware remain unverified.

### Recovery work and validation (2026-10-28 JST)

- HEAD and remote: `cb7927d189f4926244fde9d00cd2e10308957c45`; main
  `70b25c78fa0a668ffbbb5ab9da1193ff6966551d`. New recovery changes are uncommitted; use
  `git status --short` for the precise list. No PR or merge.
- Restored native local picker with pre-read limits, unified placement and draft recovery, image
  asset history reachability, JPEG private APP2 filtering, and collision-safe output verification.
- Frozen install, format/lint/typecheck/boundary/build and 283 TS tests passed; Rust checks and
  16 tests passed. Focused Chromium 15 passed before a final locale-string change; independent
  qpdf/Poppler geometry/alpha/order and metadata/lifetime tests passed. pnpm audit initially found
  13 issues, then passed after targeted compatible transitive fixes; see `pnpm-workspace.yaml`.
- Same-host benchmark normal and 4x CPU repeat passed; raw evidence and caveats are in
  `docs/DEV_08_BENCHMARK.md`. Full Browser E2E was running when this record was written; inspect
  `/workspace/.toolchains/dev08-recovery-full-e2e.log` before claiming its result.
- Remaining: full E2E result, bundled native build and offline GUI (Windows remains unverified),
  additional coverage/accessibility/memory/security and historical audit, documentation, final
  review, normal commit/push and exact-head Push+PR CI. No automatic merge until all pass.

### Latest recovery verification

Full Browser E2E 88/88 passed on system Chromium; six additional graphic-specific regressions
passed separately after that run. Tauri debug native build passed. Linux offline native graphic
flow passed 10 checks and evidence is in `docs/validation/dev08/`. The following existing native
text-editing suite failed its Poppler text assertion; root cause remains under investigation and
all subsequent native suites have not yet run. Initial graphic native test failed at a button
selector including an icon; the selector was corrected without weakening the output assertions.
Do not merge until the native text failure is resolved and required verification is complete.
