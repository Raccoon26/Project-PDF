# DEV-14 validation

## Local checkpoints

- The baseline is DEV-13R Main `080484cd1241cb24ced1f3aaee9720230447f1bb`.
  Its 481 tests remain in the project.
- Frozen pnpm install and the focused PDF integration tests passed. These
  exercise copy independence, generated pages, page moves, inherited field
  values, custom appearance sharing and regeneration, tagged Widget
  references, passive calculation order, default layer visibility, and CJK
  comb text. Tests inspect serialized PDF bytes and use PDF.js where noted.
- The first DEV-14 Foundation attempt stopped at an unused TypeScript type
  import lint error. After correction the full retry passed. The final
  source completed formatting, lint, typechecking, production builds,
  336 TypeScript checks, 18 Rust tests and 138 Browser E2E tests
  (492 total). The existing 481 tests remain covered, with 11 additions.
- The focused production browser run passed 16 workflows. The derived-page
  workflow edits a copy before saving, adds a CJK comb field to a blank
  page and moves a widget there. It verifies values and appearances with
  QPDF and PDF.js after Save As.
- The HiDPI browser probe checked all six requested window sizes. The
  closed-inspector document heights at 390 × 844 and 1366 × 768 were
  495.2 px and 510.6 px. Opening the inspector on the 390 px layout gave
  the document 267.3 px of height, and closing it recovered 495.2 px.
  Both new control IDs have direct mouse and keyboard execution evidence.

## Windows and independent readers

Windows 10 Pro x64 build 19045 with WebView2 158.0.4370.61 passed the
bundled-assets native workflow with a local-only proxy. The workflow
used the Windows picker and Save As dialogs, verified existing CJK
fields, created and independently edited a page copy, created and
filled a field on a new page, and reopened the output. QPDF, Poppler
and PDF.js validated that output. Closing the document returned the
tracked canvas and Worker counts to zero. The native request audit and
application error count were both zero.

The external exchange started from a Chrome PDFium-authored document
with text, checkbox, radio, combo and multi-select controls. PDFNeko
edited a CJK value, moved its field under a new named hierarchy,
created an independent page copy and saved. Chrome PDFium reopened
it and saved a different CJK value. PDFNeko reopened that copy, kept
the other page's value intact and saved a further edit. QPDF checked
the structure, Poppler rendered the copied page and PDF.js confirmed
its saved value and appearance. The final document was displayed in
Edge, showing the updated CJK text and original choice states. The
browser exchange recorded zero external HTTP requests. Evidence is
under `.dev/test-output/dev14-reader-exchange`.

Acrobat Reader, other operating systems, physical touch and stylus,
manual screen readers and low-RAM hardware were not tested. The
reported historical user PDF is unavailable for retest. Existing
read-only behavior and mutation guards remain for complex tags, XFA,
invalid fields and signed or certified documents.

## Security

The dependency audit found six moderate and one low npm advisory and
seven existing RustSec warnings. The audits passed their configured
gates with no high-severity finding. No dependency, lockfile or CSP
change was made. JSON remains the form data exchange format. FDF
and XFDF require a bounded parser, action/reference filtering and
type-aware interoperability fixtures before exposure in the UI.

## Acceptance gates

Run `pnpm check:all` and `pnpm audit:deps` in the project-scoped Windows
environment. Build the bundled Windows executable without a development
server and run `node tests/native/windows_forms.mjs` with `PDFNEKO_NATIVE_EXE`
pointing to the scoped executable. This workflow exercises native file
selection and Save As and calls QPDF, Poppler and PDF.js on the saved files.
Run the production Web round trip through a separate PDF viewer and retain
the before and after evidence in `.dev`.

Local acceptance is `READY_WITH_LIMITATIONS`. The delivery PR records
the exact-head Push and PR checks, review and policy status, and Main
checks. The project has no DEV-14 release planned. See the
[benchmark record](DEV_14_BENCHMARK.md) for storage and repeated performance.
