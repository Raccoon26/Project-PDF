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

Before recovery, `pnpm check:all` passed with 319 TypeScript, 18 Rust and 137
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

## Structural recovery evidence

The original safe-save path blocked structural edits because it never
allocated a separate field tree for composed output pages. The recovery
admits validated ordinary AcroForms. Seven byte-level tests cover shared
widgets, inherited flags, duplication, selection projection, independent
merge names, pending CJK changes with stable annotation slots, page geometry
and invalid ownership, XFA and calculation guards. PDF.js checks rendered
page text, navigation and form appearances. The first recovery Foundation
run caught a restriction on repeated logical IDs in three existing tests.
Using the new PDF page reference as widget ownership identity fixed all
three. The rerun passed 326 TypeScript, 18 Rust and 137 browser tests
(481 total). See `.dev/logs/dev13r-check-all.log`.

The Windows 10 Pro x64 native flow duplicated a saved CJK form, undid
and redid the duplicate, saved a new copy, checked separate field names
and checked appearances with PDF.js. QPDF checked the structure and
Poppler rendered both pages. WebView2 reopened the copy and released its
workers and canvases when closed. The native test logged zero external
requests and zero page errors.

Chrome PDFium saved a synthetic edited CJK text value and checkbox.
PDFNeko reopened and edited both; Chrome reopened the result and Poppler
extracted the edited CJK text. A second Chrome fixture changed a radio
selection, a keyboard-selected dropdown value and a multi-selection
list, and retained a text default. PDFNeko reopened and edited these values. See
`.dev/test-output/dev13r-external`. The typed-value check and renderer
screenshots distinguish saved values from visual previews. Edge was used
for earlier rendering and interaction evidence. Acrobat Reader, the
reported original annotation PDF and physical-device cases remain open.

See [the compatibility matrix](PDF_FORM_COMPATIBILITY.md) for the limits
on pending edits of duplicated and newly inserted pages, special document
graphs and clipped geometry. See [performance](DEV_13_BENCHMARK.md)
for readiness and repeated measurements.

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
