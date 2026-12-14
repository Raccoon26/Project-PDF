# DEV-17 validation

## Local acceptance

Working branch `dev/dev-17-redaction-sanitization` starts at Main
`08f6739a4e9ba8319d4fcc70c8f5e2f96e683767`. Frozen install and the final
`pnpm check:all` passed with **537 tests**, including 353 TypeScript,
18 Rust and 166 Browser E2E tests. The aggregate covers format, lint,
typecheck and both frontend builds. Its log is
`.dev/logs/dev17-acceptance-gate.log`. The test suite adds five TypeScript
and fourteen browser cases to the DEV-16 baseline. The delivery PR tracks
the hosted checks and merge decision.

The first aggregate run found a tablet-width regression in the shared
viewer. At 768×900 the document viewport measured 428.6 px. The expanded
tool list wrapped into an extra header row. The viewer now uses its
compact workspace selector for an open document at 741–1100 px. The
original viewport assertion remains in place.

The final native workflow reached verified Save As in the packaged
WebView2 application. It confirmed the output with QPDF, Poppler and
PDF.js, then reopened the saved file through the native picker. The
original fixture bytes were unchanged. The prior browser aggregate run
passed 164 tests. The one failing test expected an empty CLI text string
for attachments. The completed file had an empty attachment map, and
the corrected test verifies that map directly through QPDF JSON. The
targeted verification passed with the original attachment present and
the cleaned attachment map empty.

On the Windows checkout, saturated disk I/O delayed the Vitest fork
startup during the first aggregate runs. The supported threaded pool
with one worker passed all 353 TypeScript tests in 47 files in the final
aggregate. The Rust gate also passed formatting, Clippy and compilation.
The scoped environment can select that pool using the
[Windows development instructions](WINDOWS_DEVELOPMENT.md).

## Independent evidence

| Evidence              | Scope                                                                                                                                                                                                           |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PDF.js                | Candidate reopening and searchable text verification through the production Web workflow.                                                                                                                       |
| QPDF                  | Structural validation and expanded content checks on saved fixtures.                                                                                                                                            |
| Poppler               | Neighboring text and the unmarked page survive. Marked text and OCR disappear. Extracted RGB samples were overwritten within the mark. An unaffected invocation of the same image retains its original samples. |
| QPDF expanded streams | The partial vector fixture contains two rewritten paths outside the mark.                                                                                                                                       |
| Native Windows        | Windows 10 Pro x64 WebView2 passed offline file selection, redaction, verified Save As and reopen with zero external requests. The checks ran against the bundled-assets executable.                            |
| Chrome PDFium         | The Chrome PDF viewer reported a successful load of the native Windows Save As output.                                                                                                                          |
| Edge PDF Viewer       | The Edge PDF viewer loaded the native Windows output and reported both pages.                                                                                                                                   |

The latest native evidence is in `.dev/logs/dev17-windows-native-ui.log`.
The Chrome and Edge load checks are in `.dev/logs/dev17-independent-viewers.log`.
Acrobat Reader remains outside the measured viewer coverage.
Independent Poppler extraction also decoded the JPEG, transparent PNG and
its soft mask in the encoded fixture. All 28,800 extracted samples in each
image were 255 within the full-coverage marks. The unmarked neighbors and
the shared-image samples are covered by separate partial-area tests.

## Responsive layout

The final production layout showed the Apply control in the viewport at
all measured sizes. The browser reported no horizontal page overflow.
The 1366×768 capture used device scale 2. The other rows used scale 1.
The saved screen evidence and exact dimensions are under
`.dev/test-output/dev17-layout-final`.

| Viewport       | Document viewer height | Redaction preview height |
| -------------- | ---------------------: | -----------------------: |
| 390×844        |                 495 px |                   499 px |
| 683×384        |                 201 px |                   238 px |
| 768×900        |                 509 px |                   549 px |
| 1024×768       |                 373 px |                   576 px |
| 1280×720       |                 423 px |                   540 px |
| 1366×768 HiDPI |                 485 px |                   576 px |
| 1920×1080      |                 797 px |                   810 px |

Browser tests verified the Japanese and Korean narrow layouts, keyboard
activation, modal cancellation and focus restoration. The shared suite
also covers keyboard, IME, touch emulation, forced colors and existing
viewer controls. Physical touch and stylus input, manual assistive
technology and a physical high-DPI display remain outside the measured
environment.

Use the [benchmark record](DEV_17_BENCHMARK.md), [security review](DEV_17_SECURITY.md)
and [resume commands](RESUME.md) to reproduce the checks.
