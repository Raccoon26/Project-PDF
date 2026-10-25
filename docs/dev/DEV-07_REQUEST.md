# DEV-07 — PDF text insertion and editing tools

User-authorized 2026-10-13 JST. Base verified DEV-06 PR #11 merge/main
`bedc6b7d403dec37651b11a9fed2419eec0aa0a0`, post-merge CI38413928202 PASS.
Branch `dev/dev-07-pdf-text-editor`. Existing checkout clean; no prior DEV-07 branch/PR found.
No reset/clean/force/rebase/history rewrite. Preserve DEV00–06; no DEV08/installers/updater.

This durable index preserves the requested scope. Implementation and executed evidence are separate.

1. Inspect status/diffs/staged/HEAD/remotes/main/PR/CI; recover existing work. Read AGENTS, README,
   master/status/progress/architecture/release/resume/coverage/follow-up/design and DEV06/historical docs.
2. Reuse PDF.js Worker, ViewerController, PageEditor, mutation/output engines, geometry, virtualization,
   adapters and unified Undo/Redo. Preserve this instruction and per-requirement status.
3. Add-text mode; click a PDF page to place new text, edit input/multiple lines, select/edit again,
   move/resize/delete/duplicate, per-logical-page objects; save actual PDF and reopen. Existing source
   text editing is explicitly future scope; no decorative/nonfunctional controls.
4. Font choice/size/color/regular/bold/italic, left/center/right alignment, line spacing, automatic wrap
   and explicit line breaks. Contextual controls; preview/output spacing and glyph positions agree.
5. Embed licensed local fonts, validate missing glyphs and widths/styles, subset safely when supported,
   verify search/copy and cross-viewer compatibility. No silent replacement/drop or remote font API.
6. Real English/JA kana+kanji/KO hangul/numbers/symbols/fullwidth/halfwidth/mixed Unicode/combining/long/
   multiline input tests. IME Enter/Escape must not prematurely commit/cancel. Locale UI != glyph support.
7. Stable PDF/logical coordinates across fit/manual/100%/Actual Print Size, browser zoom/HiDPI/window,
   rotation/Crop/Resize/nonzero origins/UserUnit/portrait/landscape/custom paper. Reuse affine helpers;
   no double-applied transforms; preview and output have identical coordinate meaning.
8. Click select, double-click/clear edit action, drag move/resize, Delete/Backspace, Escape cancel/deselect,
   keyboard nudges, normal typing, explicit Apply/Cancel, visible handles/focus, narrow UI. Reading mode
   and editing mode must not steal each other's native text selection/pointer/keyboard behavior.
9. Unified bounded history for add/content/style/move/resize/delete/duplicate; one edit transaction,
   not every keystroke/drag frame. Stable page IDs; reorder/delete/duplicate/rotate/Crop/Resize/blank/
   extract/Save As/Undo/Redo carry independent correct text instances and dirty protection.
10. Real vector PDF text content with embedded fonts, positions/page order/search/copy; preserve existing
    text/images/vectors/resources/boxes/annotations/links/outlines/metadata. No whole-page rasterization.
    Keep fail-safe gates for forms/signatures/certification/encryption/tagged/unknown unsafe structures.
    Independent reparsing and cross-renderer output validation before success; never claim UI-only output.
11. Shared Web/Desktop Professional90% + Neko10% design, contextual controls, clear workflow, JA/EN/KO,
    responsive/keyboard/focus/accessibility. Compare actual UI to refs; document intentional differences,
    shortcomings/follow-ups. No broad engine redesign for style.
12. Bounded queue/cache/memory/adaptive concurrency/first-page/virtual DOM/cancellation/Worker+Canvas cleanup.
    Lightweight text objects during edit; no entire-PDF regeneration per keystroke/drag frame. Measure tool
    entry/input/move/zoom,1/dozens/many objects,100/500/1000 pages,export time/bytes/font bytes/memory/cleanup.
    Same-environment baseline where possible; never sacrifice output or glyph accuracy for speed.
13. Local-only: no document/input text/names/paths/metadata logging or network transfer, backend/external
    editor/font/OCR API, ad SDK/watermark/paywall. Review dependency purpose/license/security/offline/bundle/
    desktop/maintenance. Network/ad/update modules receive no document information.
14. Preserve full DEV00–06 viewer/open/close/replace/password/virtualization/page management/composition/
    geometry/history/conversion/reading/search/highlights/navigation/calibration/Web/native output.
    New text and old TextLayer coexist correctly; pre/post-save search updates and dirty guards work.
15. Focused actual output tests: add/multiline/JA-KO-EN/Unicode/IME/styles/move/resize/delete/duplicate/
    history/page edits/geometry/UserUnit/zoom/save/independent parse+render/search+copy/font embedding/
    glyph coverage/large PDFs/cancel/error/replace/close. Inspect actual PDF content/positions/fonts/count.
16. Full gates: frozen install, format/lint/types/boundaries, TS/Rust/browser, Web/Desktop production,
    native build/feasible offline native GUI, output/structure, local-only/security/dependency/performance,
    accessibility/responsive/locales and all existing regressions. Baseline233TS/16Rust/70browser/82Linux
    is not DEV07 evidence. Never disable/weaken failures. Windows/WebView2/low-spec only if actually run.
17. Historical DEV00–07 audit for omissions/partial/integration/edge cases/corruption/security/performance/
    leaks/UX/a11y/i18n/tests/docs. Fix current mandatory and discovered serious prior defects; keep future
    advanced source-text editing separate from fully editable newly-added text before save.
18. Update request/status/progress/master(ifneeded)/architecture/release/resume/coverage/follow-up,
    DEV07 architecture/validation/benchmark/user guide/README. On interruption record branch/HEAD/remote/
    status/completed/partial/missing/tests/CI/errors/blockers/exactnext; safely commit/push checkpoints.
19. After all mandatory gates: selfreview/conventional commit/normal push/SHA/one PR/exact-head CI including
    flaky/conflict/protection/review checks; merge commit only if all pass, verify main/merge/postmergeCI,
    preserve DEV branch. Do not merge unsafe/unverified output or failed mandatory checks.
20. Report functionality/fonts/output/coordinates/history/integration/UI/design/performance/compatibility/
    tests/CI/Windows limits/remaining limits/final DEV SHA/PR URL/merge/main/cleanliness. No DEV08,
    advanced editing of original PDF text, Windows installer or updater without separate instruction.
