# DEV-12A control coverage

The source audit enumerates 267 control definitions in 25 shared modules.
The count includes repeated-row templates, native file inputs, reusable control
wrappers and conditional edit controls. A source definition can have many
rendered instances and appear in three languages. The local source manifest
records each path, line, element kind, accessible label expression and state
attributes in `.dev/test-output/dev12a/source-controls.json`.

The live inventory deduplicates rendered controls by element, input type and
localized name. Repeated physical page buttons use one pattern. Screenshots
record the viewport, visible controls, selected and disabled states. Playwright
action traces record successful locators from asserted workflow tests.

| Surface                                     | Controls and behavior sampled                                                                                                                   | Regression evidence                                                    |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Header, empty document, password and errors | Workspace tabs, language, chooser, drag and drop, retry, confirm, cancel, progress                                                              | Foundation, viewer, design, native file picker                         |
| Document view and navigation                | First/last, previous/next, page number, thumbnail selection, zoom fit, manual zoom, print size, calibration, search, result movement and cancel | Viewer, reading, keyboard and dock interaction                         |
| Page operations                             | Select/clear, both rotations, duplicate/delete/extract, crop/resize/blank fields and confirmation, reorder, history, save                       | Page management and geometry, native and independent PDF output        |
| Composition                                 | Add/remove sources, select ranges, arrange sources and pages, preview, export, cancel, invalid and collision cases                              | Merge and Split, virtualized plan and independent reopen               |
| Conversion                                  | Multiple image intake, order, quality and page settings, output format, page crop, save and cancellation                                        | Image/PDF conversion, local offline and responsive flows               |
| Text, image and shape properties            | Placement tools, content, styles and colors, position, rotation, opacity, resize, duplication, stacking and removal                             | Text, graphic editing, BETA-02 import regression, pointer and keyboard |
| Annotations and ink                         | Markup types, pointer ink, note text and color, lists/selection and actions                                                                     | Five types, touch cancel, CJK and original appearances                 |
| Document navigation editor                  | Link or destination input, outline hierarchy, page-label rules, edit/cancel/navigation                                                          | Link, bookmark and page-label browser output tests                     |
| Decorations, signatures and protection      | Scope/ranges, presets, text/image fields, date, drag/resize, library rename/delete, certificate details and guarded Save                        | Decoration, signatures, native WebView2, PDF structure and CMS tests   |

The final audit captured 27 scenes per build and observed 182 localized
control variants after the change. Across the 120 passing browser workflows,
271 distinct selectors had completed actions. The final 121-case gate also
rechecks those workflows and adds the pending-dock scroll regression. The rendered sample matched
64 controls to activation by exact accessible name. The other 118 have no
direct name match. Shared, indexed and same-document controls can also be
exercised through structural selectors or another locale.

Raw results are in `.dev/test-output/dev12a/control-matrix.json` and
`action-coverage-final.json` alongside the source manifest. Browser keyboard,
pointer and generated touch evidence apply to the tested scenarios. Physical
touch and stylus hardware, a manual screen reader and OS scale changes are
tracked separately.
