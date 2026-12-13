# PDF form compatibility

| Field                                               | Read and fill                                     | Create and configure                                  | Save and flatten                                     |
| --------------------------------------------------- | ------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------- |
| Text and multiline                                  | Supported with a valid tree and field value       | Name, label, maximum length, style, bounds and flags  | Current and default values and local-font appearance |
| Single-line comb text                               | Supported with a valid maximum length             | Comb flag is available with a positive maximum length | Standard flag, CJK appearance and automatic sizing   |
| Checkbox                                            | Source normal appearance selects the on state     | Export value, default, bounds, style and flags        | `/V`, `/AS` and `/AP /N` checked after save          |
| Radio group                                         | A single selection across page widgets            | Add and remove options, set export values and bounds  | Native groups and appearances verified on reparse    |
| Combo box                                           | Fixed and editable values within supported limits | Export and display values, custom input and flags     | Export value and display appearance preserved        |
| List box                                            | One or multiple selections                        | Reorder and edit options, set defaults                | Native value, index and top index handling           |
| Signature                                           | Preserved by the signature policy                 | Protected                                             | Signature policy blocks mutation                     |
| Push button, rich text, password and file selection | Source rendering where possible                   | Preserved without interactive editor controls         | Unsupported fields remain during safe edits          |
| XFA and hybrid forms                                | Renderer-dependent viewing                        | Editing unavailable                                   | XFA is kept intact                                   |

Field editing uses in-place serialization when the page graph is
unchanged. Rotation updates the owning page. Terminal fields can change
parent while preserving inherited attributes and existing Widget references.
Value or style edits can regenerate the appearance with a bundled font. A
metadata-only edit retains the existing appearances. Saved CJK
appearances embed used glyphs. Font substitution for additional glyphs
depends on the external reader.

| Page operation                          | Ordinary AcroForm support and verification                                                                                                                                                                                                     |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reorder, delete, extract, split         | Shared fields retain their surviving widgets. Fields with no surviving widgets are removed from the output tree.                                                                                                                               |
| Duplicate                               | Each duplication command creates immediately editable independent fields with a `PDFNekoCopy` prefix. A shared field still shares its value across widgets copied by that command.                                                             |
| Merge                                   | Independent sources with colliding names keep distinct fields. Later conflicting names receive a `PDFNekoSource` prefix. The save warning and reopened field list expose the change.                                                           |
| Rotate, crop, fit resize, canvas resize | Widget rectangles follow the page coordinates. Crop preserves the original widget and clips its display. Resize wraps each normal, rollover and down appearance in the page transform. A resize that would clip an existing widget is refused. |
| Blank insertion                         | A newly inserted blank page can receive fields and widgets immediately. Existing fields stay attached to their own logical pages.                                                                                                              |

If a projected radio group loses the current or default option, the
specific selection becomes off and the save result reports it. A related
field on another surviving page stays connected. Independent copies and
original widgets can be filled separately in the current session.

Structure rewriting is limited to validated widget ownership, bounded
field trees, and transferable appearance resources. Locked or signed
documents, XFA and ambiguous relationship graphs keep their existing
protections. Passive calculation order is remapped with terminal fields.
A validated single-source optional-content configuration remains attached
to its widgets and page resources after composition. Layer visibility
validation covers the stored configuration and independent output rendering.
The Forms overlay is an editing surface and may reveal an editable field
from a hidden layer. Tagged value edits can
preserve the original tree, while page restructuring of tagged documents
remains restricted. Executable actions are blocked. See the
[DEV-14 validation record](DEV_14_VALIDATION.md) for evidence by viewer.

See the [ISO 32000-2 interactive-features errata](https://pdf-issues.pdfa.org/32000-2-2020/clause12.html)
for the radio group's field and appearance state relationship.
