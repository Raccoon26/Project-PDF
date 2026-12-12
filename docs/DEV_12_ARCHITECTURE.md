# DEV-12 architecture

Visual signatures use the existing managed page decorations, stable physical
page IDs and common editor history. Typed marks reuse the local glyph engine.
The signing pad and document annotations share the existing curve construction
and pressure-aware rendering. Handwriting is preserved as vector Form XObjects,
with bounded stroke coordinates and source bounds in the same managed record.
Image signatures reuse the original image intake, orientation, alpha and
resource reuse. Crop retains the sanitized original for editing. Each distinct
sanitized image has a single authored asset reference and shared paint resources.

The optional library is an injected local platform adapter. The browser and
WebView implementations both use IndexedDB under their current profile and
origin. Persistence requires an explicit action. File paths, device data,
library labels and library IDs never enter PDF decoration records. Individual
and bulk deletion only affect the local library. No new Tauri permission or
content-security allowance is needed.

The existing mutation inspection Worker projects a digital signature report
without exposing CMS blobs, document bytes or private keys to the UI. Detached
verification loads PKIjs only for supported signed inputs. The mutation
gates continue to reject signed objects and also reject historical signature
markers during independent export admission. A protected source's fingerprint
does not enable export. PDF.js still owns rendering and password handling.
