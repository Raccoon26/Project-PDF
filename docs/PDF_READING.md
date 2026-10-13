# Reading, finding text and physical size

DEV-06 uses the same local viewer on Web and Desktop. Open a PDF, then drag over its real text and use
Ctrl+C/Cmd+C or the platform's normal Copy context menu. Several lines and adjacent mounted pages can
be selected. Virtualization deliberately removes distant pages: selecting an entire thousand-page
PDF by dragging is not supported. Copy/search/zoom do not change the PDF, dirty state or Undo history.

## Search and navigation

Choose **Search document** or focus the PDF workspace and press Ctrl+F/Cmd+F. Type a phrase. Search
shows its scanned-page progress until complete, the active result/known count and the result's page.
Enter/Shift+Enter and Next/Previous move through results, wrapping at the ends. Cancel retains clearly
labelled partial results; Close/Escape clears them and restores focus. Editing pages invalidates old
results; press Enter to search the edited document again. Replacing/closing a PDF discards its search.

Matching ignores case and normalizes Unicode compatibility characters and whitespace. Fullwidth text,
ligatures and decomposed characters can match without changing the original copied string. Item
boundaries and line breaks are supported; reading order, word spacing and font Unicode mappings still
depend on the PDF. Columns, vertical/complex scripts and broken font maps can require future work.
Scanned images have no selectable text without an existing text layer; **no OCR** is performed.

First/Last, Previous/Next, page number and thumbnails share the existing logical page order. In the
focused workspace, Ctrl+Home/End and Page Up/Down navigate; typing controls retain normal key behavior.
Search automatically scrolls the matching page and highlight into view. Search is limited to 512 query
characters, 10,000 retained matches and bounded per-page extraction; excessive input reports incomplete
search rather than silently presenting a truncated total as complete. Search stays in memory locally.

## Zoom and calibration

| Mode              | Meaning                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------- |
| Fit width         | Fit the current page's physical aspect to available workspace width                         |
| Fit page          | Fit both width and height, adapting to sidebar/tool panels                                  |
| 100%              | Existing viewer convention: one physical PDF point per CSS pixel                            |
| Manual            | Enter 25–500% and press Enter, or use zoom buttons                                          |
| Actual Print Size | Physical PDF points converted to CSS pixels using an estimated or calibrated screen density |

Physical dimensions include UserUnit, Crop, Resize and rotation. One inch is 72 PDF points. The default
print-size estimate uses 96 CSS pixels/inch, so it differs from 100%. It cannot determine a monitor's
real DPI reliably from browser information.

Choose **Calibrate screen**, measure the complete displayed line with a real ruler, enter its measured
length in millimetres and apply. The new CSS-pixels/mm value applies immediately. Re-measure the line
if necessary, change the value or reset. Only the numeric calibration and reported display properties
are stored on this device; denied storage falls back to this session. The line may require horizontal
scrolling in a narrow calibration panel: measure between both endpoints at the same screen scale.

Recalibrate after browser zoom, OS scaling or monitor changes. A detected change displays a warning;
two monitors may report identical properties, so detection is not guaranteed. Even a saved calibration
is valid only for the measured display environment. Automated size calculations are **not physical
hardware certification**, and this is not a print-management system.

## Compatibility and accessibility limits

Text uses PDF.js's official layout and the same transforms as the canvas. Fully clipped text runs are
excluded, but partially cropped runs retain original characters: **Crop is not redaction**. Native
selection/reading order follows the source PDF. Canvas and highlight overlays are hidden from screen
readers to avoid duplicate reading; text remains available. This does not claim PDF/UA conformance or
complete semantic structure. Search controls/status and focus are localized in Japanese, English and
Korean. Forced colors, narrow windows and keyboard interaction have automated checks; real assistive
technology and Windows/WebView2/physical low-spec hardware remain part of the release matrix.
