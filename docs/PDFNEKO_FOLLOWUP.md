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
