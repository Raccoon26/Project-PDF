# Page decorations

Open a local PDF and choose **Page decorations**. Add a text or image watermark,
printed page numbers, or headers and footers. The panel previews decorations on
the selected physical page and shows its logical label when the PDF has one.

- Select all pages, the current page, the thumbnail selection or physical ranges
  such as `1-5, 8, 12-20`. Odd/even and first/last filters refine the range.
- Text uses the bundled fonts. Noto Sans CJK covers Japanese, Korean and common
  Latin text. Liberation Serif offers Latin styles. Use the preview to check
  glyphs and fit before applying.
- Select or drop one local PNG, JPEG or WebP for an image watermark. Size is a
  percentage of the available width, with aspect ratio preserved. Choose
  placement, offsets, angle, opacity, stacking and optional repeated tiles.
- Use `{page}` in a number format, optionally with `{total}` for total physical
  pages or `{count}` for selected pages. Choose physical numbering, consecutive
  numbering within the selected pages, or the logical page label.
- Headers and footers have left, middle and right fields. Available inputs
  include `{physical}`, `{selected}`, `{total}`, `{count}`, `{label}`,
  `{date}`, `{title}` and `{author}`. The last three values come directly
  from explicit user input. Even pages can mirror the left and right fields.

Drag the draft or set offsets in physical PDF points or percentages. An opaque
source page can cover a behind-content watermark. Toggle the preview to compare
against the source. **Apply decoration** records a single shared Undo entry.
Use the list to edit, duplicate or delete a group. **Save a copy** writes the
standard PDF content locally.

Page groups follow logical page identity on reorder and deletion. Duplicated
pages inherit the original group membership, while newly inserted blank pages
can be included by changing the range. Physical numbers and selected-order
numbers are evaluated again for the current editing document. Extracted pages
use the numbering context of the open document. Merge and Split preserve printed
decoration content in existing inputs.

A matching PDFNeko record permits group editing after reopen. Standard external
watermark annotations are detected and preserved. Unidentified external marks
stay part of the source content. Their drawing commands may belong to original
text, imagery or other page artwork.

When independently modified files reuse one decoration ID, a conflicting record
can remain visible as ordinary page content after Merge. That record stays
outside the editable group list to preserve the original drawing.
