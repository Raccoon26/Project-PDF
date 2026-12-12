# DEV-11 architecture

The shared editor stores one immutable decoration group with stable page IDs.
Group edits and logical page commands use the same bounded Undo/Redo history.
The browser or desktop imports images via the existing local image intake.
Visible pages use glyph outlines prepared by the same local font engine as output.

The save Worker lays marks out in visible physical coordinates and maps them into
the page CropBox, rotation and UserUnit. Reusable Form XObjects hold text and
image placements. The existing font subset and image embedding paths share
programs, image resources and PNG alpha masks across the output. Page streams
invoke forms under bounded matrices and isolated graphics state. The underlying
content streams are preserved, with background and foreground invocations on
their respective sides of the original. Running text and numbers use pagination
artifacts. Watermarks use layout artifacts. See the
[PDF artifact rules](https://opensource.adobe.com/dc-acrobat-sdk-docs/standards/pdfstandards/pdf/PDF32000_2008.pdf#page=583)
and the [Form XObject rules](https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf#page=225).

Editable marks use a bounded versioned record referenced by their isolated
invocation streams and forms. On read, the adapter validates stream grammar,
resource references and record data before admitting a group. It leaves unknown
or malformed marks intact. Retained resource objects may still contain prior
visible content after removal. Decoration removal is separate from redaction.

Eligible unchanged-order documents use the original page graph, including
supported forms, widgets, tags, layers, links, annotations and name trees.
Structural operations use the existing remapping path. Signature certification,
encryption and unsafe actions remain under the established admission checks.
Native permissions, CSP and process-local file boundaries are unchanged.
