# DEV-17 security and dependency review

The Worker receives the local PDF bytes and approved local mark plan.
The browser and Desktop application use the same-origin packaged PDFium
and QPDF Wasm assets. The existing CSP, Tauri permission set and document
selection boundary apply. No document paths, search terms or results are
included in diagnostics. The Worker sends a localized error code to the UI.

The writer emits a fresh reachable graph. Verification compares the
original and output page geometry, checks unmarked decoded streams,
inspects marked-page glyphs, checks decoded output image samples under
the marks, checks selected sanitization categories and optionally checks
remaining marked search terms. PDF.js checks the resulting page metrics and
can independently scan the text. The UI withholds Save As when any
mandatory check fails. Review all unmarked copies of confidential material.

`@embedpdf/engine-runtime` and `@embedpdf/engine-runtime-wasm32` are pinned
at 3.6.0. Both are Apache-2.0. The upstream PDFium BSD-3-Clause and EmbedPDF
license text are copied into the web and Desktop assets and included in the
Windows notice generator. The app uses only the Wasm runtime. The build
checks its SHA-256
`dde08fd23e7852d8b83748feffb10c806106eb2f4be883733789a996f12dd01c`
before bundling its 7,924,542-byte payload. Vite emits a single content-hashed
binary per target. [Runtime package](https://www.npmjs.com/package/@embedpdf/engine-runtime/v/3.6.0) ·
[Wasm package](https://www.npmjs.com/package/@embedpdf/engine-runtime-wasm32/v/3.6.0) ·
[Upstream PDFium and EmbedPDF license](https://github.com/embedpdf/runtime/blob/4e1acb1cf86b755e852b53fe590a7241fb3484ca/LICENSE)

The npm registry still reports `@wasm-zoo/qpdf` 0.1.2 as the current release.
It packages QPDF 12.4.3. DEV-16 tracks newer parser availability fixes, and the
current Worker retains the bounded memory, input and execution policy.
The npm high-severity audit returned six moderate findings and one low
finding. The RustSec audit passed with the same seven allowed dependency
warnings. The Cargo dependency graph remains the same.
[Prior QPDF review](DEV_16_SECURITY.md) ·
[QPDF release notes](https://qpdf.readthedocs.io/en/latest/release-notes.html)
