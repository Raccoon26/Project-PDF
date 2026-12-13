# DEV-14 AcroForm architecture

The editing session addresses widgets by logical page ID when the page can
change ownership or has no source reference. Existing widgets still resolve
by their original page identity. Duplication adds independent fields to the
same history transaction as the cloned pages. Widgets from one shared field
remain shared within that duplication command. Removing a page removes its
pending widget placements and clears any button selection that disappeared.

The composition worker builds the page tree first and binds edited widgets
to output page references. A copied widget can use its original dictionary
and appearance resources to initialize the output. The field tree, widget
dictionary and selected state belong to the copy. Appearance streams and
fonts are shared until a change needs a new appearance. Shared dictionary
updates use copy-on-write to keep edits to one widget from changing another.
Normal, rollover and down appearances are retained for a label change or
translation. Changes to visible text or geometry redraw only the affected
widgets. When a regenerated stream replaces a custom alternate interaction
appearance, the alternate uses the regenerated normal appearance.

Field hierarchy changes keep the terminal reference and Widget ownership.
The writer retains inherited values before reparenting and refuses a target
whose inherited defaults would change a missing source attribute. Passive
calculation order uses surviving terminal references. In an ordinary form
with an explicit copied widget, the copied calculation reference points to
the new terminal. Existing executable action guards remain active.

The layered composition path accepts one source with a validated standard
default optional-content configuration. The same object copier carries the
configuration, page resources and widget membership into the output. A form
can be filled on a layer without changing the default visibility. A
flattened widget with direct membership retains that membership through a
marked-content wrapper. Editing that would redraw a nested layered
appearance is restricted. Tagged value edits preserve existing page, widget
and structure references. Structural rewriting of a tagged document still
requires a verified `ParentTree` and `OBJR` remapping strategy.
