# DEV-18 resource and verification architecture

## Redaction

The content writer still uses the pinned PDFium engine. When a document
contains more than 48 marked pages and the marked pages use standard
Type 1 fonts and simple page resources, the worker edits up to 48 pages
at a time in isolated scratch documents. The eligibility check also
requires a plain catalog and excludes marked pages with annotations and
extra page entries. Files with more complex structures keep the established
full-document route.

Each batch uses the same glyph and image checks and the same content writer.
The worker maps local indexes back to the source page indexes and copies
only the edited contents and resources into the full staging graph. The
source page tree, geometry, metadata and other page entries stay in that
graph. The checked scratch buffers are wiped after the copy. Output is
serialized as one revision. QPDF generates compact object streams for
staged PDFs of at least 32 KiB whose source version is PDF 1.5 or later.

The worker records the original page geometry and decoded stream hashes
before editing. That keeps the evidence independent of the staging graph,
which the batch and cleanup-only routes can reuse. Independent verification
reparses the result, checks the page evidence, revisits marked regions for
glyph and image residue, checks selected sanitization categories, and
optionally scans the whole candidate for literal residue. The PDF.js
reopening step gates Save As. Signed, encrypted, XFA, tagged and layered
PDFs retain their existing admission policy.

## Responsiveness and per-job resources

The viewer separates continuous scroll measurement from a discrete page
window used by React. An offset that leaves the rendered indexes and
visible priorities identical does not require a new render. Actual
offsets continue to drive scroll anchoring and the active page indicator.
Identical canvas component inputs also reuse the existing render surface.

Redaction progress is bounded between phase boundaries. Rendering uses
the native progress element, and final result publication runs through
the existing JobContext. The security worker retains the same independent
owner and user authentication, parses the verified output and checks
preservation. It copies the encrypted candidate into MEMFS once for the
output checks and wipes old storage before a slot is reused. Compression
can retain at most 8 MiB of decoded bitmaps, further limited by the job
budget, for repeated target-size encodes on one document. The sampling
budget remains in force for every candidate. Bitmaps close on success or
error. Worker cancellation still terminates the owned worker.

All document and engine work is local. No sensitive worker is pooled
across jobs. [Audit](DEV_18_PERFORMANCE_AUDIT.md) ·
[Validation](DEV_18_VALIDATION.md)
