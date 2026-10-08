# PDFNeko UI/UX follow-up

The user confirmed on 2026-10-07 that the recently discussed PDFNeko UI/UX principles guide future
work, but DEV-01 must not be rebuilt or rolled back to apply a broad redesign.

DEV-01 keeps its existing read-only viewer architecture and task-first toolbar, bounded thumbnail
sidebar, document workspace, modest privacy message, localized errors, focus treatment and responsive
controls. No decorative dashboard, marketing hero, real ad or fabricated download route was added.

The detailed PDFNeko agreement is not present in the current repository/conversation context.
Do not invent a palette, mascot, layout specification, brand assets or application identity decision.
At the next UI DEV, import/reference the agreed source, map it to these components and propose the
smallest migration consistent with that agreement. Keep PdfViewerEngine, controller, local sources,
security boundaries, offline behavior and regression coverage intact.

Potential follow-up areas to assess against that agreement: toolbar density/grouping, accessible
navigation on narrow screens, final brand assets, empty states and translation wording. These are
review topics, not newly invented mandatory PDFNeko requirements. Production domain, bundle identity
and signing changes belong to release planning and must not be inferred from the brand name alone.

## DEV-02 accepted direction and incremental application — 2026-10-08 JST

The user's DEV-02 request now supplies the design principles: zero-learning task flow; roughly
90% professional productivity tool and 10% subtle cat identity. DEV-02 keeps the existing viewer,
adds labeled contextual page actions, selected count, Undo/Redo, Save a Copy, explicit progress/
cancel/errors and dirty dialogs. Secondary move controls live under More Page Actions. PDFNeko
wordmark has one small outline cat; no repeated mascot, animation, gradients, floating cards or
ad SDK. Open is the dominant empty-state button; local privacy remains visible.

The earlier note about the missing detailed agreement was accurate for DEV-01 and is superseded
for these supplied principles. Final production identity/signing/marketing artwork and a broader
responsive layout redesign remain separate work. Do not rebuild completed core logic for design changes.
