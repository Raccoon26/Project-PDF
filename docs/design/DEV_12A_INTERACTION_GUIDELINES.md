# PDFNeko interaction guidelines

- Keep native button events, keyboard focus and dialog behavior. Represent
  input feedback, processing and completion separately. Existing controllers
  own job admission and cancellation.
- Scope application shortcuts to the focused viewer. Respect modifiers, native
  text editing, dialogs, IME and already-handled keys. Search waits for
  composition to end. Escape restores focus to the disclosure summary.
- Keep Open and Save discoverable. Preserve the discard guard and shared
  history. Confirm destructive page actions. Canceling a picker preserves
  the active document.
- Preserve the viewed PDF point on zoom and dock changes. Honor explicit
  page navigation destinations. Ordinary wheel scrolling and zoom outside
  the PDF retain their platform behavior.
- Keep the virtual window and overscan bounded. A completed raster for the
  current page can stay while that same page zooms. Clear it on a revision
  change, replacement or exit.
- Promote an existing queued raster when it becomes visible. Layout
  measurements run below direct control feedback in React's update priority.
  Height changes only recompute page geometry in Fit Page mode.
- Coalesce rapid thumbnail-rail changes over 40 ms. Publish new layout
  promptly when an inspector changes the viewport width. Preserve the last
  page when the user scrolls to the end during a pending resize.
- Coalesce drag previews by animation frame. Commit final coordinates once
  per gesture. Pointer cancellation and lost capture clear preview visuals.
- A dock divider commits the viewport width on release. Narrow inspectors
  stack below the document. Use disclosures for less frequent work.
- Test mouse and keyboard, JA and KO input, compact viewports, Forced Colors
  and Reduced Motion. Keep test evidence synthetic or redistributable.
- DEV-12B isolates the rail command's selected state from layout scheduling.
  Measure its first selected frame and completed fit separately. Wait for
  measured initial geometry before creating render tickets.
- Reuse bounded thumbnail previews during a short manual rail toggle burst.
  Retire them after sustained collapse and when the document is disposed.
