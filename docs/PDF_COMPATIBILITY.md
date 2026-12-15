# PDF compatibility — DEV-03 Phase 1 / DEV-04 geometry

DEV-19 exercised the installed viewer with local Word, Excel and PowerPoint
2021 exports, scanned pages, international text, navigation and forms,
passive layers, hybrid XFA and one ordinary PDF with a 2.0 header. The
viewer reports protection on operations that could change tagged structure.
The [installed compatibility record](DEV_19_VALIDATION.md) gives the read,
guard and round-trip evidence for each tested structure.

DEV-18 uses batch editing for eligible standard Type 1 font pages and
keeps document-wide editing for complex Redaction inputs. The output
preserves the page tree and uses compact QPDF object streams for larger
files where the source PDF version supports them. All output checks
remain in force.
[Compatibility and resource bounds](DEV_18_PERFORMANCE_AUDIT.md)

DEV-16 evaluates local authenticated document metadata rewrites separately
from page and content mutations. Review [security format support](PDF_ENCRYPTION.md)
and [document metadata](PDF_METADATA.md) for the specific formats and operations.

DEV-15 preserves the object graph when optimizing streams and shared image
resources. Lossy resampling requires an identified color model, filter
and physical placement. Outputs reopen before the user can save them.
Encrypted, signed, certified and XFA documents have rewrite restrictions.
[Compression support](PDF_COMPRESSION.md) describes eligible images and
resource limits.

DEV-14 adds verified in-place editing for tagged form fields and scoped
composition for one standard optional-content source. See
[advanced form compatibility](PDF_FORM_COMPATIBILITY.md) for the supported
configurations and protected cases.

DEV-13 adds an in-place AcroForm field and appearance writer for safe,
supported widgets. Its structural composer remaps ordinary field trees
through page selection, geometry and multi-source composition. Special
graphs still use the page-order-preserving path when eligible. See the
[form compatibility matrix](PDF_FORM_COMPATIBILITY.md)
for format, signature, viewing, editing and remapping coverage.

DEV-12 keeps approval signatures, declared certification and unfilled signature
fields available for viewing. Supported detached CMS signatures are verified
against the original byte ranges. The current full rewrite is blocked for
protected or ambiguous signature structures. Visual signatures use the managed
content path in eligible documents. See [signature security](PDF_DIGITAL_SIGNATURE_SECURITY.md).

DEV-11 adds a page-order-preserving path for decorations in eligible passive
documents, including hierarchical AcroForms. Page objects and content streams
remain in the original graph alongside bounded standard decoration forms.
Tagged and layered source documents can retain their original structures.
Protected, encrypted, XFA or unsafe-action documents retain their existing
restrictions. Structural operations still follow the composition policy below.
See [managed and external marks](PDF_DOCUMENT_DECORATIONS.md) and
[DEV-11 validation](DEV_11_VALIDATION.md).

DEV-10 adds navigation editing and extends the order-preserving save route. It can retain
eligible passive forms, tag/layer graphs and unrelated name trees while changing supported
navigation objects. Structural edits still use the composition policy below. See
[the DEV-10 per-structure coverage](PDF_NAVIGATION.md) and [validation](DEV_10_VALIDATION.md).

The shared inspector/serializer is connected to existing single-document page management.
Browser regression verifies supported annotations/links export and password editing refusal.
Merge/Split uses the same adapter. Current workflow acceptance and release limits are recorded in
DEV_03_VALIDATION.md; this matrix does not promise compatibility with every Office-produced PDF.

| Structure                                         | Phase 1 policy / implementation                                                                                                                                                           |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page content/fonts/vectors/geometry               | Copy objects without rasterization; reparse count/dimensions/rotation and compare per-page stream hashes for exact order; independent PDF.js text checks                                  |
| URI Link                                          | Preserve HTTP/HTTPS/mailto action and rectangle; no action is executed; reject unsafe scheme/control characters/chained actions                                                           |
| Internal/named destinations                       | Resolve source page identity; remap surviving destinations; duplicate target chooses first surviving instance; remove absent-target link and report warning                               |
| Text/Highlight/Underline/StrikeOut/FreeText/Popup | Preserve page-local dictionaries/resources; remap P and local Parent/Popup references; reject unknown subtype, cross-page relationship, reply chain or extra action                       |
| ViewerPreferences                                 | Preserve scalar recognized preferences; PrintPageRange remains specifically unsupported until remapped                                                                                    |
| PageLayout/PageMode/Version                       | Require PDF name values; preserve first-source display policy; missing outlines disable UseOutlines                                                                                       |
| Names/Dests                                       | Only destination trees; bounded traversal and duplicate/cycle detection, namespaced keys for merged sources; links/outlines use explicit targets                                          |
| Outlines                                          | Basic bounded GoTo hierarchy; group merge roots by source; prune destinations outside output while retaining parents with surviving children                                              |
| PageLabels                                        | Materialize each original displayed Roman/decimal/alphabetic/prefix label as output per-page prefix; duplicated labels may remain duplicated and are not page IDs                         |
| OutputIntents                                     | Preserve single-source validated intent dictionaries/profile streams; mixed-source intent combination is specifically rejected                                                            |
| MarkInfo                                          | Preserve untagged scalar information; true Marked/StructTreeRoot/StructParents remain view-only pending structure-tree remap                                                              |
| Info/XMP/Lang                                     | Single-source split preserves metadata; multi-source merge uses filename-derived title, no synthesized author/dates and no conflicting source XMP; issue merge-metadata notice            |
| AcroForm                                          | View-only; classify terminal known fields with normal appearance stream as simple, hierarchical/missing-appearance as complex, XFA separately; no field values are flattened or discarded |
| Signatures                                        | View-only for signature fields, signature dictionaries/ByteRange and certification Perms; no silent signature invalidation                                                                |
| Attachments/layers/unknown structures             | Specific capability reason; no silent removal or execution                                                                                                                                |
| Unsafe actions                                    | JavaScript/Launch/remote GoTo/form submission/etc rejected; output never executes PDF actions                                                                                             |

Forms follow-up (DEV-04+): resolve inherited field type/flags, widget-page ownership and normal/state
appearance streams; remap fields to surviving pages; namespace colliding field names in merges;
validate saved values in independent viewers. No full form editor or signature workflow in DEV-03.
The simple classification is an inspection distinction, not permission to edit forms.

Graph inspection is iterative and bounded (100,000 objects, nested direct-object depth 64);
name trees/outline hierarchy are bounded and cycle-checked. Whole-buffer parsers still need Worker
termination and aggregate input limits; these checks are not a proof against every decompression bomb.
Malformed structures fail before saving. No diagnostic contains document text, field values, URLs,
paths or passwords. Reason codes are mapped to JA/EN/KO friendly explanations without exposing PDF field values.

Backend tests: tests/integration/{compatibility,composition}.test.ts. Browser workflows include a generated Office-like fixture containing text, URI/internal named links,
metadata, ViewerPreferences, Lang, outlines and Roman page labels. It is synthetic, not an actual
Microsoft Office export. Independent PDF.js checks exact content/destinations/labels and qpdf checks
output structure; Linux native offline workflows also reopen outputs. See DEV_03_VALIDATION.md.

## DEV-04 geometry additions

Crop preserves MediaBox/content/resources and adjusts the visible CropBox. Resize preserves vector/text/
image objects with a uniform affine wrapper and retained original crop clip. All Page Boxes, origin,
rotation, UserUnit and explicit/missing optional-box semantics are independently tested. Blank pages
are valid empty page dictionaries with shared document metadata, no fake source or rasterized content.

Supported annotations and XYZ/FitH/FitV/FitBH/FitBV/FitR bookmark/link destinations transform together
with content; URI strings and first-surviving-duplicate target policy remain. Appearance streams remain
Form objects. Fixed-appearance flags, unknown/border-effect geometry, unsafe appearance states and
annotations intersecting the retained crop boundary are explicitly refused for affine resize. Existing
non-geometry export is preserved. See PDF_PAGE_GEOMETRY.md for the exact conservative policy and
DEV_04_VALIDATION.md for executed output/browser/native evidence. Forms/signatures are still protected;
DEV-04 is not authorization to enable form rewriting.

## DEV-09 annotation-only export

DEV-09 preserves eligible document graphs that lack a safe page-remapping path. The
annotation-only route keeps the original page identities, order, form and structure
objects, and opaque annotation dictionaries. It limits mutation to the approved
annotation objects and verifies reopened dictionaries and stream bytes. The old
composition gate still applies to page remapping.
[Supported annotation structures and editing limits](PDF_ANNOTATIONS.md)

## DEV-17 redaction and sanitization

See the [redaction support matrix](PDF_REDACTION.md) and the
[hidden-data cleanup policy](PDF_SANITIZATION.md) for supported formats,
document protection and unavailable operations.
