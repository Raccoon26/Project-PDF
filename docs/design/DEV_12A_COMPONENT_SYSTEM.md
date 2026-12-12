# PDFNeko shared controls

The Web and Tauri shells share `packages/ui`, the existing PDFNeko palette and
system fonts. File, undo, redo and save stay in the first toolbar group. Page
navigation, zoom and fit, editing, page management and conversion are grouped
by purpose.

| Component                                        | Shared convention                                                                                                                                                                                             |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Primary and secondary buttons                    | A native button owns activation. `primary-action` marks Open in the empty view and the main Save/Create action. Secondary actions use the neutral surface.                                                    |
| Icon, toolbar and toggle buttons                 | `ToolButton` supplies a consistent 18 px stroke icon and accessible name. Icon-only controls are limited to familiar paging, view and history actions. `aria-pressed` represents toggled tools and fit modes. |
| Split actions, dropdowns and contextual commands | Give each action an independent button or select. `ToolDisclosure` holds view options, secondary page commands and signature details. Escape folds it and restores its summary.                               |
| Tooltips                                         | Keep action labels visible unless the icon is familiar. Use the localized title as supplementary help for icon buttons.                                                                                       |
| Text, numeric and multiline inputs               | Keep native labels and input semantics. Keep incomplete text as a draft. Associate invalid input with `aria-invalid` and a local message.                                                                     |
| Checkbox, radio, switch and slider               | Use native checkbox, radio and range semantics. Use a labeled boolean state for a settings switch.                                                                                                            |
| Color picker                                     | Keep a labeled native color input and the product's alpha control.                                                                                                                                            |
| Tabs and segmented controls                      | Distinguish peer workspaces and modes with labeled native controls and pressed state. Keep natural keyboard order.                                                                                            |
| Accordion and inspector                          | Use disclosures for optional subsections and a contextual dock for document properties. Wide docks can be resized; narrow inspectors stack below the canvas.                                                  |
| Dialog                                           | `Modal` uses native modal dialog behavior and restores focus on close. The viewport bounds and scroll containment apply across platforms.                                                                     |
| Toast, loading, progress, error and empty states | Use local status or alert regions and the native progress indicator. Busy controls keep a stable label and expose pending state. Provide the next real action in empty views.                                 |
| Resize handle                                    | `DockDivider` uses the separator role and exposes width, limits, arrows, Home and End. Pointer resizing applies width once on release.                                                                        |

Shared tokens define 38 px standard control height, 34 px desktop toolbar
height, 40 px compact toolbar height and 44 px coarse-pointer targets.
Labels, borders, the selected inset line and focus outline communicate state.
Color changes run for 100 ms and modal opacity for 140 ms. Reduced Motion
removes both. The glyphs in `ToolButton` are original repository assets.

Use the [WCAG 2.2 recommendation](https://www.w3.org/TR/WCAG22/) for visible focus,
keyboard operation and target size. Each new control needs a name, a real action
and an appropriate state.

DEV-12B uses the same button glyph footprint for its pending indicator. Compact
workspace switching uses the native select and existing workspace leave guard.
Record new controls in the [DEV-12B coverage](DEV_12B_CONTROL_COVERAGE.md).
