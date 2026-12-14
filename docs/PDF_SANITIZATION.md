# PDF sanitization

The Redact PDF workspace reports hidden information found by the
bounded PDF graph scan. Select which types to clear, review the operation
and save a separate PDF after the verification step. Area marks are optional
when performing cleanup alone.

| Option                            | Effect                                                                                                                                                                            |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Document metadata                 | Remove the Info dictionary, reachable Metadata streams and catalog language.                                                                                                      |
| Annotations and notes             | Remove supported note, markup, ink, shape and popup annotations.                                                                                                                  |
| Form values and saved appearances | Remove current, default and rich values, selection state and stored appearances. Field definitions survive.                                                                       |
| Attachments and embedded files    | Remove recognized embedded-file trees, associated files and file-attachment annotations. The verification rejects a copy with recognized entries remaining.                       |
| Embedded page thumbnails          | Remove reachable thumbnail entries.                                                                                                                                               |
| JavaScript and external actions   | Remove recognized external or executable actions, additional actions and the JavaScript name tree. Other passive PDF structures remain subject to the existing protection checks. |

The worker rebuilds the reachable PDF graph and verifies that the new file has
one revision. Media previews attached to a marked page may be removed by
the redaction engine as part of its edit. The inspector identifies optional
layers and a structure tree. Such structures are protected during area
redaction. Generalized layer and structure-tree cleanup remain outside the
verified scope. Original byte sequences and draft marks stay in local
session memory until their owners release them.

Review remaining content and other copies before sharing a PDF. The
recognized entries and configured terms are the scope of the cleanup
report. See the [engine and security record](DEV_17_SECURITY.md).
