# DEV-08 — image and shape editing (2026-10-25 JST)

Authorized user scope, preserved acceptance index. Base DEV07 merge70b25c78fa0a668ffbbb5ab9da1193ff6966551d;
main CI40178090714 PASS. Existing cloud checkout is Linux, not local Windows. No DEV08 branch/PR
or uncommitted DEV08 work existed at intake. Old DEV07 draft remains preserved in stash.
No reset/clean/force/rebase/history rewrite; no DEV09/installer/updater/advanced source editing.

1. Recover actual Git, remote/main/PR/CI, versions and existing work. Read required project/DEV07/design
   documents and reuse logical pages, geometry, selection, Worker output and unified history.
2. Local PNG/JPEG/WebP insertion without replacing the PDF; select/move/resize/aspect lock/unlock,
   rotate/delete/duplicate/per-page placement/keyboard/Escape/Undo/Redo/save/reopen. Reject corrupt,
   unsupported/animated/URL input; protect decompression budgets and drag/drop semantics.
3. Preserve JPEG quality without repeated recompression; PNG alpha, orientation/color correct; local
   WebP conversion, actual reusable image XObjects, no whole-page rasterization or unnecessary EXIF.
4. Rectangle/ellipse/circle/line/one-way/two-way arrow, real vector output. Move/resize/endpoints,
   stroke/fill/no-fill/width/opacity/delete/duplicate/nudge/history. Validate geometry/arrowheads.
5. One coherent text/image/shape selection and contextual inspector. Mixed-object order: forward,
   backward/front/back; same preview/PDF order above existing content; reorder history included.
6. PDF source matrices shared with text: fit/manual/actual print, all rotations/Crop/Resize/UserUnit,
   nonzero origins/HiDPI/window/paper/blank/reorder; independent preview/output geometry tests.
7. Page duplicate/reorder/rotate/delete/extract/Crop/Resize/blank/Undo/Redo/SaveAs/reopen preserve all
   objects independently. Immutable image assets referenced without binary copies per history frame.
8. Preserve existing supported text/images/vector/resources/links/annotations/outlines/metadata;
   existing compatibility gates for unsafe signatures/encryption/forms/tagged structures. Independent
   qpdf/Poppler/PDF.js parse/render checks for pixels/alpha/vector/strokes/arrows/order/source bytes.
9. Shared official Professional90/Neko10 design, compact tool entry/context inspector, JA/EN/KO,
   keyboard/focus/IME/read-mode/nonconflicting shortcuts, responsive/forced-colors; feasible pen/touch.
10. Bounded file/pixel/decoded memory/cache/Worker/Blob URL, lazy decode, dedup, cancel/stale generation,
    resource cleanup/pressure errors; no PDF regeneration while dragging. Bench1/100/500/1000 pages,
    mixed/many/high-resolution/transparent assets, repeat history/replace,4x CPU; same-input baseline,
    CPU/heartbeat/heap/RSS where possible/output times; disclose measurement and hardware limits.
11. Inspect actual local OS/toolchain. Actual Windows/WebView2/native picker/drag/save/reopen/window/
    cancel/close only if available; Linux or Chromium is not Windows native proof. Hosted Linux gate required.
12. Local-only, no document/asset URL/network/cloud/ad SDK/data logging, preserve original files and
    Tauri least privilege. Reuse local adapters, no unreviewed parser; dependency/license/security review.
13. Keep every DEV00–07 viewer/open/password/pages/composition/geometry/conversion/text/font/reading/
    zoom/calibration/history/Web/native-output/security regression. Real mixed workflow browser/output
    tests, invalid input/cancel/cleanup/locales/accessibility and structural independent validation.
14. Preserve Node24 action, hydration/readiness/stream ownership; frozen install/format/lint/types/
    boundaries/TS/Rust/browser/production/native/offline/dependency/security/performance gates;
    individual/group/repeat tests with no failed/retry/flaky acceptance, no disabled assertions/sleeps.
15. Audit historical/current requirements, integration/edge cases/corruption/leaks/security/UX/docs;
    fix mandatory/serious defects, record explicit nonblocking future scope.
16. Update status/progress/architecture/release/resume/coverage/followup, DEV08 request/architecture/
    validation/benchmark, README and user guide. Preserve exact branch/SHA/status/tests/blockers/next
    steps at interruptions; verified checkpoints normal commit/push.
17. Final review/tests/commit/push/SHA/one PR; all final-head Push+PR jobs/logs/flaky/reviews/protection/
    conflict checks; normal Merge Commit only if complete; main SHA/two parents/main CI; retain branch.
    Final report features/formats/fidelity/integration/history/PDF/platform/perf/tests/security/limits/
    SHA/PR/merge/main/CI/tree. No advanced annotations/freehand/signatures/OCR/source rewrite/release.

Status: design and implementation IN PROGRESS. No DEV08 feature or validation is yet marked DONE.
