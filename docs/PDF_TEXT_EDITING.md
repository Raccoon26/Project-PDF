# Add text to a PDF (DEV-07)

Open a PDF, choose **Add text**, then click the page (or focus its placement area and press Enter).
Enter text in the contextual panel. Choose a font, size, color, weight, italic/oblique, alignment,
line spacing and box dimensions. **Apply text** commits one undoable edit; **Cancel text edit**
discards only the draft. Page editing, PDF saving and conversion wait until the draft is resolved.
The panel sits beside the page on wide screens and below the page on narrow windows.

Click an added object to select it, double-click or choose **Edit text** to change it. Drag to move;
use its lower-right handle or numeric dimensions to resize. Arrow keys nudge by one physical PDF
point; Shift+Arrow uses ten. Delete/Backspace removes the selected object. Escape deselects or cancels
the active draft. Ordinary typing and IME composition stay inside the text input. Undo/Redo shares
one history with page edits; typing and dragging do not add one entry per character or pointer frame.

Choose **Select PDF text** to return to normal selection/search/copy. Committed additions participate
in local search, thumbnails and explicit image exports. Draft text is not searchable until applied.
**Save a copy** writes actual vector PDF text with embedded subset fonts, preserving supported original
content. Reopening the saved file treats added text as normal source PDF text. DEV-07 does not retain
an editable object project inside the PDF and cannot directly re-edit original PDF text; keep the
open session until you have finished editing. Original files are not overwritten.

## Fonts, languages and fidelity

Bundled Noto Sans CJK covers Japanese kana/kanji, Korean Hangul, Latin, numbers, common symbols and
full/halfwidth text. Its Han shapes use the Japanese regional variant. Liberation Serif offers Latin
regular/bold/italic/bold-italic. Noto italic is a declared 12-degree oblique, not a separate italic master.
The same local glyph metrics/outlines drive preview and PDF placement. No system-font fallback or
remote font service is used. Missing glyphs and unsafe inputs produce an error, never silent deletion
or replacement. Emoji, complex shaping scripts and all Unicode characters are not universally supported.

Explicit line breaks are preserved visually; automatic wrapping keeps grapheme clusters together.
PDF readers may infer spaces/reading order differently, especially overlapping or rotated objects.
Text extraction is not a complete structured-document/PDF/UA reconstruction. The JA/EN/KO application
labels are separate from actual font glyph coverage. Browser synthetic composition tests are not
certification of every physical OS input method.

Fonts load on first text use. The bundled CJK faces total about 43.55 MB plus 1.52 MB for Serif; output
PDFs embed used glyphs, not these entire assets. Static asset source, license and checksums are in
[font provenance](../assets/fonts/README.md). Unsupported PDF structures keep the existing explicit
compatibility refusal: signed/certified, encrypted, complex forms/tagged or unknown unsafe content is
not silently rewritten. Crop hides content and is not secure redaction.

## Coordinates, limits and safety

Objects use physical-point local boxes and an affine mapping to their logical page's source PDF space.
Zoom/Actual Print Size do not edit them. Page reorder/duplicate/delete/rotation/Crop/Resize and history
retain the correct logical instance. Resize retains the previous visible clip; text outside a page
can remain in PDF content, as with other cropped source content. Move important content inside the
visible page before saving. Duplicated text uses a ten-point visible offset.

Work is local, bounded and cancellable. Current safety budgets include 10,000 UTF-16 code units per
object, 200 objects per page, 2,000 per document and 200,000 total code units; preview outlines and
history also have byte budgets. Exceeding a budget produces a recoverable error; output quality is
never reduced automatically. Save cancellation/errors preserve the original and dirty edits. Closing
or replacing a document releases its layout Worker, preview cache and loaded editor FontFaces.

Actual Windows/WebView2, low-spec Windows hardware, manual IME and screen-reader checks remain
unverified until recorded in the validation matrix. Linux native results do not substitute for them.
