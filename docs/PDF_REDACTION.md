# Permanent PDF redaction

Open **Redact PDF** and choose the source PDF. Draw an area, add an adjustable
area with the keyboard, select text in the preview, or find text across a page
range. Review the mark list and any nearby content. Undo and redo work on the
draft marks. Coordinate changes use the original PDF page space. Repeating an
area requires matching page coordinates, rotation and user units.

Use **Apply permanently** to produce a fresh copy. The local engine removes
covered text, rewrites supported image samples and cuts supported vector
paths. An existing invisible OCR text layer is treated as page text. The
preview outlines contain the original content until permanent application.
Use **Save As** after the verification and review step. The app proposes a
new filename and retains the original for review.

Literal searches and email, phone, Japanese postal code and date patterns
find candidates in extractable text. Examine the candidates before applying.
An image-only page can be marked by area. Text search does not provide OCR.
The optional whole-output text check raises an error if a marked search
term remains elsewhere in the candidate. An unmarked invocation of a
shared image may still contain the same samples. Include each relevant
occurrence in the selected scope.

| Input                                                                                  | Current policy                                                                                     |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Selectable text and existing OCR layers                                                | Apply the mark and check the saved glyphs.                                                         |
| Supported raster placements                                                            | Rewrite covered samples and inspect the decoded output image.                                      |
| Supported vector paths                                                                 | Rewrite intersecting paths and retain the adjoining portions.                                      |
| Ordinary intersecting annotations                                                      | Require explicit consent before the engine removes the annotation.                                 |
| Intersecting widgets, tagged pages, optional-content graphs or unresolved page streams | Decline area redaction when coverage cannot be established.                                        |
| Encrypted PDFs, digital signatures and XFA                                             | Keep the existing protection. For encrypted PDFs, use an authorized decrypted copy if appropriate. |

Metadata, comments, form data and attachments have separate cleanup
controls. The privacy check covers the selected areas, recognized data
and supported objects. Read the [sanitization scope](PDF_SANITIZATION.md)
and [validation record](DEV_17_VALIDATION.md).
