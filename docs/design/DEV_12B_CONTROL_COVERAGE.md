# DEV-12B control coverage

## DEV-24 advanced OCR controls

| Control IDs                                                                                                                                                                                                                                                                                    | Execution coverage                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ocr.layout.advanced`, `ocr.layout.enable`, `ocr.layout.review`, `ocr.layout.region`                                                                                                                                                                                                           | Actual layout Worker and numbered document/image regions. JA/KO narrow-view keyboard tests.                                                                                   |
| `ocr.layout.up`, `ocr.layout.down`, `ocr.layout.apply`, `ocr.layout.cancel`, `ocr.layout.copy-all`                                                                                                                                                                                             | Reorder and cancel/apply with a real two-column scan and clipboard content.                                                                                                   |
| `ocr.layout.kind`, `ocr.layout.language`, `ocr.layout.reviewed`, `ocr.layout.exclude`                                                                                                                                                                                                          | Actual region classification, model selection, review checkbox and excluded-region flows.                                                                                     |
| `ocr.layout.geometry`, `ocr.layout.edge-0` through `edge-3`, `ocr.layout.set-area`, `ocr.layout.split-direction`, `ocr.layout.split`, `ocr.layout.merge`, `ocr.layout.recognize`, `ocr.layout.copy-region`                                                                                     | Numeric geometry, bounded split/merge, language re-recognition, copy and cancellation on a real two-column scan.                                                              |
| `ocr.layout.table`, `ocr.layout.cell-{row}-{column}`, `ocr.layout.copy-row`, `ocr.layout.copy-column`, `ocr.layout.copy-table`, `ocr.layout.retry-cell`                                                                                                                                        | Real ruled and merged cells, row/column/table TSV, selected-cell re-recognition and independent PDF output.                                                                   |
| `ocr.layout.grid-rows`, `ocr.layout.grid-columns`, `ocr.layout.grid-spans`, `ocr.layout.set-grid`, `ocr.layout.correct`, `ocr.layout.correct-line`, `ocr.layout.correct-value`, `ocr.layout.correct-apply`                                                                                     | Actual grid editing and re-recognition, and explicit OCR correction retaining original text. The default line is exercised; alternate line-choice variants remain unverified. |
| `ocr.batch.open`, `ocr.batch.choose`, `ocr.batch.scope`, `ocr.batch.first`, `ocr.batch.last`, `ocr.batch.skip`, `ocr.batch.start`, `ocr.batch.retry`, `ocr.batch.clear`, `ocr.batch.cancel-file`, `ocr.batch.cancel`, `ocr.batch.cancel-{id}`, `ocr.batch.progress`, `ocr.batch.file-progress` | Actual separate saves, malformed-file isolation, ranged batch, queued/active/whole cancellation, retry, progress and native file picker and Save As cancellation.             |

See [DEV-24 validation](../DEV_24_OCR_LAYOUT.md) for actual interaction
coverage, resource timing and remaining unverified variants. Native and
browser tests also check visible numeric badge contrast. The actual
12-repetition layout-control benchmark records both normal and 4×
throttled feedback; physical touch and manual screen-reader tests remain
unverified.

## DEV-23 searchable OCR controls

`ocr.scope` adds an all-pages choice within the 100-page OCR bound.
`ocr.skip-text` controls skipping pages with existing extracted text.
`ocr.save-searchable` publishes a separate verified copy with completed and
excluded page numbers. `ocr.save-progress` exposes generation and verification
progress. Escape and the existing cancel action use the same abort signal.
The English all-page and skip-existing-text workflow reopens the exported
PDF and searches the actual text. The Japanese and Korean 390px keyboard
cases exercise the skip checkbox and selected-region Save As, with exact
localized accessible names. The interrupted-export test activates cancel
while the mutation Worker initializes, preserves the preview and retries.
The installed vertical second pass cancels the native Save As dialog and
then exports the remaining page. Five performance batches track the
actual progress state and button feedback.
See [DEV-23 searchable PDF](../DEV_23_SEARCHABLE_PDF.md).

## DEV-22 scan preparation and region recognition

| Control IDs                                                                                                                           | Execution coverage                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `ocr.preparation-options`, `ocr.preparation-mode`                                                                                     | Keyboard opening and Escape focus restore, JA/EN/KO labels, actual recognition in Auto, Original and Custom                        |
| `ocr.preview-image`, `ocr.preview-page`, `ocr.preview-original`, `ocr.preview-processed`, `ocr.preview-refresh`, `ocr.preview-close`  | Production local image and rotated PDF previews, dimension change after manual rotation, recomputation and close                   |
| `ocr.region-drag`, `ocr.region-left`, `ocr.region-top`, `ocr.region-right`, `ocr.region-bottom`, `ocr.region-run`, `ocr.region-clear` | Pointer rect and numeric boundaries, disabled empty selection, separate horizontal OCR on a vertical Japanese PDF                  |
| `ocr.turn`, `ocr.deskew`, `ocr.upscale`, `ocr.sharpen`, `ocr.flatten`, `ocr.invert`, `ocr.denoise`                                    | Applied adjustments in the measured scan comparison, including source-space polygons and retained currency text                    |
| `ocr.brightness`, `ocr.contrast`, `ocr.grayscale`, `ocr.binary`, `ocr.trim`                                                           | Keyboard brightness and refresh, pixel/geometry coverage for image transformations; see the OCR evidence for individual test scope |

The existing language and writing direction selects apply to region OCR.
The cancel and retry action also controls the preparation Worker. See the
[DEV-22 results](../DEV_22_OCR.md) for hardware and accessibility limitations.

## DEV-21 multilingual OCR controls

| Control ID              | Execution coverage                                                                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ocr.writing-direction` | Vertical Japanese via keyboard, horizontal/vertical result clearing, right-to-left preview and copy on a rotated PDF, localized names in JA/EN/KO |
| `ocr.language`          | Existing select with six horizontal presets. Actual packaged-model recognition for JA, KO and each mixed choice, result reset on language change  |

The existing OCR image, page range, retry, zoom and clipboard coverage
also applies. The direction control appears only in the OCR panel.

## DEV-20 local OCR controls

| Control IDs                                                  | Execution coverage                                                                      |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `ocr.open`, `ocr.close`, `ocr.language`                      | Keyboard activation and Escape focus restore, JA/EN/KO labels, installed English option |
| `ocr.scope`, `ocr.range-start`, `ocr.range-end`, `ocr.start` | Current page, invalid range, positive range and completed recognition                   |
| `ocr.image`                                                  | Local images, error recovery, narrow HiDPI layout and native picker                     |
| `ocr.cancel`, `ocr.retry`                                    | Cancel while loading assets, worker teardown and successful retry                       |
| `ocr.result`, `ocr.go-to-page`, `ocr.regions`                | Result on a second page, page navigation, box visibility and zoom                       |
| `ocr.preview`, `ocr.copy`                                    | Actual recognized output and clipboard read on Chromium                                 |

Physical touch, manual screen reader and locale-specific IME exercise
remain outside the demonstrated OCR browser evidence.

## DEV-19 installed control regression

The product preserves existing control IDs. Installed Windows scenarios
assert rendered state, persistent PDF results, selection and cancellation
after using `document.open`, `workspace.language`, and the existing page,
navigation, decoration, signature and output controls. The viewer, forms,
conversion, security and redaction actions use their established IDs.
Keyboard and accessibility timing evidence stays in the existing browser
coverage. See [DEV-19 acceptance](../DEV_19_VALIDATION.md).

## DEV-18 performance regression scope

Existing workspace, progress and Thumbnails control identities are reused.
The matched benchmark measures selected feedback, two animation frames,
Fit Width geometry and scroll intervals. Browser checks exercise keyboard
and narrow layouts, and the redaction suite verifies placement, progress,
cancellation, recovery and Save As. See [DEV-18 validation](../DEV_18_VALIDATION.md).

## DEV-16 PDF security

The workspace adds 37 stable control IDs, including its navigation entry.
The test and native commands are recorded in [DEV-16 validation](../DEV_16_VALIDATION.md).

| Control IDs                                                                                                                                                                                                                                                          | Execution evidence                                                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `workspace.security`, `security.open`, `security.file`, `security.cancel`                                                                                                                                                                                            | Browser intake, native picker, cancellation and reopen                            |
| `security.current`, `security.authenticate`, `security.reveal`                                                                                                                                                                                                       | Incorrect credential, authorized roles, reveal and hide via the keyboard          |
| `security.passwords`, `security.metadata`, `security.user`, `security.repeat-user`, `security.owner`, `security.repeat-owner`, `security.empty-user`                                                                                                                 | Mode changes, CJK password and confirmation, and intentional passwordless opening |
| `security.permissions`, `security.permission-print`, `security.permission-extract`, `security.permission-annotate`, `security.permission-form`, `security.permission-assemble`, `security.permission-modifyOther`, `security.clear-xmp`                              | QPDF permission bits and cleartext XMP in the generated PDF                       |
| `security.encrypt`, `security.decrypt`, `security.confirm-cancel`, `security.confirm-apply`                                                                                                                                                                          | Save As, rotation, explicit removal and focus restoration                         |
| `security.metadata-title`, `security.metadata-author`, `security.metadata-subject`, `security.metadata-keywords`, `security.metadata-creator`, `security.metadata-producer`, `security.metadata-created`, `security.metadata-modified`, `security.metadata-language` | Edited Info and XMP values, CJK round trip and reopen                             |
| `security.clear-custom`, `security.save-metadata`, `security.reset`, `security.clear-all`, `security.advanced`, `security.current-permissions`                                                                                                                       | Selective removal, draft reset, property inspection and actual saved output       |

## DEV-15 compression

The shared workspace exposes the `workspace.compress` entry plus the
existing compact workspace selector. Compression controls use these stable IDs.

| Control IDs                                                                                                   | Execution evidence                                          |
| ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `compression.open`, `compression.file`                                                                        | Windows native picker and browser PDF intake                |
| `compression.preset`, `compression.dpi`, `compression.quality`, `compression.target`, `compression.start`     | Preset and target workflows in `compression.spec.ts`        |
| `compression.before`, `compression.after`, `compression.next`, `compression.zoom-in`, `compression.save`      | Comparison, page navigation and independent output evidence |
| `compression.cancel`, `compression.retry`, `compression.select`, `compression.remove`, `compression.save-all` | Worker cancellation, error isolation and ZIP save           |
| `forms.layers.show-hidden`                                                                                    | Hidden layer fill and explicit design inclusion regression  |

The cancellation workflow exercises `compression.cancel-item` and confirms
the discard action with `compression.leave`. The locale and window-size
workflow opens `compression.advanced`, changes `compression.color`,
`compression.jpeg`, `compression.optimize` and `compression.min-quality`,
uses `compression.previous` and `compression.zoom-out`, and resets with
`compression.reset`. The lossless workflow opens `compression.exclusions`.
`compression.analysis`, `compression.result`, `compression.target-result`
and `compression.preview` identify read-only outputs for assertions.
See the [validation record](../DEV_15_VALIDATION.md) for the evidence.

DEV-14 adds `forms.property.comb` and `forms.widget.move.current` in the
existing form inspector. The derived-page Browser E2E sets the comb option
with Space and moves an existing widget with Enter. It verifies the actual
saved values and page ownership via PDF.js with a QPDF structure check.
See [DEV-14 validation](../DEV_14_VALIDATION.md) for platform coverage.

DEV-13 extends the catalog with stable `forms.*` IDs. See
[the DEV-13 validation record](../DEV_13_VALIDATION.md) for direct
browser workflows and still-unverified controls. The historical baseline
and its evidence remain applicable to DEV-12B.
The recovery extends the existing duplicate, save, undo and redo control
evidence to a real AcroForm. It introduces no new control IDs. The page
commands and saved values are checked in the browser and native workflow.

The source inventory records stable explicit `data-control` IDs where
assigned, and scoped source fingerprints for legacy controls. A live
variant combines the control type and localized name. Thumbnail instances
share one function and retain the tested page indices as evidence. A
translated label alone records display coverage. A selector match points
to an executed workflow; use the workflow assertions to check its outcome.

The local report generator consumes the DEV-12A matrix, production capture
and successful Playwright action index.

```powershell
node scripts/audit-ui-controls.mjs `
  .dev/test-output/dev12a/control-matrix-capture.json `
  .dev/test-output/dev12b/release/audit.json `
  .dev/test-output/dev12b/action-coverage.json `
  .dev/test-output/dev12b/control-coverage.json `
  .dev/test-output/dev12b/baseline-accessible/audit.json
```

The JSON reports definition paths, expression-based accessible labels and
conditions, executed selectors and test IDs, exact and cross-locale
matches, and remaining gaps. It records mouse, keyboard and emulated-touch
actions independently. Loading and error screenshots represent presentation
evidence. Execution evidence comes from completed actions and workflow assertions.
Physical input devices and manual assistive technology remain separate.

Across 129 passing Browser E2E workflows, traces recorded 351 action selectors.
The live audit records 91 identities across 177 active variants. Of these, 125
match a direct test action and 52 match a localized or structural action.
Thumbnail tests select different logical pages and navigate bounded virtual lists.

The previous 118 unlinked variants include 66 exact action links, 50 localized
or structural links, and two unnamed descendants of closed disclosures. The
corrected capture on the same DEV-12A build filters those closed elements.
Their corresponding open controls remain included. The historical 118-row
denominator is preserved in the report.

The 268 source definitions include conditional templates, repeated rows,
native inputs and shared primitives. The report records display associations,
scoped workflows and label-matched conditional actions independently. Workflow
evidence can exercise an optional control outside the 27 captured scenes.
The source report has 52 direct display associations and 171 scoped
conditional-label matches. Those counts overlap.

## DEV-17 redaction controls

The new workspace exposes 55 control identities, including its launcher,
file input and preview surface. The production redaction suite connects
them to file selection, area drawing, text selection, literal and pattern
search, candidate paging, mark history, coordinate and range edits,
sanitization choices, annotation consent, processing cancellation, output
review and confirmed Save As. The native workflow verifies the file
dialogs and reopened saved copy. See the
[DEV-17 validation record](../DEV_17_VALIDATION.md) for locale,
device and assistive-technology scope.

## BETA-04 release preparation

The existing desktop footer includes `workspace.app-version`, a localized
informational element with no action. The offline Desktop foundation E2E and
the actual Beta 3 to Beta 4 native upgrade test verify the displayed version
in JA/EN/KO. All existing OCR control identities and action evidence are
retained. The revised language-specific guidance clarifies the existing
basic batch budget and individualized advanced OCR review; the actual
installed layout, batch, review, cancel and retry paths were executed.
