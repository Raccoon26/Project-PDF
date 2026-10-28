# DEV-08 validation — IN PROGRESS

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

Mandatory acceptance remains open; implementation is not release validation.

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
