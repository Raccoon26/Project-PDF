# DEV-05 UI evidence

Real Chromium 154 screenshots at 1365 × 1000 CSS pixels, Linux, synthetic public fixtures.
`before-*` serves the retained DEV-04 production build (Turbo key `0346e84bc3bd5c16`,
base `15ff40d`); `after-*` serves the DEV-05 build. No source checkout was reset.
These are actual UI captures; the separate `../references/` files are user-supplied concepts.

- Home: explicit open/drop, restrained cat mark, shared blue/white controls and task navigation.
- Workspace: existing thumbnail/canvas/geometry controls retained, common colors and focus targets.
- Merge: source order, content preview and output/save columns collapse on narrow windows.
- Images: ordered source list, truthful page layout and contextual options/save.
- Desktop shell: shared frontend in Chromium, **not Windows GUI evidence**. Actual Tauri/Linux
  offline execution is recorded separately; actual Windows/WebView2/physical HiDPI is unverified.

Intentional reference differences: only implemented tools are clickable; geometry uses accessible
modal controls rather than an always-open inspector; there is no fake OS chrome or empty fixed ad
banner. NullAdProvider keeps the separate bottom slot hidden. No ad SDK, decorative animation or
promotional overlays were added. The generic synthetic fixture content is not product copy.

Localized 390px screenshots are produced by `tests/e2e/design.spec.ts`; keyboard, no horizontal
page overflow, actual previews and no external document requests are asserted for JA/EN/KO.

| Concept                                                   | Actual comparison                                             | Intentional adaptation                                                                                                |
| --------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| [Web Home](../references/01_Web_Home.png)                 | [Before](before-home.png) → [After](after-home.png)           | Obvious chooser/drop and privacy retained; supported tools are compact labeled navigation rather than mock tool cards |
| [PDF Workspace](../references/02_PDF_Workspace.png)       | [Before](before-workspace.png) → [After](after-workspace.png) | Same bounded thumbnail rail/canvas, blue save; existing accessible Crop/Resize dialogs retained                       |
| [Merge/Split](../references/03_Merge_Split_Workspace.png) | [Before](before-merge.png) → [After](after-merge.png)         | Source/content/output columns with existing virtualized page order and real output preview                            |
| [Windows concept](../references/04_Windows_Desktop.png)   | [Shared desktop shell](after-desktop-shell.png)               | Shared tokens, denser header/toolbar, native dialogs in actual Linux evidence; no invented Windows execution claim    |
| New conversion workspace                                  | [Images](after-images.png)                                    | Same source/preview/options language, ordered files and exact paper/margin preview                                    |

## DEV-06 incremental reading UI

[Reading/search](dev-06-reading-web.png) and [physical-size calibration](dev-06-calibration-web.png)
are actual Chromium/Linux screenshots at 1440×1000, synthetic JA/KO/EN PDF. Compare with the existing
[workspace concept](../references/02_PDF_Workspace.png) and [Desktop concept](../references/04_Windows_Desktop.png).
The shared frontend uses the same white/light-grey/blue tokens, bounded thumbnail rail and labeled
controls; search has matching yellow/active orange text highlights, keyboard focus and forced colors.

- Intentional usability adaptations: existing geometry dialogs and page actions remain; search and
  calibration open only when needed, Fit Page uses available height, no fake OS chrome/nonfunctional
  tools/ad banner. Web/Desktop share controls; Linux native evidence is separate from these captures.
- Mandatory implementation gaps: none known after the local reading/legacy checks; final gate and
  hosted delivery status are authoritative in DEV_06_VALIDATION.md. Physical Windows testing remains
  explicitly unavailable, not inferred from the Windows concept or browser frontend.
- Future polish: further toolbar grouping/density, particularly when calibration is expanded; richer
  PDF semantic accessibility and complex reading order. These do not replace current keyboard, locale,
  contrast, narrow-layout or correctness requirements. No full-screen redesign was introduced.
