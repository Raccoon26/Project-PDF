# PDF compatibility — DEV-03 Phase 1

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
