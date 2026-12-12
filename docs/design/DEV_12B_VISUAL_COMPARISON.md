# DEV-12B visual comparison

Chromium production builds use the same synthetic 100-page PDF. The captured
document area is the actual CSS height of the PDF viewport.

| Size        | Locale | DEV-12A | DEV-12B |
| ----------- | ------ | ------: | ------: |
| 390 × 844   | KO     |  443 px |  495 px |
| 683 × 384   | KO     |  151 px |  201 px |
| 1024 × 768  | EN     |  395 px |  395 px |
| 1280 × 720  | EN     |  423 px |  423 px |
| 1366 × 768  | EN     |  511 px |  511 px |
| 1920 × 1080 | EN     |  823 px |  823 px |
| 2560 × 1440 | EN     | 1183 px | 1183 px |
| 3840 × 2160 | EN     | 1903 px | 1903 px |

The capture sequence covers both builds at the same sizes and retains
panels, button states, a forced loading sequence and an invalid synthetic
PDF. CSS viewport emulation and installed Windows runtime evidence are
recorded separately.

- [Compact before](evidence/dev12b/compact-before.png) · [Compact after](evidence/dev12b/compact-after.png)
- [1366 px before](evidence/dev12b/workspace-before.png) · [1366 px after](evidence/dev12b/workspace-after.png)
- [Short viewport](evidence/dev12b/short-after.png) · [Pending state](evidence/dev12b/pending-after.png)
- [Actual Windows WebView2](evidence/dev12b/windows-after.png)

The local interaction recording is
`.dev/test-output/dev12b/interaction-recording/PDFNeko-DEV-12B-interaction.webm`.
It shows local file selection, rail resizing, shape placement and movement,
Undo/Redo, search and a qpdf-validated save.
