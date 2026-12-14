# DEV-17 redaction architecture

Web and Desktop share a lazy React workspace. The preview uses PDF.js and
maps selections and pointer areas to original PDF page coordinates with
the shared geometry API. Page-range searches return bounded lists of
matches and PDF-space boxes. The local mark history stores positions and
optional terms.

The mutation adapter uses a disposable module Worker per operation. The
original comes from the platform document source in bounded chunks and
transfers to the Worker. The engine loads its Wasm asset from the
application origin and opens the PDF in memory. Inspection relies on the
existing bounded PDF parser and signature protection. Literal and fixed
pattern searches map the PDFium glyph boxes to logical page indices.

Apply invokes the explicit `EPDFPage_ApplyRedactions` API and writes a
non-incremental candidate. PDF-lib's object writer emits reachable
objects, then the existing QPDF Wasm tool rewrites the object graph.
Output checks compare page geometry and decoded page streams, enumerate
remaining selected categories, inspect reachable strings and decode
output raster samples under the marked areas. PDF.js independently
reopens the bytes before the workspace enables Save As. Protected
documents, unverified data and unsupported structures fail closed.

The adapter caps input at 24 MiB or one eighth of the device budget,
output at 40 MiB, pages and marks at 1,000 apiece, search characters at
3 million, and inspection at 100,000 reachable objects. The main Worker
deadline is 120 seconds. One page canvas is mounted at a time. Search
results render in batches. Worker, PDF.js load tasks, transferred bytes and
browser download Blob URLs follow the existing local resource ownership.

PDF-lib supplies graph parsing and writing. QPDF supplies the second
structural rewrite. PDF.js supplies viewing, text selection and independent
reopening. The pinned EmbedPDF runtime supplies the page-content
operations needed to remove text, image samples and supported graphics
inside a region. [EmbedPDF redaction API](https://github.com/embedpdf/runtime/blob/embedpdf/main/public/epdf_redact.h) ·
[Upstream change log](https://github.com/embedpdf/embed-pdf-viewer/blob/main/packages/engine/runtime/CHANGELOG.md)
