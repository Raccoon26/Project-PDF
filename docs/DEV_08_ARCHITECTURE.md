# DEV-08 image and shape editing architecture

Status: implementation and acceptance are in progress. This describes the current design; it does
not assert that all DEV-08 requirements or platform tests have passed. See
[validation](DEV_08_VALIDATION.md) for evidence and remaining gates.

## Shared editing model

A logical page can carry added text, graphic objects and an explicit order of object IDs. Graphic
objects contain a source-space affine matrix, optional clip, dimensions and either an immutable image
asset reference or vector shape properties. The existing text placement and visible-coordinate
transforms supply the same coordinate semantics for all three kinds; screen pixels are not stored as
PDF coordinates. The page editor owns the history and dirty state for both page and object operations.
Object reordering is a page edit, and a completed drag commits one transaction rather than a history
entry per pointer movement. Page copies have independent object state while immutable image data can
be shared. Existing source content is below the added-object stack; this feature does not reorder
original PDF objects.

The shared React workspace uses the existing selection and editing context, placement surface and
page virtualization. SVG previews use the same shape-path description as output. Inspector drafts
are validated before application. The viewer does not regenerate the PDF on each drag. Read mode
continues to expose the PDF text layer. Preview URLs, Workers and document-scoped resources must be
released on cancellation or document replacement; this remains a validation gate, not an assertion
that every platform lifecycle has been exercised.

An open document uses a window-height workspace with one vertical page viewport. The existing
virtualizer measures that viewport with a ResizeObserver and keeps its page-relative scroll anchor
when panels or zoom change. The thumbnail rail collapses independently. The contextual object
inspector docks on the right in wider windows and below the document in narrow ones. Pane visibility
does not change the selected page and object identities. A small placement status supplies the
instruction until an object requires properties.

During overlay rendering, each mounted page computes its geometry and the order of its committed
objects once. Child objects reuse that geometry and look up their stacking levels by ID. This
keeps preview ordering aligned with export and avoids repeating page and order scans for every object.

Web image drops and Windows file grants go through the same editor import job and local codec
admission. The job captures the current logical page ID when it starts. On success it fits the
oriented image to that page and commits one centered graphic to the shared history. The new image
is selected for immediate resizing. Page clicks do not participate in the import transaction.
The toolbar reports preparation, read, decode and placement failures. Native picker and drop paths
share pre-read resource limits and revoke the grant after import, cancellation, or refusal. PDF
drops keep the viewer's existing open and dirty-document confirmation behavior.

## Local image admission

The image Worker inspects the selected local file before decoding. Current admission limits cap one
file at 20 MiB and 32 million pixels, with potentially lower device-budget limits; the editor also
limits document assets. JPEG metadata filtering removes EXIF and other private application/comment
segments without recompressing the image scan, while retaining the color information needed by the
supported output path. The extracted JPEG orientation is represented separately. PNG private text
and time metadata are removed; WebP is decoded locally and converted to lossless PNG for PDF output.
A bounded preview is generated separately from the source asset. Asset identities derive from the
sanitized content and orientation, so objects and history may share bytes.

Admission is intentionally conservative: animated images, PNG EXIF, WebP EXIF, 16-bit PNG and
unsupported color/profile combinations are rejected rather than silently altered. Local image
processing has no external URL, API or document upload. Verify the exact compatibility of a given
file before claiming support for its metadata or profile.

## Output and preservation

The existing composition backend checks the graphic plan and compatibility policy, then traverses
text and graphics in their shared order. Graphic output adds actual image XObjects and PDF vector
paths with color, stroke and opacity; it does not rasterize the source page. Reused immutable image
assets can share an embedded XObject. Existing page content streams are isolated with graphics-state
save/restore and resource dictionaries are copied before modification. The output is reparsed and
checked alongside existing preservation checks before success is reported. Unsupported signed,
encrypted or complex structures continue to follow the existing compatibility gate; this document
is not a blanket preservation guarantee for every PDF.

The path generator covers rectangles, ellipses, lines and single- or double-headed arrows. Preview,
explicit raster output and PDF paths share geometry, including endpoint and arrowhead calculations.
Clipping, rotation, crop, resize, nonzero page origins and UserUnit require independent cross-renderer
validation; implementation of the transforms alone is not proof of pixel-level agreement.

## Boundaries and outstanding acceptance

There is no new network dependency, PDF processing service, external image request, or new native
permission in this design. Existing local input and save adapters and the Worker/job cancellation
contracts remain the integration points. Final browser and native execution, independent PDF parsing,
coordinates, memory/large-document benchmarks, accessibility, security audit and CI must be recorded
for the final source revision. Linux native results do not establish Windows/WebView2 behavior.
