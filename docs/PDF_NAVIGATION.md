# PDF navigation

Open a local PDF. Use **Document navigation** to switch between Links, Bookmarks,
Named destinations and Page labels. The page field always uses the physical
position. Where a PDF has a label, the viewer shows it next to the physical number.

- **Links**. Select text on a page and choose **Link selected text**, or choose
  **Draw link area** and drag across the page. Set the address or choose a
  page or named destination. A border width of zero makes the border invisible.
  After applying the change, close the navigation panel to follow links in reading
  mode. Editing a link does not open its destination.
- **Bookmarks**. Add a bookmark for the current page, or choose a page or named
  destination in the form. Select an item to add a child or change its position
  with the move and indentation controls. Deleting a parent keeps its children.
- **Named destinations**. Give a page location a Unicode name. Rename it here
  to update supported references. Before deleting a used name, retarget or
  remove the references that use it.
- **Page labels**. Set the page where a numbering rule starts, the prefix,
  numbering style and first number. A prefix-only rule can name a cover.
  Use **Restore default numbering** to remove the custom rules. The labels
  are document metadata and do not change the page content.

Use the shared **Undo** and **Redo** controls and **Save a copy** to write the
edited PDF locally. A lost internal target produces a save warning. The
editor never opens an external address during document loading, rendering,
inspection or save.

## PDF objects and limits

| PDF structure     | Read and display                                                                         | Create and modify                                       | Delete, preserve and remap                                                                                                  |
| ----------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Link annotation   | PDF rectangle, text quads, supported GoTo and URI targets, border and highlight settings | HTTP(S) or internal links, region and style             | Untouched links keep their appearance, explicit destinations are mapped through the page plan, missing targets are reported |
| Outline           | Unicode title, hierarchy, color, flags, expansion and supported internal target          | Titles, internal/named targets, hierarchy and style     | Deleting a parent promotes children, missing internal destinations are omitted from saved leaf items                        |
| Named destination | Legacy dictionary and recursive name tree                                                | Unicode name and explicit page location                 | Used names are protected from deletion, supported references follow renames, merged names are namespaced                    |
| Page label        | Recursive number tree and PDF numbering styles                                           | Decimal, Roman, repeated letters and prefix-only ranges | Rule anchors use logical page IDs during editing, resetting removes the catalog entry                                       |

The editor supports page fit, width fit, and XYZ positions and zoom for
interactive jumps. Additional valid PDF fit variants survive serialization.
The navigation panel reports a limitation when it cannot reproduce the view.
Existing non-HTTP(S) addresses covered by the preservation policy remain in the
PDF. PDFNeko launches credential-free HTTP(S) explicitly in the default system
browser or a separate web tab. Unsafe actions and unsupported structures remain
subject to the compatibility gate. Signed and encrypted edits remain restricted.

See [PDF compatibility](PDF_COMPATIBILITY.md) and
[DEV-10 validation](DEV_10_VALIDATION.md).
