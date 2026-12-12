# DEV-12B interface audit

Baseline is the merged DEV-12A Web build at `5e845239ac560ab50e5c68248403ef87a6394e95`.
The agreed PDFNeko reference is under [references](references/). The baseline
capture uses the same synthetic 100-page PDF and workspace dimensions as the
comparison.

| Observation                                                                                                                        | Behavior after the change                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The open 390 px workspace wraps the five app modes into two rows, above a partly visible editing strip.                            | A labeled workspace selector displays the current mode and its five actions. The desktop tabs and the unopened viewer keep their browseable layout.                                     |
| A compact tool switch can require discarding edits.                                                                                | The selector remains controlled by the actual workspace. Cancel retains the edited document and restores focus. The same control remains available in the open PDF-to-images workspace. |
| The selected appearance can cover the pressed color. Pending Open and Save keep the same static glyph.                             | Press feedback is immediate and the selected border remains. The pending glyph uses the same footprint and supports Reduced Motion.                                                     |
| The rail toggle schedules toolbar and view updates together.                                                                       | The button updates its own selected state before a separate React transition schedules the rail.                                                                                        |
| The document starts with guessed viewport geometry. The canvas retention comparison mixes one-based and zero-based page numbers.   | The first raster uses a measured viewport, unchanged mounted page surfaces skip unrelated commits, and the active page owns its retained raster.                                        |
| An invalid decoration preview page leaves a different number in the input from the displayed page.                                 | Invalid input restores the displayed page number. Committing a valid number navigates once.                                                                                             |
| Native close registration follows draft changes. A registration cleanup can clear the pending action for a visible discard dialog. | One registration reads the latest editing state, and the unmount cleanup owns pending cancellation.                                                                                     |

## Action paths

The steps in this table end at the indicated action. OS dialog interactions
and content entry are listed separately when needed. The exact workflows are
asserted in the viewer, composition, graphics, annotation, navigation,
decoration and signature browser suites.

| Goal                             | Visible action path                                                                                                                          |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Open or save                     | Choose a PDF → choose a local file. Save a copy → choose target on Desktop.                                                                  |
| Delete / rotate / extract a page | Select a thumbnail → Delete and confirm, Rotate, or Extract selected.                                                                        |
| Merge / split                    | Pick the workspace → Open PDFs or Open PDF → set order or ranges → save. On compact open documents, the mode picker has one disclosure step. |
| Add text / image                 | Add text → place → enter and apply. Add image → choose a local file → centered image selected.                                               |
| Highlight / ink / note           | Annotations → tool → select text or draw/place → apply the annotation where a draft is shown.                                                |
| Link                             | Document navigation → Draw link area or Link selected text → choose or enter the destination → apply.                                        |
| Watermark / page number          | Page decorations → choose the kind → set text and scope → apply.                                                                             |
| Signature                        | Visual signatures → Add signature → draw, type or choose the local image → place and apply.                                                  |

The palette, brand and workspace modes follow the existing design. See the
[control evidence](DEV_12B_CONTROL_COVERAGE.md) and
[screen comparison](DEV_12B_VISUAL_COMPARISON.md).
