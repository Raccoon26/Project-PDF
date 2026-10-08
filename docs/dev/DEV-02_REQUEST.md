# DEV-02 accepted scope

Source: user's DEV-02 instruction (sections 0–40) and resume instruction, 2026-10-08 JST.
This is a faithful requirements index, not a claim that each requirement is finished.
The master inventory remains authoritative for subsequent DEVs; validation/status record actual evidence.

| Original section | Required scope                                                                                                                                                                                                 |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0                | Local-only, free, no account/usage limits; offline core; isolated network/ads/updater; backend-independent UI; zero-learning UX                                                                                |
| 1                | Audit Git/remote/docs, verify 2d2b65c + 5e59bcd, start DEV-02 from DEV-01 HEAD, never old main or forced history rewrite                                                                                       |
| 2                | Re-run check:all, TS/Rust/browser/build/native and full viewer open/password/zoom/navigation/close/replacement/cleanup before implementation                                                                   |
| 3–5              | Actual page operations; explicit mutation/render/state/history/export/filesystem/cancel/error boundaries; read-only original + logical sequence; real local export                                             |
| 6                | Single/multi/range, Ctrl/Cmd/Shift conventions, Select All/Clear, visible selection/count, reusable selection core                                                                                             |
| 7                | Single/multi drag reorder, insertion marker, edge autoscroll, invalid drop protection, keyboard alternative, consistent current page/navigation/selection and virtualization                                   |
| 8                | Single/multi delete, confirmation, undo, forbid all/final page deletion with explicit feedback                                                                                                                 |
| 9                | Left/right 90° multi-rotation, normalized composition with original metadata across thumbnail/viewer/export                                                                                                    |
| 10               | Single/multi duplicate, predictable insertion and copy selection, undo                                                                                                                                         |
| 11               | Selected pages to separate local PDF, bounded original-derived filename, original unchanged; no full Split workflow                                                                                            |
| 12               | Generic renderer/UI-independent undo/redo, keyboard and toolbar, disabled states, bounded history                                                                                                              |
| 13               | Dirty state; Cancel/Discard/Save guard for open/drop/close/app exit; native browser unload warning without async save                                                                                          |
| 14               | Real Web download and Desktop native Save As/write; progress, cancellation, completion/error; no upload or default overwrite                                                                                   |
| 15               | Preserve page content/vector/text/fonts/size/rotation/metadata where supported; inspect annotations/links/forms/outlines; fail safely and explain unsupported structures                                       |
| 16               | Preserve password viewer; detect/disable unsupported encrypted editing; no password logs/network/persistent storage                                                                                            |
| 17               | Distinct invalid/unsupported/encrypted/memory/export/write/cancel/permission/storage/output-validation errors; safe user copy separate from diagnostics                                                        |
| 18               | Task-first empty/open UI, primary open action/privacy, labeled tools, selected count/context, progressive disclosure, immediate feedback; professional tool with subtle cat identity                           |
| 19               | Responsive desktop Web, keyboard/focus/ARIA/logical tabs/high contrast/reduced motion, accessible reorder alternative                                                                                          |
| 20–21            | Preserve lazy rendering/thumbnail bounds/concurrency/cancel/resource release; avoid source copies on UI; retain 512 MiB viewer cap; measure 100/500/1000 pages, interaction/export/memory; no fake Desktop URL |
| 22–23            | Shared Web/Desktop operations and platform filesystem boundary; actual Desktop offline open/edit/extract/export verification                                                                                   |
| 24               | Untrusted PDF, malformed/resource checks, sanitized names, safe paths/temp/original protection, no shell/file uploads/password logs/link execution, least privilege                                            |
| 25               | Generated legal fixtures: 1/multi/100/1000, mixed sizes/rotations, annotations/links/forms/metadata/encryption/malformed, Unicode/long filenames/duplicate content                                             |
| 26–29            | Meaningful unit/integration/browser/native tests, edit→export→reopen order/count/rotation, dirty A→B, actual Save As/read/write/offline, cleanup; disclose OS GUI limits                                       |
| 30               | Audit all DEV-00/01/master historical requirements; fix in-scope regressions and explicitly record out-of-scope gaps                                                                                           |
| 31–33            | JA/EN/KO all new UI strings; retain env-driven localized SEO/noindex; pdfneko.com is future deployment setting, no hardcoded origin; mobile logic portability only                                             |
| 34               | No full Merge/Split, compression/OCR/Office conversion/text/image/signature/annotation editing/watermark/page numbering, ad/updater execution, mobile/distribution/signing                                     |
| 35–36            | Update required docs, add four page-management/architecture/validation/benchmark docs; precise interruption/resume state and next actions                                                                      |
| 37–40            | Tested logical commits, clean tree, normal DEV push and remote SHA; every DONE criterion satisfied before marking DONE; final 20-field report and honest limitations                                           |

Resume order: audit status/diff/log/HEAD/remote/required docs -> classify A verified, B implemented
but unverified, C partial, D absent, E failure/blocker -> proceed E → C → D → B (latest resume instruction). Preserve existing code and
uncommitted intent, restore broken tests first, never trade quality for usage/time or mark partial work DONE.
