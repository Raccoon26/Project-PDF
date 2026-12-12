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

Desktop form data export reuses user-mediated Save As, with a bounded file
size and a format-specific JSON prefix. Native batches continue to use
their existing format restrictions. Import reads a user-selected file,
rejects duplicate field names, presents matches and applies confirmed
changes as one transaction. Existing signature and dangerous-action
checks continue to govern the save path.
