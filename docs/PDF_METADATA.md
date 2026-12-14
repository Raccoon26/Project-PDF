# Document properties and metadata

Choose a PDF in **PDF security**. The file name and size come from the selected
file. The PDF version, page count, document dates, signature status, forms,
tagging, layers, attachments and metadata come from the PDF itself. The
document Info value takes precedence over XMP when both have a known field.

**Document metadata** edits the title, author, subject, keywords, creator,
producer, creation and modification dates, and document language. Use a full
date such as `2026-12-14` or a timestamp such as `2026-12-14T09:00:00+09:00`.
Leaving a changed field empty removes it. **Restore original values** restores
the draft. **Save As** applies the selected changes as one copy. Owner-authenticated
inputs keep their existing encryption and permissions during metadata saves.

The same fields update the active Info dictionary and the matching properties
of document-level RDF descriptions in XMP. Language also updates the catalog.
Saxes parses XML with namespace resolution, DTD and foreign instructions
disabled. Editing preserves unrelated XML properties and custom namespaces.
Use **Remove custom Info properties** to remove the whole custom Info group.
**Remove all document metadata** removes the Info dictionary, catalog XMP and
catalog language. The application validates the new document and verifies that
the previous document metadata objects cannot survive through reachable aliases.

These actions cover document properties. Page text, annotations, image metadata,
form values, layers, attachments and embedded PDF metadata may contain copies of
the same information. The privacy scope for permanent content redaction is a
separate milestone. Selective changes on malformed or unrecognized XMP stop
with an error. Full removal can still proceed when the original packet is not
shared through another reachable object.

## DEV-17 hidden-information cleanup

For a fresh copy without recognized metadata, use the explicit document
metadata option in [Redact PDF](PDF_SANITIZATION.md). The new PDF undergoes
reachable-object and revision checks before Save As.
