# Page management — DEV-02

- Click selects one page. Ctrl/Cmd toggles; Shift extends from the selection anchor.
- Select All / Clear Selection are explicit controls. Selected IDs survive reordering.
- Reorder moves the selected group in current document order, before an insertion position.
  Thumbnail drag has an insertion line and edge autoscroll; a labeled numeric move control and
  Move to End provide a keyboard alternative. Virtualized surfaces remain bounded.
- Delete requires confirmation; deleting all/final pages is refused with a localized reason.
- Rotate adds ±90° normalized to 0/90/180/270. Source rotation is composed in viewer and export.
- Duplicate inserts each copy immediately after its original and selects the copies.
- Extract exports selected pages in current logical order without changing the source or dirty flag.
- Undo/Redo is bounded and belongs to the domain controller. Ctrl/Cmd+Z, Shift+Z and Ctrl/Cmd+Y
  supplement labeled toolbar controls.
- Full Save a Copy uses local browser download or native Save As. Browser completion means download
  initiation; browsers do not expose proof of the final disk write. Native existing files are never overwritten.
- Close/replacement/drop/native close request uses Cancel / Discard / Save when dirty.
  Browser unload uses a native warning only; no asynchronous unload save is attempted.

Browser integration and actual Linux offline Save As/reopen are tested. See DEV_02_VALIDATION.md for exact gates, limitations and current completion state.

## UX, accessibility and limitations

All controls/errors/progress/selection copy is in JA/EN/KO resources. Tools carry text labels,
thumbnail selection uses pressed state, dialogs trap focus and restore it, arrow/Shift-arrow keys
provide page selection/navigation, and high-contrast/reduced-motion rules preserve feedback.
A dragged source remains mounted while thumbnails scroll, within the existing 14-thumbnail cap.
No full Merge/Split, annotation/text editor, OCR, ads or updater execution is included.

The native target always requires a new destination; choose another name if a file exists.
During export close/open controls are disabled; cancel the export before replacing the document.
The OS Save As dialog must be dismissed by the user if cancellation arrives while it is open.
A hard crash can leave a private `.pdfneko-*.tmp` file in the chosen output folder; originals remain
untouched. Browser download handoff does not establish successful final disk persistence.

Editing annotations/links/forms/bookmarks/tagged/layered/encrypted documents is currently refused
after inspection, while viewing works. The user sees the reason before any mutation. Viewer cap
remains 512 MiB; the whole-buffer mutation adapter has a stricter 64 MiB input and 128 MiB output
safety limit. These are resource limits rather than account/use quotas.
