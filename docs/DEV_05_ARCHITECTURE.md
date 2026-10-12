# DEV-05 architecture and safety review

The existing controller/render/edit/save interfaces remain authoritative. This milestone adds
contracts and adapters, not a replacement PDF engine or separate Web/Windows implementation.

| Boundary                       | Implementation and ownership                                                                                                                                                                   |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pure image geometry/validation | `pdf-core/images.ts`, `image-color.ts`: bounded headers, color profiles, exact physical placement and output pixels                                                                            |
| Image → PDF worker             | `mutation/image-session.ts`, `image-worker.ts`, `image-pdf.ts`: immutable File/Blob messages, one disposable Worker, sequential embedding, EXIF matrices, PNG masks and unchanged JPEG streams |
| PDF → image renderer           | ViewerController.renderImage / existing PDF.js session: exact export canvas dimensions, logical geometry, transparent/opaque background; existing document never rewritten                     |
| UI jobs/cache                  | shared conversion components; AbortController/deadline, first preview, precise cache keys, byte LRU with URL disposal; busy guards and native close confirmation                               |
| Adaptive policy                | core performance policy, bounded Viewer scheduler and prefetch; device hints and workload are estimates, pressure wins; serial image jobs reserve decoder/PDF headroom                         |
| Browser output                 | existing download/CRC ZIP adapters extended to narrow image extensions and MIME; native browser download handoff semantics retained                                                            |
| Native output                  | existing scoped read/Save As/folder grants and no-clobber publication; only `choose_images` permission added, extension/signature validation before staging                                    |
| Shared presentation            | official blue/white tokens, task navigation, contextual panels, localized keyboard controls; no dummy tools or live ad SDK                                                                     |

Ownership: selecting a native image grants only its range-read handle; intake closes every grant
in `finally`, then immutable File data belongs to the active workspace. Inspection/PDF creation
Workers end on success/error/abort/deadline; decoded ImageBitmaps and temporary canvases are closed.
PDF output is reparsed before transferring bytes. Preview eviction revokes owned Blob URLs; closed
PDFs release existing renderer/mutation sessions. UI uses no engine internals or unrestricted paths.

Color guards cap ICC data/tags and reject unsupported encoding before costly decode. Exact-key image
preview cache includes document generation, logical page state, codec, DPI, quality and background.
Edit or option changes cannot reuse stale pixels. Output cache is independent of editable PDF state.

Memory hints are not a measurement of available RAM. WebKit may expose no memory hint and therefore
uses conservative defaults. Chromium heap-pressure sampling shrinks caches/prefetch/concurrency;
in-flight work completes within its bounded budget or is safely cancelled. Serial conversion avoids
multiplying large decoded buffers; Viewer scheduling uses 1–3 bounded concurrent tasks. It does not
create a Worker per page. Process RSS includes browser/renderer/codecs and exceeds JS policy counters.

Security review: no runtime network client or dependency added. Browser `img-src blob:` is needed for
owned local previews; scripts/workers/connect origins remain same-origin. Tauri CSP and filesystem
scope remain narrow; ads/updater receive no document bytes, names, thumbnails or grants. Synthetic
fixture generator uses Pillow only in development; checked-in small fixtures need no new CI package.
No lockfile/dependency changes, licensing expansion or external PDF service. Future adapters must
preserve the same local-only boundary and unsupported-structure refusals.
