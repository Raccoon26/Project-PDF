# DEV-08 validation — IN PROGRESS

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
