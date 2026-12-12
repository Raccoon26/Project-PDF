# PDF annotations and freehand ink

Open a local PDF, then choose **Annotations** in the reading toolbar. Select PDF text
and choose Highlight, Underline or Strikeout. The text-selection tool leaves overlapping
annotation hit areas inactive. Mark one page at a time. On scanned pages without a text
layer, use Freehand ink or add a note.

Choose Freehand ink and draw a stroke on the page. Choose Add note, click the page and
enter the note in Annotation properties. Apply changes before saving. Select annotations
on the page or use the list and its page/type filters. The list also reaches annotations
that overlap. Move a note or ink within its page by selecting Move and choosing the new
position. Undo and Redo include committed annotation changes. Save a copy writes an
editable local PDF without altering the original.

| Subtype        | Read and display                        | Create | Change properties               | Move                  | Delete | Preserve and remap                                                       |
| -------------- | --------------------------------------- | ------ | ------------------------------- | --------------------- | ------ | ------------------------------------------------------------------------ |
| Highlight      | QuadPoints and original PDF appearance  | Yes    | Color and opacity               | Tied to selected text | Yes    | Yes, within geometry policy                                              |
| Underline      | QuadPoints and original PDF appearance  | Yes    | Color, stroke width and opacity | Tied to selected text | Yes    | Yes, within geometry policy                                              |
| StrikeOut      | QuadPoints and original PDF appearance  | Yes    | Color, stroke width and opacity | Tied to selected text | Yes    | Yes, within geometry policy                                              |
| Ink            | InkList and original PDF appearance     | Yes    | Color, width and opacity        | Same page             | Yes    | Yes, within geometry policy                                              |
| Text           | Note icon and Unicode text              | Yes    | Body, color and opacity         | Same page             | Yes    | Yes, within geometry policy                                              |
| Other subtypes | Existing PDF.js display where supported | —      | —                               | —                     | —      | Preserve in supported exports; opaque types use the page-preserving path |

The editing columns apply to standalone annotations with bounded, understood geometry and
an indirect identity. Read-only or fixed-appearance flags, relationships such as popup or
reply chains, optional-content membership, structural tags, rich text, malformed geometry
and unrecognized appearances can restrict edits. Original appearances remain visible in
those cases. Device pen pressure affects the ink appearance when the browser reports it.
Standard InkList retains the editable centerline. External readers can retain the pressure
appearance, while rebuilding an imported appearance uses the standard uniform border width.

## Storage and geometry

The mutation Worker inspects a bounded projection of the five subtypes. Page-local changes
use source annotation array slots within a fingerprinted document. The per-page layer paints
only live additions and replacements. Original appearances are drawn by PDF.js, with its
operator filter hiding just the modified/deleted source references on the edited page.

Text markup uses selected glyph fragments on the PDF.js text layer, clipping to actual
text ranges. Oriented glyph rectangles are measured in text-local axes and transformed back
through the existing page matrix. The annotation array uses the Z ordering read by Adobe
viewers and supplies an explicit normal appearance. [PDF 32000-1 text markup](https://opensource.adobe.com/dc-acrobat-sdk-docs/standards/pdfstandards/pdf/PDF32000_2008.pdf#page=411) ·
[Reader QuadPoints order](https://api.itextpdf.com/iText/dotnet/9.3.0/classi_text_1_1_kernel_1_1_pdf_1_1_annot_1_1_pdf_text_markup_annotation.html)

Ink captures one primary pointer, samples coalesced events and commits one history entry
after release. Cancellation drops the draft. The preview updates on animation frames, and
the committed appearance uses rounded, smoothed segments. Coordinate, point, annotation and
note-character budgets apply in both the editor and the mutation Worker.

The existing composer remaps annotations for supported page edits, extraction and composition.
Crop keeps original coordinates; affine Resize transforms annotation geometry and supported
appearances. Resize refuses geometry that would reveal a clipped live annotation. Unsupported
original appearance transformations can stop a save. The page-preserving path is available after structural inspection for eligible unknown
annotations, simple forms with existing appearances, tags or layers. It keeps object and page
references and reopens the written file to compare indirect objects and stream bytes.

Signed, encrypted and unsafe-action documents retain their existing restrictions. The Worker
does not execute appearance or action content and the UI renders note contents as plain text.
New annotations carry timestamps and generated identifiers without OS account or device
details. No renderer or platform permission was broadened.
