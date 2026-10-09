# Composition architecture — DEV-03

Acceptance evidence is in DEV_03_VALIDATION.md; the original request is dev/DEV-03_REQUEST.md.
The existing single-document editor/history/viewer remain intact.

## Boundaries and ownership

| Layer                                          | Responsibility                                                                       |
| ---------------------------------------------- | ------------------------------------------------------------------------------------ |
| pdf-core/composition.ts                        | Library-neutral source/page/output/engine/batch contracts and limits                 |
| viewer/composition-plan.ts                     | Stable instances, source/page order, strict ranges, output filenames                 |
| viewer/composition-controller.ts               | Own input handles; inspect, plan, dirty state, cancel, save transaction              |
| mutation/composition-engine.ts                 | Transfer transport, bounded source reads, deadlines, Worker lifecycle                |
| mutation/composition-session.ts                | Worker-owned source graphs, fingerprints, sequential output/backpressure             |
| mutation/composition-backend.ts                | Real object composition, preservation/remapping, output reparse/hash validation      |
| ui/composition                                 | Labeled shared flows, virtual page list, bounded single-page preview; no PDF library |
| platform-browser/batch-save.ts + zip-worker.ts | One download or local ZIP; cancellation/Blob release                                 |
| desktop/native-batch.ts + Rust batch.rs        | Native folder capability, bounded writes, safe no-clobber publication                |

Source identity is never a path or filename. Repeated inputs are independent source instances. Platform
picker order is displayed as returned; users can reorder it. Each logical page has stable instance ID,
source ID, original index and additional rotation. Plans carry no bytes/passwords/filesystem paths.
The controller alone closes sources; preview borrows a non-owning read handle and closes its own
PDF.js renderer/Worker when switching. Dropped/rejected/removed inputs are released even on failure.

## Export protocol

1. Validate output names/plans against current page identities; freeze editing while exporting.
2. Begin a platform batch (native multi-output asks for one folder; browser starts local ZIP Worker).
3. Read sources sequentially in 256 KiB chunks; verify SHA-256 fingerprints from inspection.
4. In one composition Worker, parse original graphs and produce each output serially.
5. Reparse output and verify count, geometry, normalized rotation, content-stream SHA-256 and
   supported reference integrity. PDF.js and qpdf independently validate fixtures in tests.
6. Transfer one output to the target; await its acknowledgment before serializing the next.
7. Commit only after all expected outputs are validated and staged; then report success/clean state.
8. On error/cancel, terminate workers, release pending buffers and abort owned staging. Keep input plan
   available to retry. OS dialogs must be dismissed; a publication already started cannot be undone.

A native batch is not globally atomic: hard-link publication is atomic/no-clobber per file. A collision
at preflight leaves nothing, a late publication race retains previously published valid files and reports
partial-output. Deleting those through path rollback could delete someone else's replaced file, so it is
intentionally avoided. Private staging uses 0700 directories/0600 files on Unix, create-new semantics,
file sync, and nonrecursive cleanup. Hard-crash recovery and directory-fsync durability remain future.

## Resource model

Viewer keeps its 512 MiB file cap. Composition enforces 100 sources / aggregate 64 MiB compressed input,
20,000 logical page references / 2,000 outputs / aggregate 128 MiB PDF output, and a 120s Worker deadline.
One source inspection and one output are in flight; source graphs are reused across Split outputs.
Parsed graphs still scale with all sources; pdf-lib is not a streaming or memory-bounded native parser.
ZIP Blob storage may coexist with these graphs. Limits do not prove safety from every compressed bomb.

One preview canvas, 12 virtual page rows (plus at most one pinned drag source), and 20 output preview rows
keep UI work bounded. Source/page settings are logical edits, not full PDF copies. Cancellation terminates
PDF and ZIP workers; clear/unmount releases sources and renderer resources. Tests measure zero live
Workers after clear and no download after cancellation. Benchmark caveats are explicit in the report.

## Compatibility, metadata and future engines

See PDF_COMPATIBILITY.md. Supported annotations/destinations/outlines use source page identity; duplicate
targets choose the first surviving instance; removed targets are pruned with a warning. Single-source
Info/XMP is preserved; multi-source output title comes from the chosen filename without invented authors.
Forms/signatures/encryption and unsafe/unrecognized structures remain specifically explained refusals.
No image flattening, automatic watermark or silent structure removal is used.

Future Rust/mobile engines implement these same contracts; paths/IPC/browser download do not enter the
plan/controller. Future recovery requires renewed local source access; no persistent PDF/password store
is introduced. Ads/updater/network remain outside all document and output channels.

## Local-only invariant

**LOCAL-ONLY PDF PROCESSING**: user file → user's device → user result file. This workflow has no
PDF backend, document upload/storage server or PDF-job database. OCR/Office conversion/signatures
must follow the same local boundary in future DEVs. Ads/updater/analytics cannot receive bytes,
document objects, names, metadata, contents or thumbnails; their failure cannot gate core functions.
No ad viewing or automatic watermark is required. Network-only static resources and GitHub Releases
remain separate from document processing. Own PDF-processing-server cost target is zero.
