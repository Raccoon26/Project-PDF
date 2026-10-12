# PDFNeko DEV-05 — Local image conversion + Web/Windows design unification + feature-level performance foundation

**Execute this as a Codex development instruction only when the user explicitly authorizes starting DEV-05.** The attached PNG files and `PDFNEKO_DESIGN_SYSTEM.md` define the agreed _design direction_; they are not runnable code or evidence of implemented features.

No hard time limit. Follow the defined completion conditions. Correctness, interoperable output, security and genuinely usable UX outrank schedules or usage limits.

## 0. Verify Git / project truth before any modifications

Repository: `Raccoon26/Project-PDF`. DEV-04 was merged in PR #9 as merge commit `15ff40dbb74b58b425b8d89fbc781c9a3d369b8e` (verified 2026-10-12). This commit is the _expected starting baseline_, not a license to disregard later main changes.

Inspect `git status`, `git diff`, `git diff --staged`, branch, HEAD, upstream and `origin/main`; `git fetch` safely; validate the DEV-04 merge ancestry and that any future commits are preserved. Read `AGENTS.md`, `README.md`, `PROJECT_MASTER_SPEC.md`, `ARCHITECTURE.md`, `PROJECT_STATUS.md`, `DEV_PROGRESS.md`, `RELEASE_CHECKLIST.md`, `docs/RESUME.md`, `docs/REQUIREMENTS_COVERAGE.md`, `docs/PDFNEKO_FOLLOWUP.md` and all DEV-04 handoff/geometry/validation docs. Read the existing engine and output interfaces; no reimplementation of completed DEV-00–04 features.

If DEV-05 work already exists, **resume and audit it** rather than creating another branch. Otherwise create `dev/dev-05-image-conversion-design` from the latest verified stable `main`. Add this command as `docs/dev/DEV-05_REQUEST.md` and capture its requirement-by-requirement coverage.

## 1. Primary functional deliverables — REAL image conversions, completely local

### A. Image → PDF

- Browser and Desktop: local JPEG / PNG / WebP inputs, multi-file picker/drop, add/remove, explicit order/reorder, orientation and page sizing (A4/Letter/original/custom where applicable), fit/contain vs fill/crop behavior with truthful previews, margins, preserving original dimensions/aspect ratio by default.
- Apply EXIF orientation correctly for supported JPEGs, preserve transparency where the PDF format supports it, handle color management deliberately, avoid needless recompression/quality loss; document when conversion/re-encoding is necessary.
- Generated PDF must have correct page order, sizes, orientation, valid image appearance, no blank output, and reopen correctly in both PDF.js and an independent parser (`qpdf` where appropriate). Keep original input files unchanged.
- Unsupported, animated, corrupt, deceptive, overly large or memory-exhausting inputs must have localized actionable errors. Do not silently pretend to support HEIC/TIFF/GIF or multi-frame content until implemented and validated.
- Reuse the synthetic blank-page and existing PDF composition/page geometry model when genuinely safe; do not fork a parallel PDF writer or break existing editable page semantics.

### B. PDF → PNG / JPEG / WebP

- Web and Desktop: select all/current/selected/range of pages, format, export size or DPI and relevant quality options. Correct page rotation, crop/visible box, UserUnit and page numbering; transparent page backgrounds in PNG/WebP where supported, explicit opaque background when JPEG.
- Use the existing tested PDF.js/renderers and isolated job/worker boundaries; do not mutate the source PDF. Conversions are raster _output on user request_, not an excuse to flatten original editable PDFs.
- Single output: real local image download/Save As. Multiple pages: browser local ZIP with verified contained files; Desktop safe folder output through existing native grants/no-clobber/partial publication semantics.
- Validate pixels/dimensions/mime/extension/decoding/ZIP CRC/output counts/filenames. Compare rendered content against independent expected fixtures including rotation, crop, transparency and color edge cases.
- Password-protected PDFs must reuse existing viewer behavior and safety gates. Never transmit document bytes to any network service.

### C. Jobs, UX, safety

- Clearly visible input/output previews, ordered pages, plain-language units, progress/status/cancel, correct completion/download, recoverable errors, no misleading button states; OS dialog cancellation must be harmless.
- Bounded queues and memory; abort lengthy jobs and clean up `Blob` URLs, canvases, Workers, temp files and native grants. Verify no partial success claim on failed validation. Native output is not claimed fully batch-atomic if existing architecture only provides per-file atomicity.
- Large input/resource limits must be truthful and measured. Never simply disable a core feature for low-spec devices when a safe fallback is available. Do not silently lower image quality or DPI to satisfy a budget.

## 2. Agreed PDFNeko design system — starts now, not retroactively in DEV-04

Read the attached `PDFNEKO_DESIGN_SYSTEM.md` and PNG references:

- `01_Web_Home.png` — file-open hero, tool discovery, privacy message.
- `02_PDF_Workspace.png` — contextual toolbars, document canvas, thumbnails, inspector, save.
- `03_Merge_Split_Workspace.png` — source/page order and clear output.
- `04_Windows_Desktop.png` — denser native tool workflow and local output.

Copy the provided Markdown into the repository at `docs/design/PDFNEKO_DESIGN_SYSTEM.md`, and retain reference images under `docs/design/references/` (verify binary size, license/ownership, repo hygiene). Record in docs which reference version was used.

Implement stable shared design tokens, accessible common controls and incremental migration of Home, PDF workspace, Merge/Split, newly added conversion screens and Desktop presentation. Preserve domain logic and existing integration points; do not rebuild established engines. Do not add inactive icons or claim feature support from a mockup. Screens need real keyboard/focus/narrow-window/scroll/JA/EN/KO support. Production branding may refine the mockup's simple glyph; the reference is not final trademark artwork.

Priority: **first-use → task selection → on-device processing → actual saved output**, not pixel-perfect artistic copying. Apple and Smallpdf are abstract inspirations only; no copied trade dress. No rating/review/share-prompt/login/promo modal or free-user watermark.

Treat advertising as a separated future integration slot, **not permission to integrate actual SDKs**: Web future AdSense, Desktop future Playwire after approvals, existing `NullAdProvider` continues to work. Ad-block/offline/no-fill does not gate workflows; ad content gets no PDF/document information or privileged APIs. No fixed ad layout may cover toolbars/canvas/saves or make low-resolution use worse.

## 3. DEV-05 feature-level performance policies

Protect correctness. Extend and test the existing viewer's first-page priority / virtualization rather than replacing its scheduler.

- Bound output buffer, pixel buffer, Worker concurrency, thumbnail/prefetch queue, cache and native temp storage. Release resources at finish/abort/close; no RAM growth over repeated operations.
- Prioritize first usable page/preview. Keep rendering/conversion off the UI thread; maintain responsive progress, cancel and navigation while work runs.
- Adapt **bounded** concurrency and cache to estimated CPU/memory/device constraints and document/job size, with conservative defaults when memory information is missing. Under pressure, shrink cache/prefetch/jobs gracefully without losing output accuracy.
- Avoid redundant re-rendering of unchanged pages; cache key includes source/document revision, page, scale, rotation and relevant rendering options. Use eviction and precise invalidation to avoid stale output.
- Benchmarks on fixed fixtures before/after: startup, first useful page/preview, common conversion, merge/split regression, peak RSS/heap where trustworthy, CPU utilization, UI long tasks/heartbeat, cancellation latency, repeated-job cleanup; distinguish real hardware measurements from throttled estimates.
- Evaluate genuinely low-spec Windows when possible; if unavailable, record explicit unverified release hardware gate and provide reproducible test instructions, with resource-throttled supplemental evidence. Do not claim physical Windows pass based on Linux GUI or CPU throttling.
- These requirements do **not** imply a full-app performance rewrite in DEV-05. Establish practical safeguards and per-feature regression infrastructure. Larger across-the-board Web+Windows optimization audits recur at later milestones.

## 4. Compatibility and historical-coverage audit

Preserve existing page management, Crop/Resize/blank, Merge/Split, bookmarks/links/annotations, logical editing/history, save/download, password handling and dirty state. Existing form/signature/tagged/layer restrictions remain explicit until genuinely safely supported; never silently remove structures. Crop must never be sold as secure redaction.

Check all prior DEV instructions + master/architecture/status docs for omission or partial implementation. Fix omissions within this DEV when safe and scoped; document unresolved limits in `PROJECT_STATUS.md` and `docs/REQUIREMENTS_COVERAGE.md`, not a misleading green checklist. Validate PDF original preservation, independent reopen, no server/network document path, security/CSP/Tauri permissions/dependency licenses, and JA/EN/KO strings.

## 5. Validation and DONE criteria

Perform a baseline and final full project gate using repository commands, plus focused conversion/visual/a11y/performance tests, frozen install, format/lint/boundaries/types, all TS/Rust, browser E2E, Web/Desktop production builds, native Tauri build and actual offline Linux GUI suites. Verify real outputs by decoding images or reopening PDFs, source files unmodified, correct page counts/geometry/order, ZIP CRC and filesystem safety; test cancellation, corruption, large/empty input and repeated cleanup.

Compare before/after screenshots for migrated screens, ensure click targets are real, inspect narrow/HiDPI/keyboard/focus/locales. Report any tests not executable and why. Actual Windows GUI remains release-matrix work unless genuine execution evidence is obtained. **No skipped failures, fake green tests, or relaxed gates**.

Each significant DEV step has a tested checkpoint, documented benchmarks/test machine/method/fixture hashes, implementation architecture, exact limitations and progress/status records. No dependency/ad/telemetry creep or private data in Git. No arbitrary deadline.

## 6. Delivery and interruption

After every usage-limit interruption, record branch/HEAD/upstream/remote SHA, worktree, completed/partial/remaining tasks, file paths, last passing gates, blockers and _exact_ next action in `DEV_PROGRESS.md` and `docs/RESUME.md`. Create safe logical commits and normal push; do not reset/discard, force, rewrite, rebase without explicit reason/approval, or start from scratch.

When **all DEV-05 DONE criteria pass**, update all docs and project evidence, normal push, compare remote SHA, find or create a single PR, wait for required hosted checks, ensure no blockers/conflicts and expected SHA, and **automatically merge using Merge Commit**. Verify PR merged, resulting `main` SHA and ancestry, update local main to match and retain DEV branch. Never force/override protections. If checks fail/pending or required claims lack evidence, **do not auto-merge**; report exact blocker.

## 7. Final report

Report added functionality and limitations; UI reference matching and deliberate deviations; local-only/privacy/security and historical coverage; Web/Desktop native results; actual output checks; performance before/after with hardware caveats; real Windows status; test counts/builds; final branch PR SHA and merge SHA; working tree status; and next DEV handoff.

**Important:** Do not start DEV-06 or unrelated advertising/Office/OCR/text editor work without its own instruction. DEV-05 is a milestone, not automatically a public-release approval.

## Request provenance and integrated user requirements

Accepted on 2026-10-12 JST. User supplied PDFNeko_DEV05_Reference_Pack.zip, including the above detailed instruction, the canonical design system and five conceptual references. These are requirements authorized by the DEV-05 request, not evidence of implementation.

Baseline main: `15ff40dbb74b58b425b8d89fbc781c9a3d369b8e` (PR #9 merge). Branch: `dev/dev-05-image-conversion-design`. Preserve DEV-00–04 behavior, complete both image conversion directions and shared design, adaptive bounded performance, historical audits and all mandatory checks before conditional merge-commit delivery. No DEV-06, live ad SDK, forced promotion or watermark. Unknown original-PC DEV-03 download report is not a release blocker without a current reproduction; another actual PC was confirmed working. Real Windows GUI evidence must be distinguished from Linux and constrained-resource tests. No time-based quality reduction. Retain DEV branch after delivery.

## User follow-up — 2026-10-13: CI repair and continuing maintenance

Preserve existing DEV-05 work. Diagnose Actions run
[38286310182](https://github.com/Raccoon26/Project-PDF/actions/runs/38286310182)
at `56f40f5894dc956821df65f7d039d0a7fe93ccf2`: Rust/Desktop and Web/shared checks passed;
Browser E2E had 47 passed, 2 failed, 1 flaky. Investigate actual Page Management dirty-state/drag,
Viewer missing second rendered size and Image→PDF missing Create PDF button; distinguish product
bugs from unsafe test assumptions. Keep real-user assertions, rerun affected regression and require
all final-head CI before merge. No test disablement or reduced validation.

After merge, existing features remain eligible for improvements. Current mandatory correctness,
actual saving, document preservation, security/privacy, regression and CI issues must be fixed before
merge. Additional UX, memory/speed refinements, expanded compatibility/design/a11y/tests can be
tracked as subsequent work only when outside current mandatory requirements. For a post-merge issue:
reproduce → severity/impact → issue/progress record → fix/hotfix branch → regression → PR/CI → main.
Security, document corruption or data-loss issues take priority without waiting for another DEV.
Milestone completion is distinct from ultimate product completeness. Preserve DEV branches, normal
pushes and merge commits; DEV-06 still requires a separate instruction.
