# DEV-13 validation

DEV-13 is under development from DEV-12B PR #36. The branch uses synthetic
PDF and form values. The previous milestone's CPU tail, memory and CPU
observations, individually unverified controls, physical touch and pen,
screen reader, physical 4 GB and 8 GB hosts, and GPU-path limitations
continue to be tracked. The reported historical annotation-bearing PDF
was unavailable.

The integration tests use external-style pdf-lib forms and PDF.js
reparsing. They cover six field types, CJK, paired choices, a radio group
split across pages, and selective vector flattening with a preserved
link. Browser workflows exercise an actual download, qpdf structure checks,
Poppler rasterization or text extraction, PDF.js annotation inspection,
JSON, shared history and the three locales.

The final `pnpm check:all` passed with 319 TypeScript, 18 Rust and 137
Browser E2E tests (474 total). It includes format, lint, type checks,
production Web/Desktop UI builds and the Rust workspace gates. The frozen
install succeeded. The local browser scenario verified the first form
value can be saved directly with Ctrl+S while focus is in the input.

Native WebView2 on Windows 10 Pro x64 (build 19045) verified the PDF file
picker, CJK entry, Undo/Redo, a new checkbox, native Save As for PDF and
JSON, and opening the saved PDF again. qpdf checked syntax and stream
encoding. PDF.js inspected the saved values and normal appearances.
Poppler rendered the page and extracted the original body plus the
new input. The native workflow saw no external application requests.

Microsoft Edge and Google Chrome's built-in PDF readers rendered that
same saved PDF with visible CJK, a checkbox and the original page body.
The test changed the checkbox in both readers. The external-viewer Save As
round trip was not confirmed. Acrobat Reader and the physical-device
acceptance cases remain unverified. On the inspected Windows host,
Poppler reported absent fallback display fonts for Symbol and
ArialUnicode. The embedded CJK output remained visible and extractable.

The combined browser evidence exercises all 64 new control identities.
The Foundation E2E trace directly covers 51. The scoped supplemental
workflow covers the remaining 13, including cross-page radio widgets,
property changes for choice fields, field deletion and duplication,
page flattening, and list paging. qpdf and pdf-lib verified the
supplemental saved form. Evidence is in `.dev/logs/dev13-forms-controls.json`
and `.dev/test-output/dev13-extra-controls`. The supplemental script
`.dev/test-output/dev13-extra-controls.mjs` uses the scoped production
test server. The combined evidence does not cover every combination of
language, input method, accessibility state and physical device.

Preserve the page-rewrite guard for reorder, crop, resize, delete, clone
and cross-document page composition of form graphs until the corresponding
field and widget remapping is verified. Native page rotation is available
where the form graph is eligible. Control state and device coverage and the
normal-rate reaction target remain open gates. See
[benchmark and storage evidence](DEV_13_BENCHMARK.md).

## Security

The form UI tests and Windows WebView2 test observed zero external
application requests. The active-action and signature protections,
permitted IPC command list and CSP remain in force. The local single-file
Save As adapter allows the form JSON envelope with a 1 MiB bound. Its
separate raster and PDF batch format list remains restricted. The npm
high-severity audit passed with the existing 6 moderate and 1 low
advisories. Cargo Audit passed with 7 existing warnings. Neither lockfile
changed.

## Resume

Use the scoped Windows environment and run the form integration tests,
production builds and `pnpm exec playwright test forms.spec.ts`.
`tests/native/windows_forms.mjs` accepts `PDFNEKO_NATIVE_EXE` pointing to
the packaged-assets Windows binary in the checkout. It uses the existing
native picker and a scoped WebView2 profile. Retain the complete
`pnpm check:all` log in `.dev/logs`.
