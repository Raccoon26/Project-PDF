# Merge and Split — DEV-03

DEV-03 is complete on its development branch. Consult DEV_03_VALIDATION.md for executed checks and
release limitations. Existing View / Edit remains available; this is not a production release announcement.

## Workflows

Merge: open/drop multiple PDFs → review file order → merge and save. Add/remove sources and move
files with labeled up/down buttons or drag/drop. Moving a file groups its remaining pages together
in that order. Duplicate filenames represent independent sources; neither filenames nor paths are IDs.
Under **Arrange individual pages**, select pages (including Shift ranges), move them across source
boundaries, or remove them from the output plan. Drag/drop has a keyboard-accessible position form.
Removing pages never changes source files. One page must remain; removing a whole source may empty
the workspace. The preview shows one original page canvas, and the page list mounts at most 12 rows, plus one pinned drag source during a long drag.

Split: open one PDF → choose method → review output names/counts → save. Methods are custom ranges,
one file per page, every N pages, and selected pages. Ranges use current plan order, not original page
labels. `1-3, 4-6` makes two files; `1+3-5` combines disjoint spans into one file. Commas/newlines/semicolons
separate outputs. Overlap between outputs is intentional and allowed; duplicates inside one output,
zero/out-of-range/decreasing/invalid ranges are rejected. Preview lists are paginated in groups of 20;
100 or more outputs show a warning. Filenames are sanitized, normalized and checked again at save boundaries.

Changes to sources, page order or output settings make the workspace dirty. Tool switches, replacing a
Split input, clearing and native close use Cancel/Discard/Save. Web unload uses the browser's own warning;
it does not attempt asynchronous saving. Existing Viewer undo/redo is unchanged; composition source/page
arrangement does not introduce a second command-history UI in DEV-03.

## Local output and failure policy

Each PDF is parsed again and validated before the platform receives it. One output uses browser download
or native Save As. Multiple browser outputs are packaged in one local ZIP (store method, UTF-8 names,
CRC32); ZIP construction runs in a separate Worker with backpressure. Blob URLs are revoked after
handoff. Browser success means download handoff, not proof of disk persistence.

Native multiple outputs use a user-selected folder grant; paths never enter JavaScript. All files are
first written in bounded chunks into an owned private staging directory, synced and closed. Publication
uses hard links and never replaces an existing entry. Collision at preflight fails before processing;
a race detected during publication may leave already published **validated** files. `partial-output`
explicitly reports that case. Published files are retained rather than deleted through a racy path rollback.
Temporary files are cleaned on abort/error/grant drop. Publication is atomic per file, not per batch.
A filesystem without hard-link support fails safely. Hard-crash recovery remains future work.

Cancel terminates PDF/ZIP Workers and aborts staging. An open OS dialog must first be dismissed by the
user. Once the native commit or browser download handoff starts, that short publication step cannot be
reliably undone; success reflects the actual committed outcome. No save overwrites source documents.

## Compatibility and limits

See PDF_COMPATIBILITY.md for the exact supported structures/refusals, link-target and outline policies.
Encrypted PDFs can still be opened in View / Edit; editing/composition does not take passwords. Unsupported
sources are rejected with localized reasons; supported files in the same intake remain usable.

Viewer cap remains 512 MiB. Composition cap is 64 MiB aggregate compressed input, 100 sources,
20,000 logical output page references, 2,000 outputs and 128 MiB aggregate PDF output, with a 120-second
Worker deadline. These limits bound scheduled work, not pdf-lib's full decompressed parser heap.
The main preview has one load/canvas; export is sequential. ZIP Blob storage may coexist with parser
memory; no GB or scan-heavy capacity claim follows from lightweight benchmark results.

No server upload, ad/updater dependency, login, usage charge, promotional modal or automatic watermark
is added. Future mobile can reuse source/page plans and controllers with a new platform save adapter.

## Local-only invariant

**LOCAL-ONLY PDF PROCESSING**: user file → user's device → user result file. This workflow has no
PDF backend, document upload/storage server or PDF-job database. OCR/Office conversion/signatures
must follow the same local boundary in future DEVs. Ads/updater/analytics cannot receive bytes,
document objects, names, metadata, contents or thumbnails; their failure cannot gate core functions.
No ad viewing or automatic watermark is required. Network-only static resources and GitHub Releases
remain separate from document processing. Own PDF-processing-server cost target is zero.
