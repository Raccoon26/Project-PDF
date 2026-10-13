# DEV-06 — Text selection, search, navigation and precision zoom

Authorized 2026-10-13 JST. Base: DEV-05 PR #10, merge
`dc401089ff12e193327a92025cb0306a11cfdeb5`; main CI 38321157067 passed.
Branch: `dev/dev-06-text-search-navigation`. Preserve prior work; no reset/clean/rebase/force push.

This durable requirement index preserves the user's DEV-06 instruction. Implementation and executed
validation are tracked separately; an unchecked requirement must not be claimed complete.

1. Recover Git/status/diffs/remote/PR/CI; read mandatory project/DEV-05/design documents. Reuse existing
   ViewerController, PDF.js 6.4.299, scheduler, virtualized shared UI, editor IDs and generations.
2. Real PDF-coordinate Text Layer using supported PDF.js APIs: drag, native Ctrl/Cmd+C and context-menu
   copy, multiline and where feasible cross-page selection, JA/EN/KO, Unicode/fullwidth/ligatures/mixed
   fonts. Keep original copy text; reflect zoom/Crop/Rotate/Resize/UserUnit. Explain reading-order limits.
   Only mounted pages get text DOM; clean offscreen layers; no fake OCR. Explain scanned/no-text pages.
3. Whole-document search: query, progressive vs final count/current result, previous/next, actual-page
   navigation and precise highlights, close/reset, empty/no-match states. Compact toolbar; Ctrl/Cmd+F,
   Enter/Shift+Enter/Escape and natural focus return, scoped to active workspace.
4. Search matching: case insensitive English, Japanese/Korean, numbers/symbols, multiline/item-boundary
   words, normalized Unicode, fonts/sizes and rotated/cropped pages. Normalize only the matching view.
5. Bounded cancellable extraction/index/results, page/batch processing, UI/render priority, no all-page
   canvases. Cancel on query/document changes; release index on close. Explicit partial/limit/error state.
6. First/last/previous/next, valid direct page number, current/total, thumbnails and scroll sync. Reuse
   existing navigation. Search target must be visible. Invalidate on reorder/delete/duplicate/rotate/
   Crop/Resize/blank insertion/Undo/Redo using logical IDs/generation; no stale document targets.
7. Fit Width, Fit Page, 100%, manual percentage/input/buttons, distinct Actual Print Size. Preserve
   viewed page/position where possible; keep text/selection/highlights/geometry/thumbnail coordinates.
8. Actual Print Size interprets points/UserUnit with CSS pixels, OS/browser zoom/HiDPI limitations;
   local ruler-based calibration, persistence, change/reset, changed-display recalibration notice,
   honest estimated/previously-calibrated status in JA/EN/KO. Test A4/A3/Letter/custom, orientations,
   Crop/Resize/UserUnit, browser scaling/HiDPI. No unsupported physical-accuracy claim or print subsystem.
9. Reuse official design/tokens: Professional 90% + Neko 10%, compact responsive tools outside canvas,
   keyboard/focus/screen-reader live search state, accurate names, no duplicate canvas/text reading,
   forced colors and HiDPI. Do not claim full PDF/UA.
10. Preserve adaptive queue/memory/cache/first-page/cancel/canvas cleanup policies. Same-host before/
    after benchmarks: first page, text readiness, first/complete search, navigation/zoom, heap/DOM/
    canvases/close cleanup. Include 100/500/1000 pages, report regressions and limitations honestly.
11. Preserve DEV-00–05 Viewer/page management/Merge/Split/geometry/history/conversion/save/password/
    compatibility/design/locales. Search/copy/zoom must not mutate PDF, dirty state or history; retain
    close/mode-switch guards. Audit every historical requirement; fix mandatory defects before merge.
12. Local-only: no document/text/query/name/path/metadata network transfer, no new clipboard permission,
    ad SDK/cloud/OCR/upload/account/usage restriction. Keep CSP/Tauri scope; audit dependencies/licenses.
13. Execute frozen install, format/lint/boundaries/types, TS/Rust, full Browser E2E, Web/Desktop production,
    native build and feasible actual offline native GUI, dependency/privacy/security, benchmarks,
    accessibility/responsive/locales and existing regression. Test actual copied strings/results/
    coordinates, no-text PDFs, edits/invalidation, cancellation/replacement/cleanup. Never weaken tests.
    Windows/WebView2 and physical display validation require actual evidence; otherwise mark unverified.
14. Update status/progress/release/resume/coverage/follow-up/README and DEV-06 architecture/validation/
    benchmark. On interruption record branch/HEAD/remote/status/files/results/blockers/exact next action;
    safely commit/push verified checkpoints when possible.
15. Only after all mandatory gates: conventional commit, normal push/SHA check, one PR, final CI and
    conflict/protection checks, conditional merge commit, verify main/merge SHA and preserve DEV branch.
    No failed/pending checks, incomplete feature or safety blocker may be bypassed. No DEV-07/installers.
16. Final report: implementation, locales/a11y, calibration limits, performance/regression/tests/builds,
    actual GUI scope, remaining limits, docs, final commit/PR/merge/main SHA. Milestone completion does
    not end future maintenance; nonblocking refinements may follow, mandatory current scope may not.

## Confirmed continuation — 2026-10-13 JST

The subsequent user instruction reiterates this full scope and authorizes continuation of the existing
DEV-06 branch, not a restart. Additionally:

- Web PDF drag/drop was rechecked by the user and works. Do not label the earlier unconfirmed report a
  known defect or redesign input events. Retain and execute existing drop/replace regressions.
- Compare actual DEV-06 UI with docs/design/references and classify intentional usability differences,
  current mandatory gaps and future nonblocking refinements. Incremental design, not engine replacement.
- Inspect CI flaky results as well as failures; verify post-merge main CI where possible and clean Git
  state/retained DEV branch. No DEV-07, Windows installers or updater implementation.
