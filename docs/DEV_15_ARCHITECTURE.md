# DEV-15 compression architecture

## Shared offline engine

The Web routes and Tauri application share the UI and a lazily loaded
`WorkerCompressionEngine`. Runtime adapters provide bounded file range
reads and Save As. The Web uses file slices and a local ZIP writer for
multiple outputs. Desktop obtains native file grants and writes verified
results with the existing native save adapter. The worker never gets a
path, network client, shell, Rust extension, or new Tauri permission.

Source range transfers are sequential at the existing 256 KiB granularity.
The worker holds one parsed PDF context. PDF-lib needs a contiguous source
buffer and creates output and validation buffers. The initial file cap takes
the minimum of 64 MiB and a third of the device budget. Decoded structural
streams use a capped window, decoded page-content caches have their own
bound, and a single image must satisfy dimensions, pixel count, and a
working-buffer estimate. Analysis and compression each have a 120-second
deadline. Further target-size candidates stop starting after 30 seconds.
Termination reclaims the active worker and its buffers. The displayed preview
requests one PDF.js page at a time and cancels previous render tasks.

## Preservation

The parser checks signatures and encryption before rewriting, checks the page
tree and limits size and expansion of cross-reference and object streams.
Pako, already used by PDF-lib, supplies bounded Flate decoding. The engine
does not depend on a development-machine installation of QPDF or Poppler.
PDF.js remains the independent renderer. Rust and additional WASM codecs
would require parallel validation and desktop/Web distribution review.

The lossless path transcodes eligible stream bytes to a smaller Flate
representation, packs eligible objects for PDF 1.5+ and folds byte-identical
image objects with equivalent dictionaries and proven XObject references.
The SHA-256 comparison is confirmed against the full stream bytes before
any reference is changed. No arbitrary unreachable objects are pruned.
Metadata and attachment payloads are preserved. Optional lossy changes are
limited to proven image placements and codecs. The placement pass computes
physical axis lengths from page graphics transformations and `UserUnit`
and applies the largest size required by all uses. PDF-lib serializes the
graph. A fresh parse checks the original version, page count, key trailer
references, all remaining object references, and the expected stream bytes.
Only a smaller validated candidate becomes downloadable.

## Form overlays on hidden layers

The viewer reads default optional-content groups and passive membership
policies. Unresolved expressions and hidden appearances are excluded from
the normal and fill overlays. The user can explicitly include these fields
in Form Design. That action does not change the document's optional-content
configuration. Hidden layers can still carry data. Treat them as display
options and use a true redaction workflow when removal is required.
