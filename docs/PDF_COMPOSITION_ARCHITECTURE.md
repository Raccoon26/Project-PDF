# Composition design — DEV-03 (IN PROGRESS)

This is the implementation plan, not a claim of shipped functionality. The complete request is
`dev/DEV-03_REQUEST.md`. Preserve the verified DEV-02 editor/viewer and add shared composition
contracts rather than replacing the single-document model.

- A source registry owns local read capabilities and stable source identities. Intake order is the
  order reported by the platform; the visible order can always be changed. Duplicate inputs are
  explicit independent instances, not silently deduplicated. Source IDs are never filenames/URLs.
- Each composition page records instance ID, source ID, original page index and added rotation.
  Serializable plans contain no bytes/passwords/OS paths. Later local recovery must obtain renewed
  user access to originals; no automatic persistent document storage is added now.
- Inspection is sequential with one short-lived Worker. Aggregate compressed input is bounded at
  64 MiB (not 64 MiB times source count), 100 sources, 20,000 logical pages. Viewer remains 512 MiB.
  Composition parsing lives only in a cancellable Worker; no library or binary manipulation in UI.
- Merge renders only a bounded preview; source ordering is the default, page-level changes are
  disclosed on demand. Split parses strict ranges, allows intentional overlap between outputs,
  rejects duplicates inside one range group and previews names/counts before export.
- Export is validated before a platform target receives it. Multiple outputs are produced serially
  with backpressure, aggregate 128 MiB output bound and 2,000-output bound. Web uses one local ZIP
  for multi-output work, avoiding hundreds of download prompts; native uses one folder grant and
  no-clobber transactions. Cancellation must close workers and abort owned output resources.
- Compatibility Phase 1 targets ordinary URI/internal links, page-local markup, safe common catalog
  keys, basic outlines and page labels. Destinations map by source and original page identity;
  duplicate targets choose the first surviving instance. Removed targets cannot point elsewhere.
  Exact capability codes must explain forms/signatures/actions/attachments/complex structures.
- Merge metadata uses output filename as title and never synthesizes authors; split preserves source
  metadata where valid. Document-wide conflicting structures require explicit policy or safe failure.

The concrete tested support matrix and limits will be maintained in PDF_COMPATIBILITY.md.
