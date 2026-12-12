# DEV-12A interface audit

Baseline: Main `ddcbcc220a342ea9359df569c2affec649dedf6e`, DEV-12 PR #34.
The Chromium production build and the installed WebView2 runtime use the same
synthetic fixtures. Screenshots and the control inventory live under
`.dev/test-output/dev12a`. The Windows acceptance run has its own evidence.

| Observation                                                      | Reproduction                                                                                                                | Design direction                                                                                                                                               |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Horizontal tool strips cut off controls on a wide desktop window | Open the 100-page fixture at 1366 × 768. Document navigation and part of the page actions are outside their visible strips. | Label the work groups, use compact recognizable paging controls and allow contextual groups to wrap.                                                           |
| Primary and secondary buttons have similar weight                | Compare Close, Fit Page, object tools and page commands after opening the file.                                             | Keep frequent controls identifiable by label or familiar icon. Give Save and the empty-state file picker visual priority.                                      |
| Browser composition keys can activate viewer commands            | While a composition is active, bubble Escape or Enter from the search input.                                                | Set an IME boundary before interpreting application shortcuts and keep text-editing shortcuts local.                                                           |
| Zoom replaces the old canvas before the new one is rendered      | Open a PDF, switch between fixed and fitting zoom, and wait for the replacement ticket.                                     | Keep one completed raster for the same mounted page while it redraws, within a bounded policy. Preserve the viewed PDF point when scale or dock width changes. |
| Multiple pointer moves produce multiple React previews           | Drag an editable object with a high-frequency input device.                                                                 | Coalesce preview updates by frame and commit the last pointer position once.                                                                                   |

The comparison also found frame spikes under 4× renderer CPU throttling.
Resize-driven layout runs below direct feedback, and visible jobs can move
ahead in the queue without replacing their canvases. The 390 px screenshot
revealed a wrapped page jump and clipped zoom group. The compact toolbar
keeps the common actions visible and moves the secondary jumps to View options.
The native image conversion probe also found a duplicate accessible picker
name. The visible button is now the keyboard entry point and the underlying
browser file input is hidden in both conversion and the viewer.

The approved PDFNeko palette, local workflow and compact Neko mark carry
through shared Web and Desktop controls. The library and digital-signature
protection continue to use the same document and security boundaries.

## Captures

| Scenario                                  | Before                                            | After                                                                                   |
| ----------------------------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 1366 × 768 Web workspace                  | [Workspace](evidence/dev12a/workspace-before.png) | [Workspace](evidence/dev12a/workspace-after.png)                                        |
| 390 × 844 Korean workspace                | [Compact](evidence/dev12a/compact-before.png)     | [Compact](evidence/dev12a/compact-after.png)                                            |
| Invalid synthetic PDF                     | [Error](evidence/dev12a/error-before.png)         | [Error](evidence/dev12a/error-after.png)                                                |
| Controlled delay loading the local Worker | [Progress](evidence/dev12a/loading-before.png)    | [Progress](evidence/dev12a/loading-after.png)                                           |
| Activation and keyboard focus             | Native default button behavior                    | [Pressed](evidence/dev12a/pressed-after.png) · [Focus](evidence/dev12a/focus-after.png) |
| Actual Windows WebView2                   | Local baseline archive                            | [Installed WebView2 renderer](evidence/dev12a/windows-workspace.png)                    |

The same 100-page synthetic document occupies 414 → 511 CSS px of viewport
height at 1366 × 768, 366 → 423 at 1280 × 720, and 726 → 823 at 1920 × 1080.
At 390 × 844 the viewport changed from 473 to 443 px while keeping file actions,
page navigation, fitting and the principal editing controls in the visible
toolbar. At the 683 × 384 stress resolution the viewer stays within the visible
work area. Additional JA/EN/KO, composition, conversion, inspection and 4K
screenshots stay in the scoped output directory.
