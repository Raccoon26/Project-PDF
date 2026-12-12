# PDFNeko Design System v1 — DEV-05 reference package

Status: **agreed design direction; implementation begins DEV-05**. These are original, conceptual UI reference mockups, **not screenshots of working functionality** and not pixel-perfect acceptance targets. Actual repository architecture, accessible behavior, device testing and user workflows take priority.

## North star

> A powerful PDF tool that feels simple from file-open to reliable save.

- Apple-like visual restraint + Smallpdf-like clarity, translated into PDFNeko's own design.
- ~90% professional document tool / ~10% gentle Neko identity.
- Calm, clear, fast, legible, trustworthy, task-first; avoid AI dashboard aesthetics.
- Web and Windows: shared language and components, but desktop may be denser and more keyboard-efficient.
- Never imitate another product's exact artwork/trade dress or force existing domain logic into a mockup.

## DEV-12A shared implementation

Use the [component system](DEV_12A_COMPONENT_SYSTEM.md) and
[interaction guidelines](DEV_12A_INTERACTION_GUIDELINES.md) for new controls.
The original palette and Neko identity remain the design reference. Keyboard,
pointer and storage evidence is recorded in the [interface audit](DEV_12A_UI_AUDIT.md).

DEV-12B preserves the same palette and application modes. In a narrow open
document, a labeled select exposes the same workspaces and their current
selection. Commands keep the same dimensions while pending. See the
[visual comparison](DEV_12B_VISUAL_COMPARISON.md).

## Reference images and their intended role

| File                           | Role                               | What to borrow                                                                                                  | Do not copy literally                                                                        |
| ------------------------------ | ---------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `01_Web_Home.png`              | Web landing and first entry        | Large file selection area, obvious primary action, frequent tool discovery, reassuring privacy statement        | Number of cards, exact copy/layout/SEO, presence of unimplemented tools as clickable buttons |
| `02_PDF_Workspace.png`         | Local PDF open/edit/save workspace | Bounded thumbnail rail, broad uncluttered canvas, clear Save, contextual inspector, quiet status, crop warnings | Document text, exact toolbar item set, unsupported tools, dummy buttons                      |
| `03_Merge_Split_Workspace.png` | Composition                        | Separate source order, page order, output preview, dominant Merge/download, transparent file/page counts        | Fixed number of columns, precomputed numbers, download success assumptions                   |
| `04_Windows_Desktop.png`       | Tauri Windows workspace            | Familiar compact desktop toolbar, native-open/save workflow, right-side task options, clear offline state       | Fake OS chrome, unsupported DPI/format options, release UI assumptions                       |

The mockups show a **reserved footer ad region solely to demonstrate layout separation**. They do not authorize actual ad SDK integration or demand fixed ad height. When no ad is available or provider is not approved, `NullAdProvider` remains functional; minimize wasted space and avoid disruptive layout shifts. Advertising always sits outside the document canvas and never overlaps controls or blocks open/edit/save, including small screens.

## Visual tokens (initial values, validate contrast)

| Token               | Value     | Usage                                     |
| ------------------- | --------- | ----------------------------------------- |
| `surface.primary`   | `#FFFFFF` | Panels and primary surfaces               |
| `surface.secondary` | `#F6F8FC` | App background                            |
| `canvas.background` | `#EEF2F7` | Document work area                        |
| `selection.subtle`  | `#E6EDF7` | Selected row/card background              |
| `brand.primary`     | `#3978D9` | Primary task action, active state         |
| `brand.hover`       | `#2F6FCC` | Hover                                     |
| `text.primary`      | `#18243A` | Main text                                 |
| `text.secondary`    | `#475569` | Supporting text                           |
| `text.muted`        | `#6B7280` | Noncritical muted labels (check contrast) |
| `border.default`    | `#DDE3EA` | Quiet delineation                         |
| `feedback.success`  | `#168460` | Success/status                            |
| `feedback.warning`  | `#B86604` | Warning                                   |
| `feedback.danger`   | `#C92D2D` | Destructive actions                       |

- Use a 4 px spacing unit; typical steps: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64.
- Corner radius 6–8 px controls, 8–10 px buttons, 10–12 px cards; subtle borders dominate, shadows are rare.
- Typography: system stack first (`Inter` only when already available/bundled and licensing is appropriate), `-apple-system`, `BlinkMacSystemFont`, `Segoe UI`, `Noto Sans JP`, `Noto Sans KR`, sans-serif. Respect platform scripts and fallback.
- Main headlines ~28–36 px; section headings ~18–22; body ~14–16; captions ~12–13, never rely on tiny/light text for essential operations.
- Use **one dominant primary task action per phase**; supporting actions subdued. Never hide primary operations behind icon-only controls.
- Meaningful focus rings, text labels, high contrast, reduced motion, semantic HTML, screen reader labels and keyboard access are required.

## Core workflow and UX contracts

`Select file → Choose task → Configure only necessary options → Process with progress/cancel → Reopen/validate → Save or download`.

- When no document is open, the file-open/drop affordance is dominant. Avoid showing a wall of settings.
- Context-aware toolbar and right inspector; collapse inspector when irrelevant, responsive drawer on narrow screens.
- Advanced settings progressively disclosed and explained in plain language; don't expose MediaBox/UserUnit jargon by default.
- Multi-file and multi-page workflows must remain discoverable, mouse/touch/keyboard operable and unmistakable.
- The first page should appear without waiting for an unnecessarily expensive whole-document operation.
- Show loading/progress/cancel/success/errors truthfully. Browser download handoff is **not proof of disk write**; don't claim guaranteed saved bytes.
- A setting that does not take effect is a bug. No decorative or dead toggles. Future feature placeholders should not look actionable.
- Actual Print Size must not be mislabeled as 100%; retain Fit Width/Fit Page/custom zoom semantics.
- PDF Crop is not secure redaction; explain when relevant.

## Web and Windows distinctions

Web: breathable home, URL-localized SEO content, broad drop zone, frequent actions; use local Workers, preserve existing routing and open-on-load UX.

Windows: narrower panels, more keyboard shortcuts, native save/open/folder pickers, no surprise file associations or auto-start; preserve Tauri security and offline core.

Shared: brand identity, typography, spacing, task names and design tokens; prefer existing shared UI packages and avoid copy-pasted parallel implementations.

## Neko identity

One small clean cat hint in logo/empty state or optional completion microdetail; do **not** fill the workspace with mascots, streaks, stickers, animated cats or promotional popups. The rough mockup's cat glyph is **not production logo artwork**.

## Advertising / monetization rules

- Web future provider Google AdSense; Desktop future provider Playwire, when reviewed/approved.
- No direct sponsor ads. No popups, review/rating nudges, share requests, forced viewing, signup nags, branded free-user watermark.
- Native `AdProvider` isolation: ad network gets no file bytes, names, metadata, thumbnails, OCR text, paths or privileged filesystem access.
- Stable separate bottom location is preferred when usable, but never at the cost of obstructing a low-resolution window; design alternative responsive locations that remain isolated.
- Provider approval, consent and sandbox/security checks precede real integration; DEV-05 can provide an isolated slot/placeholder but must not claim real monetization is live.

## Performance UX principles — apply from DEV-05

1. Bounded memory / timely image-canvas-worker cleanup; low-RAM safety first.
2. Time-to-first-page or first usable preview is higher priority than full document pre-analysis.
3. Long conversions/merge/editor jobs off the UI thread, with meaningful progress and fast cancellation.
4. Adaptive concurrency/prefetch/cache sizes based on safely observable device capabilities and workload. Must degrade gracefully under pressure; do not rely solely on inaccurate browser memory APIs.
5. Reuse unchanged page renders with bounded caches keyed on document revision/page/scale/rotation and invalidate precisely.
6. Verify low-spec Windows where a real machine/runner is available. Otherwise record an **explicit unverified hardware gate**; resource-constrained automated tests are supporting evidence only.
7. Repeat per-feature performance regressions and periodic cross-platform performance audits. **Never** remove output validation, structure preservation or accuracy for speed.

## Migration in DEV-05

- Introduce one canonical `PDFNEKO_DESIGN_SYSTEM.md` and shared tokens/components first.
- Audit current Home, Viewer/Editor, Merge/Split and Desktop surfaces. Refactor presentation incrementally and preserve domain/controller/Worker interfaces.
- Do not rewrite or destabilize completed DEV-00~04 operations. Run visual, interaction and functional regressions after each migrated surface.
- Scope and prioritize clear end-to-end product flows before polishing marginal details.
- Provide screenshot evidence and side-by-side comparison with these references, noting deliberate differences.
- JA/EN/KO, zoom/DPI scaling, responsive breakpoints and accessible keyboard alternatives are nonnegotiable.

## Authoritative priorities in case of conflict

1. User PDF safety/accuracy/privacy and data preservation.
2. Actual functional/accessible/usable workflows.
3. Existing testable architecture and supported platforms.
4. Documented design system and performance rules.
5. Reference-image visual resemblance.

These are design references, not screenshots proving implementation.
