# DEV-20 local optical character recognition

Open **Recognize text (OCR)** in the document toolbar. Choose the current
page or an inclusive page range, then start recognition. **Choose an image**
also works before a PDF is open. The engine reads English print from a
rendered PDF page and supported PNG, JPEG and WebP images. Each page result
has selectable text, clipboard copy and line overlays. The results menu
shows completed pages and pages that can be retried. The interface and
errors are available in English, Japanese and Korean.

The confidence score comes from the engine. A low-confidence result has
a visible review message and low-confidence lines have dashed outlines.
The result can contain misread characters or empty output. Review names,
numbers and text from degraded scans against the original before reuse.
The viewer keeps the source PDF read-only and preserves existing text and
editing history.

## Architecture and resource policy

- The browser and Tauri WebView2 use the same local OCR adapter. A dedicated
  Worker runs Tesseract and its WebAssembly engine. Tauri uses the native
  image picker and the same existing authenticated PDF viewer as Web.
- The worker fetches only its engine and installed model from the
  versioned application asset directory. The Web host serves those
  assets as ordinary same-origin resources, so the browser HTTP cache
  can reuse them. The Worker keeps the loaded model in memory.
  Desktop includes the resources and can start its first recognition
  with the external network blocked. A cold Web load requests assets
  from the application's static host.
- PDF.js renders a single logical page using its existing crop, rotation
  and resize pipeline. The OCR raster carries the exact PDF-to-pixels
  transform. The inverse projects word, line and sentence bounds into
  logical PDF user space. A wrapped sentence keeps separate boxes for
  its line fragments. On-screen overlays follow virtualized pages and
  view zoom. The panel docks beside the document on a wide display.
  Results refer to the logical page snapshot and become invalid when the
  page changes or the document is replaced.
- A range contains at most 100 pages and uses one Worker, one model and
  one raster at a time. Rasters are limited to 5 megapixels and a 4,096 px
  edge. Local image input is limited to 24 MiB and goes through existing
  file-header checks before decoding. Results are bounded per page and
  across the batch. Only selected result lines are drawn over the PDF.
- Cancelling terminates the active Worker and cancels the PDF.js render.
  Browser image decoding and PNG encoding can finish their current
  operation before cleanup. Close and replacement release the page
  raster, preview URL and recognition results. Recognition output remains
  in the local application until copied by the user.

## Scope

This milestone bundles one English recognition model. Japanese and
Korean recognition, mixed and vertical text tuning, automatic page
orientation and additional layout analysis require further validation.
Indexed or searchable output is a later milestone. An image-only scan
has no existing text layer to overwrite. Password-protected documents
use the existing open and authentication workflow. Signed PDFs are
viewed without writing a modified source. Scans of tables, handwriting
and arbitrary skew have no accuracy guarantee.

See [engine comparison and performance](DEV_20_BENCHMARK.md) and
[validation](DEV_20_VALIDATION.md) for measured results.
