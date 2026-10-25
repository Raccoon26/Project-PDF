# DEV-08 architecture (design in progress)

Extend stable logical pages with immutable graphic objects and a mixed-object order. Existing text
contracts remain compatible; both domains use source-space affine placement/clip semantics. All
object edits commit through PageEditor history; no separate undo stack. Image assets are immutable
Blob references shared across object/history/page copies, with aggregate unique-asset byte budgets.
Export validates at the Worker boundary and uses existing composition/compatibility/output adapters.
Local graphic paths provide common SVG/Canvas/PDF geometry; text remains embedded vector content.
No new dependency, permission, external asset URL or PDF rasterization is authorized by this design.
