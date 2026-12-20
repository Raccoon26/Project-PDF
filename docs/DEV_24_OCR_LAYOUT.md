# DEV-24 advanced OCR layout and batch

Base: Main `e5375280cffe56cabe60ca5aa877bd54abe6f2bc`. All processing
uses the existing local assets. Published Beta 3 remains unchanged.

## Use

Open a document or local image in OCR. Select the model, page range and
preparation. In **Advanced OCR**, enable document structure analysis and
recognize. The layout review numbers the regions in their proposed reading
order. Select a region to review its original recognition, change its type
or language, move it earlier or later, define its bounds, split/merge or
recognize it again. The original scan is unchanged. Corrections operate on
one recognized line and retain its source geometry. Excluded regions retain
their raw result but do not enter the copy or text layer. Apply the draft
before saving. Cancel restores the previous review state.

Ruled tables present individual recognized cells. A simple aligned numeric
borderless table can also be detected. Row, column and horizontal merged
cell edges can be reviewed and changed. Re-recognize after changing the grid.
Cells without recognized words are blank, and failed cells show an error
instead of an empty value. Row/column/table copy uses formula-safe TSV,
with a leading apostrophe when a value could execute as a spreadsheet formula.
This changes only copied table data. The raw engine text and PDF text do
not acquire the spreadsheet escaping. Merged-cell continuation positions
are empty in TSV. Excel conversion is outside this milestone.

**Batch OCR** uses the current recognition language and image preparation
settings. Select up to ten PDFs within a 64 MiB aggregate input budget,
pick all supported pages or an explicit range of at most 100 pages per file,
and start the batch. Each valid output uses the existing Save As mechanism.
The Desktop destination dialog is presented separately for each output.
The browser publishes each validated download. Existing text is skipped by
default and remains protected when skip is unchecked. Each file has an
independent result. Cancel a queued or active file or the entire batch.
Failed/cancelled files can be retried. Clear releases all owned source grants.
The simple batch path uses the original page OCR pipeline. Complex layout
review remains a per-document workflow.

## Architecture and bounds

The bounded layout scan runs off the UI thread on a raster
sample with at most 1,000 pixels on the longest side. Whitespace cuts
identify columns, larger separations, and candidate horizontal/vertical
regions. Intersecting rules are required for a ruled grid. Missing full
interior vertical dividers permit simple horizontal spans. The table's
outer ink extent is masked during detection of other regions. Text roles
are proposed using geometry, recognized text and relative font-box height.
Uncertain regions remain general text or unidentified, and every automatic
proposal is reviewable. The color-based image proposal is heuristic.

Recognition uses the existing preparation and Tesseract pipeline per region,
with a maximum of 24 automatic regions and 36 automatically recognized cells
per grid. Grid metadata is limited to 144 positions. Existing OCR pixel,
text and aggregate region budgets still apply. The user can reduce an
oversized grid or select a smaller area. The review is separate from
document undo/redo, and document edits invalidate stale projections.

The searchable output passes reviewed lines and explicit model identity to
DEV-23's mutation Worker. A job shares the Noto CJK subset between Identity-H
and Identity-V. CJK fragments combine only within their own recognition
group. The original per-cell text geometry is retained. The independent PDFium gate checks exact text or
exact per-line glyph attribution when an extractor imposes geometric order.
The original source fingerprint, object/stream identity, existing-text
overlap, form/annotation checks and signature/encryption restrictions
remain mandatory. Rewriting source content is unnecessary.

## Validation in progress

The initial focused 16-test unit/integration gate passed, including the mixed
font structure and the vertical-order probe. Earlier browser runs reproduced
the following defects and recognition limitations:

- Windows clipboard line endings differed from the browser text model. The
  tests compare exact content after CRLF normalization.
- Incomplete masking of thick outer table rules created spurious text
  regions outside the grid and a verified-save refusal. The rule detector
  now retains the measured outer extent. The output passed subsequent
  independent checks.
- Poppler's default geometric extraction changed the order of some table
  cells, although `-raw` and `-layout` preserved the intended sequence.
  An additional row-baseline alignment trial did not solve the reader's
  geometric ordering. Original OCR cell geometry is retained. The tests
  verify the exact logical/raw and spatial table sequences and all characters
  in the default output.
- The first borderless fixture contained the OCR ambiguity `ltem` for `Item`.
  The user correction workflow retains the original recognition and produces
  a distinct reviewed value. The accuracy comparison preserves the error.

The fifth focused run passed 18 unit/integration and 11 Browser E2E cases,
including ruled, merged and borderless table output, explicit correction,
mixed directions, cancellation/retry, narrow JA/KO controls, touch/HiDPI,
and actual table cell, multiline and mixed direction redaction. In the
multiline redaction investigation, PDFium initially refused the output
because its text-page extractor changed the geometric order of remaining
glyphs after redaction. The source and output top-level invisible text
objects retained their logical order and the exact glyph boxes. The
alternative verification now requires both that order and one-to-one
glyph positions (within 0.025 PDF points), in addition to all existing
marked-region, image, term, source structure and single-revision checks.
Visible or nested text lacking this proof remains subject to the existing
verification. The independent table object probe confirmed that the
actual CID sequence for `SECRET` was present in the input content stream
and absent from the redacted output. The byte-level probe confirmed a single
`startxref`, and QPDF accepted the output.
See `.dev/logs/dev24-table-object-proof.json` and the redaction probe report.

The isolated vertical object-order probe produced two actual PDFs with
identical invisible column geometry and reversed content-object order.
PDF.js extracted their respective object orders, and Poppler extracted the
spatial right-to-left order for both. Actual Chrome copied the reversed
column order in both PDFs, while Edge matched Poppler in both; all characters
and within-column order were retained. This confirms that changing PDF
object order alone cannot fix Chrome's geometric copy behavior and would
change PDF.js logical order. The standard Identity-V implementation stays.
See `.dev/benchmarks/dev24-layout/vertical-order-probe` and the Chrome/Edge
reports `1797768235563` and `1797768251992`.

Frozen install, format, lint, typecheck, 388 TypeScript tests, 19 Rust
tests, Web/Desktop production builds and 201 Browser E2E cases passed.
The total is 608, including the 583 prior cases and 25 additions. The
last two workflows cover region classification, language, review status,
numeric boundaries, split/merge, editing grid coordinates and cancellation
of an active file and entire ranged batch. The grid inputs retain enough
decimal precision to preserve their existing valid coordinates. Native
Save As cancellation is classified separately from failure. The independent
output gate checks the top-level invisible object order on structured pages
without prior text. The npm high-risk gate passed with
eight Moderate and one Low advisory. RustSec passed with seven existing
warnings. No dependency or lockfile changed.

The authored ten-page accuracy corpus is reported in
`.dev/benchmarks/dev24-layout/accuracy.json`. The same page is recognized
with the ordinary and structured workflows; five examples used during
development and five separate holdout examples are scored independently.
The score uses the existing NFKC and token/symbol edit metrics; exact raw
text and detailed cell, region, IoU and ordering evidence are retained.

| Corpus  | Basic character errors | Layout character errors | Matched regions | Correct type among matched | Correct order pairs | Correct cell values |
| ------- | ---------------------: | ----------------------: | --------------: | -------------------------: | ------------------: | ------------------: |
| Tuning  |                171/300 |                   1/300 |             8/8 |                        8/8 |                 4/4 |               28/29 |
| Holdout |                180/494 |                  25/494 |           12/15 |                      10/12 |               13/13 |               20/25 |

All ten outputs passed QPDF, exact raw Poppler character/order comparisons,
and pixel-identical Poppler rendering. Six default geometric extraction
results changed the text order. The holdout Korean statement detected a
3-by-3 grid but recognized four of nine cells exactly (13/34 character
errors), including confusion between the won sign and `W`. The low-resolution
Japanese receipt remained at 11/58 errors and missed its title. The
illustrated page combined its caption with the image proposal, and its
title/footnote role assignments were imperfect. The three-column research
page and financial statement had zero character errors. The older vertical
ruby/old-form specimen produced 1/32 normalized character errors and
21/34 raw character edits, mostly spacing. These observations limit claims
about automatic classification, numeric accuracy and ruby recognition.
Manual review, type/area correction and recognition retry are available.

Structured OCR elapsed 0.87–1.43 seconds per corpus page on the measured
host with the benchmark's warmed model workflow. Its sampled browser
process-tree peak was 530.9 MiB working set and 478.6 MiB private memory.
All ten document closures returned Workers, canvases and tracked Blob URLs
to zero. The one-second sampling cadence can miss shorter-lived peaks.

The matched long-document performance, Windows setup,
installed offline acceptance and storage cleanup are pending. Review the
actual results in `.dev/logs/dev24-*.log` and the test artifact directories.
The initial detailed inventory measured 24,649,688,065 logical bytes,
22,896,494,219 unique logical bytes and 2,475,665,043,456 free bytes on E:.

The known DEV-23 Chrome vertical whole-copy issue remains reader-specific.
Complex multi-row spans, curved or irregular tables, ruby, complex graphics,
protection restrictions and uncertain layout/reading order remain subject
to explicit verification. No new public release is authorized.
