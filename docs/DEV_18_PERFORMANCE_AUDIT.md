# DEV-18 performance audit

The baseline is DEV-17 Main `112668339238fc506497651b2f07ca43b5f319d3`.
The existing production builds were verified through the build cache and
the same Chromium executable ran both sides. The retained comparison
copies contain the two frontend distributions and their source SHA.

## Engine roles and boundaries

| Component             | Performance and resource audit                                                                                                                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PDF.js                | Local range reads, raster and text layers, and independent reopening of generated exports. The viewer prioritizes the visible page and holds bounded text and render resources.                                                       |
| pdf-lib               | Bounded object-graph inspection, logical page operations and verification. Redaction copies only eligible marked page entries through small scratch PDFs. Original and final graphs are independently parsed and compared.            |
| PDFium Wasm           | Real glyph, raster and vector redaction. Applying edits requires content regeneration, including safe resource-sharing checks. The full document is still used for complex files and final verification.                              |
| QPDF Wasm             | Authentication, AES-256 and structural rewriting. Encryption reuses the result of its owner authentication on the same output bytes. MEMFS erases replaced slots and can take ownership of the disposable serialized redaction input. |
| pako and image codecs | Bound stream expansion and selected image encoding. Compression candidates may reuse verified decoded bitmaps from the same job within a small, explicit cap.                                                                         |
| Rust and WebView2     | Native picker, descriptor range reads, Save As and bundled offline assets. Worker handles and cancellation remain document scoped.                                                                                                    |

## Measured bottlenecks

The stage probe on the 1,000-page standard-font fixture attributed about
21.8 seconds to successive page edits in DEV-17. PDFium's content
generator checks other pages and object references before changing shared
resources. Performing those checks in a single large editing document
made each marked page expensive. Bounded scratch documents preserve the
engine's checks and reduce the graph each edit must inspect. The final
candidate is still checked against the full original and by PDF.js.

The same baseline published 1,002 intermediate progress updates during
application. Coalesced worker messages and updates to the native progress
element avoid rendering the entire mark list for each update. The viewer
also avoids React work for scrolls that leave the mounted window and its
render priorities unchanged. Scroll anchoring, exact visible-page
selection and raster quality retain the existing logic.

The initial one-off profile reached Save As in 5.04 seconds for 1,000 pages
after the changes, compared with 24.88 seconds in the paired baseline
probe. Use the repeated acceptance table for headline comparisons. The
profiles keep the underlying operation and verification stages separate.

## Input budgets

Reading has a 512 MiB admission limit and a 20,000-page limit. Mutation
has a 64 MiB source ceiling and a 128 MiB output ceiling. Composition and
conversion have separate total and job budgets. Compression admits up to
64 MiB per PDF and 192 MiB per selection. Security admits up to 32 MiB and
Redaction up to 24 MiB, with additional device limits. These policies
continue to govern the original bytes, intermediate objects and decoded
images. Large-file support requires measured peak memory and resource
release beyond a successful parse.

[Performance measurements](DEV_18_BENCHMARK.md) ·
[Redaction engine source](https://github.com/embedpdf/runtime/blob/4e1acb1cf86b755e852b53fe590a7241fb3484ca/core/fpdfapi/edit/cpdf_pagecontentgenerator.cpp)
