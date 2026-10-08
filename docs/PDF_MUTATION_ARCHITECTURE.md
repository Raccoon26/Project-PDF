# PDF mutation architecture — DEV-02

The original source remains read-only. `PageEditor` stores stable logical page instances
(`id`, `sourceIndex`, additional clockwise rotation). Selection has its own anchor and stable IDs.
Commands change this sequence, never the source bytes. `ViewerController` maps logical indices
back to original pages and composes rotations for PDF.js rendering. UI imports only contracts.

`PageManagementController` orchestrates inspection, commands, progress/cancellation and export.
`PdfMutationEngine` and `PdfSaveTarget` isolate backend and platform choices. The initial adapter
is pdf-lib 1.17.1 (MIT), executed only inside an owned short-lived module Worker. A future Rust
adapter can implement the same logical sequence without changing selection/history/UI.

The Worker requests one 256 KiB source range at a time. Range buffers transfer ownership;
there is no entire-source copy in UI memory. pdf-lib itself requires a full source buffer and
parsed graph in the Worker: this is **not streaming PDF serialization**. Current safety bounds
are 64 MiB editing input, 128 MiB output, 20,000 pages and 120s Worker deadline. The existing
512 MiB viewer ceiling remains unchanged. Measured lightweight benchmarks are in PAGE_MANAGEMENT_BENCHMARK.md; these are conservative resource policies, not capacity guarantees. Cancellation
terminates the Worker and releases its parsed graph. Successful output transfers once to the
platform target; no output is persisted automatically or sent to any server.

## Preservation policy

Pages are copied as PDF content/resources, never rasterized. Page dictionaries are cloned per
logical instance while fonts/content resources are shared, so duplicated pages rotate independently.
Info metadata and catalog Metadata/Lang/Version are copied. Unsupported catalog entries and
nonempty annotations/links, forms, outlines, structure trees, optional content and actions are
rejected before editing. Empty annotation arrays are allowed. Encrypted/restricted files remain
viewable but cannot be mutated by this adapter. Explicit encryption references are scanned in
bounded windows because encrypted object streams can fail before pdf-lib's encryption check.
This conservative scan can also reject a literal encryption marker in unencrypted content.

Export validation reparses the output and checks page count, dimensions, rotations and presence
of page content before passing any output to a save target. Independent PDF.js reopen validates embedded JA/KO text/fonts; browser E2E validates order/count/rotation and real rendering. Synthetic fixtures cover annotations/links/forms/outlines and safe rejection.

## Undo and safety

History stores immutable page references and selected IDs, not PDF buffers/canvases. Maximum
50 undo states and 200,000 page references across the combined undo/redo history.
Undoing a growth operation also trims history to keep the combined bound. Redo is cleared by a new command.
Dirty state compares source index/rotation sequence to the last successfully exported full
snapshot; extracting selected pages never clears dirty state. Original file bytes remain intact.

Native output uses an OS Save As dialog to create an opaque grant, private `create_new` temporary
file in the chosen directory, bounded sequential writes, sync, and no-clobber hard-link publication.
Existing destinations (including originals and racing paths) are refused. No arbitrary JS path
write command exists. Filesystems without hard-link support fail safely; overwrite is not provided.
Actual Linux offline Save As/reopen passes. Windows/macOS and unsupported-filesystem behavior remain release matrix checks. A hard crash may leave a private temporary file in the selected folder; automatic recovery/removal is not implemented.

Network/ads/updater receive no document handles, paths, names, bytes, metadata or thumbnails.
No new network SDK, server processing, cloud fallback or mobile target is introduced.

## Dependency review

pdf-lib is already used for synthetic fixtures in DEV-01; DEV-02 adds a runtime adapter dependency
pinned to 1.17.1. npm registry review confirms MIT and the Hopding/pdf-lib repository; 1.17.1 was
published 2021-11-06 and is still the registry latest as reviewed on 2026-10-08 JST. Release cadence
is slow: do not represent it as actively releasing. The package works in browser module Workers
and native WebKit's bundled frontend, has no cloud/encryption API in this integration, and keeps
vector/text/font content. It uses whole-buffer parsing and cannot safely remap every document-level
structure; the conservative capability gate is intentional. A native engine remains the long-term
path for heavier/unsupported cases. JavaScript advisory audit currently reports no known vulnerabilities;
this is not proof of parser security. No other new third-party runtime dependency was introduced.

Inspection stores only a source-keyed SHA-256 fingerprint in adapter memory. Export checks it before
parsing, protecting against local files modified externally after viewing. No fingerprint is logged
or sent to optional network services. Passwords are never passed to the mutation adapter.
