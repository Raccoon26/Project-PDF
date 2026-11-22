# DEV-08 validation — IN PROGRESS

## Windows continuation — 2026-11-22 and 2026-11-23 JST

The resumed checkout retained 15 source, test and documentation changes. Format, staged-file review
and 28 focused integration tests passed before the DEV branch backup at
`dbb5c0db5363d35583d777cfefcb8ae06194d1bb`.

- The first user-assisted Windows/Tauri session opened a local 100-page synthetic PDF and published
  a copy through Save As. QPDF 12.4.2 accepts the output. Poppler 26.09.0 identifies a 120×80 RGB
  image with an alpha mask and an embedded Unicode CJK font. All 100 original headings are present.
  PDF.js reopens 100 pages and reads the Latin and Hangul entered during that session. All original
  page boxes and compressed content streams match the source, in page order.
- The first saved copy contains an image and Latin/Hangul text. The second user-assisted Windows
  session reopened that saved copy and published `windows-native-mixed-edited.pdf` with three blue
  vector rectangles and `Windows PDFNeko 日本語 한국어` on page 1. QPDF accepts it. Poppler independently
  renders the image and rectangles and extracts the exact added text. PDF.js reopens 100 pages,
  reports the image draw and extracts the exact text. The saved PDF still contains all 100 original
  page content streams in order and retains their page boxes. Evidence files are under
  `E:\PDFNeko-Dev\artifacts\native-validation`.
- The debug application restarted into the Korean WebView2 UI. Windows automation can read its
  accessibility tree. Automated clicks failed with `coordinate input geometry is unavailable`.
  Keep assisted GUI observations separate from automated Chromium tests.
- Windows logs, local synthetic inputs and saved test PDFs are under `E:\PDFNeko-Dev` and
  the E-drive checkout. The new host setup is in [Windows development](WINDOWS_DEVELOPMENT.md).
- Windows `cargo audit` reported an issue in the locked URL dependency and a Tokio advisory.
  The scoped updates address both. Three informational notices remain for Chrono, the
  proc-macro-error build dependency and an unused Linux GLib iterator. npm's existing high-severity
  gate passes with one low and two moderate findings reviewed under [dependency decisions](DEPENDENCIES.md).
- The first full Windows regression run exposed a Japanese crop dialog that inherited nowrap through
  the toolbar. Restricting nowrap to toolbar items allows the modal copy to wrap while retaining
  the horizontal toolbar. The original JA/KO dialog-width and focus-restoration assertions remain.
- Hosted Push CI for `dbb5c0d` reported the same failure at `geometry.spec.ts:298` on the initial
  run and its retry, with 99 other tests passing. No second hosted-only failure appeared in that run.
  The workspace fix exempts the dialog from toolbar whitespace rules. [Hosted E2E log](https://github.com/Raccoon26/Project-PDF/actions/runs/45035142128/job/137247110367)
- The corrective Windows `pnpm check:all` exited successfully, covering format, lint/boundaries,
  typecheck, both production builds, 283 TypeScript tests, 16 Rust tests and 100 Chromium E2Es.
  All four paired Windows benchmark cases and the conservative repeat passed resource checks.
  See [performance validation](DEV_08_BENCHMARK.md) for timing, CPU and working-set differences.
- The final continuation reproduced a 1920×1080 scroll jump when the object inspector resized the
  viewport just before the scroll frame was processed. The resize and scroll handlers now capture
  the current offset, and a horizontal-only layout change leaves the vertical offset alone.
  Five retry-free repetitions of the seven workspace, image drop and JA/KO dialog checks passed.
- Edge WebDriver 157.0.4341.60 on the bundled Windows application reported successful image choice
  and insertion, nudge, resize, rotation, Undo/Redo, shape width and ordering, and mixed-script text.
  The Windows PDF, image and Save As dialogs were operated through their accessibility fields and
  access keys. The resulting PDF reopened and rendered in the same app before document close.
  QPDF, Poppler and PDF.js independently confirmed the same image, vector paths and exact
  added text with the 100 original page streams and boxes preserved.
- The final scroll-corrected Windows build passed the complete native run again and preserved
  the move to page 100 immediately after reopening object properties. The app exited and a fresh
  WebView2 session started successfully. Its final test PDF includes Japanese, Korean, English and
  a combining acute accent. Poppler extracted the full phrase, PDF.js reopened the file and QPDF
  accepted its syntax and streams. Evidence is in `E:\PDFNeko-Dev\artifacts\native-validation`.
- Final Windows source checks passed with 283 TypeScript tests, 16 Rust tests and 100 full browser
  E2Es. The production Web and Desktop builds and the Windows Tauri no-installer build passed.
  The hosted Push, PR and post-merge Main gates are recorded by GitHub Actions.
- The historical Linux Poppler assertion passed unchanged on the rebuilt desktop in the hosted
  loopback-only WebKitGTK run. The graphic suite exposed a separate hit-testing defect. WebKitGTK
  returned the search toolbar at the center of the Add image button when the toolbar was a scroll
  container. Restoring normal toolbar wrapping restores the button as the hit target. Foundation
  CI now checks the real pointer activation and GTK picker before verifying the saved PDF.
  [Hosted Linux diagnostic](https://github.com/Raccoon26/Project-PDF/actions/runs/45057342816/job/137315376081)
- On narrow screens the wrapping toolbar can grow enough to cut the document viewport to 329 px
  at 390×844. The existing scrollable controls area is capped at 30% of window height at narrow
  widths so every tool remains reachable and the initial 390×844 document viewport is 473 px.
  The five workspace sizes and the virtual-scroll image-drop regression passed locally.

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

### Historical Linux recovery verification

Full Browser E2E 88/88 passed on system Chromium; six additional graphic-specific regressions
passed separately after that run. Tauri debug native build passed. Linux offline native graphic
flow passed 10 checks and evidence is in `docs/validation/dev08/`. The following existing native
text-editing suite failed its Poppler text assertion; root cause remains under investigation and
all subsequent native suites have not yet run. Initial graphic native test failed at a button
selector including an icon; the selector was corrected without weakening the output assertions.
Do not merge until the native text failure is resolved and required verification is complete.
