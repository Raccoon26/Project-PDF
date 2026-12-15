# DEV-18 validation

Working branch `dev/dev-18-perf-01` starts from DEV-17 Main
`112668339238fc506497651b2f07ca43b5f319d3`. Local acceptance is
**READY_WITH_LIMITATIONS**. The Foundation suite, native workflows,
independent PDF validation and ordinary UI response gate passed. The
throttled UI challenge targets and the physical device scope remain
documented limits. The delivery PR records the exact-source GitHub
checks, applied review rules, merge and Main workflow results.

Frozen install passed. The complete `pnpm check:all` on the optimized
product passed format, lint, type and boundary checks, both production
builds, 355 TypeScript tests, 18 Rust tests and 167 Browser E2E tests.
All 537 baseline tests remain, with three tests added for 540 total.
Logs are `.dev/logs/dev18-frozen.log` and
`.dev/logs/dev18-foundation-final.log`. Poppler emitted font-map warnings
for existing fixtures while the associated assertions passed.

The batch regression checks ordinary PDF text and output object streams,
the original source bytes, untouched pages and varying page sizes in a
single file. QPDF inspected the compressed cross-reference entries and
Poppler extracted every retained text occurrence without the selected
term. Existing tests cover OCR, shared and transparent imagery, vector
content, protected input, term residue and Unicode. The Redaction stage
probe reached verified Save As for 1, 100 and 1,000 pages with zero
external requests.

## Native and independent readers

Windows 10 Pro x64 WebView2 ran the bundled production frontend in the
native Tauri debug build, with a blocked external proxy and scoped
profiles. The viewer opened a 262,144,856-byte synthetic PDF through the
native picker, rendered page 1 in 2,921 ms including picker confirmation,
and replaced it with a 1,000-page file. The last page rendered. Five
replacements ended with zero Canvas after closure. Annotation and image
editing, CJK form editing, native Save As and reopen, compression, and
the saved file's editable form passed.

The security runner first completed encryption, metadata, rotation and
decryption, then stopped on a hidden wide-layout launcher. The runner
now selects the supported compact workspace control when the button is
hidden. The full rerun passed wrong-password recovery, CJK metadata,
AES-256 permissions, password rotation, decryption, native reopening
and actual certification protection. Redaction passed cancellation of an
active 250-page operation with all marks retained and no save candidate.
All six native workflows recorded zero off-origin app requests.

QPDF checked structure and encryption parameters. Poppler checked
retained text and Redaction residue. Separate PDF.js loads checked page
counts, annotations, CJK form values, AES-256 passwords and saved metadata.
Chrome PDFium and Edge PDF Viewer each opened the two-page native
Redaction output. The native test retained the unchanged original and
reopened the saved copy. See `.dev/logs/dev18-native-*.log`,
`.dev/logs/dev18-chrome-pdfium.log` and `.dev/logs/dev18-edge-pdf.log`.

Production Chrome screenshots covered seven viewports from 390×844 to
1920×1080, including 1366×768 at device scale 2 and reduced motion.
The document viewer was 495.2 px high at 390×844 and 484.7 px at
1366×768 in the recorded run. Redaction controls fit the viewport width
with the editor scroll available. E2E retains JA, EN and KO, keyboard,
touch emulation, pointer and focus coverage. No new controls are exposed.
Raw measurements and screenshots are under `.dev/test-output/dev18-layout`.

Physical 4 GB and 8 GB devices, Windows 11, hardware touch and stylus,
GPU presentation, Acrobat Reader and manual assistive technology remain
outside this environment's verified scope. Browser device hints and CPU
throttling exercise budget behavior in the available workstation.

## Dependency audit

Dependency checks retained six Moderate and one Low npm advisories and
seven RustSec warnings, with zero High/Critical npm findings and zero
RustSec vulnerability errors. See [dependency review](DEPENDENCIES.md).

[Architecture](DEV_18_ARCHITECTURE.md) ·
[Comparisons](DEV_18_BENCHMARK.md) · [Storage](DEV_18_STORAGE.md)
