# DEV-13 architecture

The mutation worker builds a bounded field-and-widget index from the
AcroForm catalog, inherited attributes, parent-child references and page
annotations. The main thread combines this index with the immutable form
plan in shared history. Widget previews are indexed per virtual page.
React-local input buffers and pointer previews commit when an edit ends.

The writer verifies the incoming plan, updates owned field and widget
dictionaries, adds normal appearance streams with local fonts and
serializes the existing object graph. The reparsed result verifies field
values, flags, widgets, bounds and appearance states. Explicit flattening
appends the appearance as a Form XObject and detaches its active widget
and field relationships. Potentially shared objects are kept.

For structural export the shared composer first records the output page
references for the logical page plan. A validated source field keeps its
surviving widgets. Duplicate commands carry a stable replica ID that
preserves both page identities when a clone moves ahead of its original. Merge
sources have separate maps. The remapper builds the field hierarchy and
uses the new terminal and page references for every widget. Page
`Annots` retain their original relative order with links and passive
annotations. The source default appearance and inherited attributes are
resolved per field. Appearance and font resources share the existing
object copier, and conflicting form font names are rewritten in local
default appearances. An omitted radio option loses only its selection
and corresponding export entry.

If there are pending edits, the preserving writer applies them to the
freshly parsed source before projection. It flushes font references and
retains the original annotation slot lookup used by navigation and
annotation plans. Saving reparses the output and checks fields, widget
owners, destinations, page geometry and original content streams. The
form viewport projects fields by their original page identities while
history retains the original coordinate space.

Desktop form data export reuses user-mediated Save As, with a bounded file
size and a format-specific JSON prefix. Native batches continue to use
their existing format restrictions. Import reads a user-selected file,
rejects duplicate field names, presents matches and applies confirmed
changes as one transaction. Existing signature and dangerous-action
checks continue to govern the save path.
