# PDF form compatibility

| Field                                               | Read and fill                                     | Create and configure                                 | Save and flatten                                     |
| --------------------------------------------------- | ------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------- |
| Text and multiline                                  | Supported with a valid tree and field value       | Name, label, maximum length, style, bounds and flags | Current and default values and local-font appearance |
| Checkbox                                            | Source normal appearance selects the on state     | Export value, default, bounds, style and flags       | `/V`, `/AS` and `/AP /N` checked after save          |
| Radio group                                         | A single selection across page widgets            | Add and remove options, set export values and bounds | Native groups and appearances verified on reparse    |
| Combo box                                           | Fixed and editable values within supported limits | Export and display values, custom input and flags    | Export value and display appearance preserved        |
| List box                                            | One or multiple selections                        | Reorder and edit options, set defaults               | Native value, index and top index handling           |
| Signature                                           | Preserved by the signature policy                 | Protected                                            | Signature policy blocks mutation                     |
| Push button, rich text, password and file selection | Source rendering where possible                   | Preserved without interactive editor controls        | Unsupported fields remain during safe edits          |
| XFA and hybrid forms                                | Renderer-dependent viewing                        | Editing unavailable                                  | XFA is kept intact                                   |

Field values and supported properties use in-place serialization of the
loaded object graph. Rotation updates the owning page and retains raw
widget coordinates. New names can be hierarchical. Rename preserves an
existing terminal's parent. Reparenting existing fields and remapping
forms across reorder, duplication, extraction, merge, split, crop or
resize remain restricted. Other structure and
signature gates continue to apply. Editing a field can regenerate its
appearance with a bundled font. Saved CJK appearances embed the used
glyphs. Reauthoring and font substitution for additional glyphs depend
on the external reader. The [validation record](DEV_13_VALIDATION.md)
distinguishes dependent and independent renderer and editor results.
