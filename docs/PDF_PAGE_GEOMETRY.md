# Page geometry — DEV-04 IN PROGRESS

Original scope: dev/DEV-04_REQUEST.md. This document distinguishes implemented utilities from pending
end-user workflows. DEV-03 source is preserved; Crop/Resize/Blank UI/export integration is not complete.

## Canonical coordinates

UI/domain lengths use physical PDF points, 72 points = 1 inch = 25.4 mm. Values stay unrounded internally;
mm/in/pt labels are conversions only. ISO A3/A4/A5 use exact metric sizes; Letter/Legal use exact inches.
PDF dictionary boxes retain raw default-user-space coordinates and UserUnit. Visible dimensions are
physical points, computed from the intersection of MediaBox and CropBox, after rotation.

`pdf-core/geometry.ts` defines boxes, affine matrices, margins, geometry/edit records and limits.
`mutation/page-geometry.ts` resolves PDF dictionaries with a bounded, cycle-checked parent walk:
MediaBox/CropBox/Rotate inherit; BleedBox/TrimBox/ArtBox/UserUnit do not. Missing optional prepress boxes
follow CropBox; explicit boxes are tracked separately. Missing CropBox defaults to MediaBox and UserUnit
to 1. Invalid/inverted/nonfinite/disjoint/absurd boxes fail; they are not silently rearranged.

The reusable mapper converts raw PDF coordinates into top-left/downward displayed physical coordinates
for 0/90/180/270 degrees, including nonzero/negative origins and UserUnit. PDF.js independently checks
all four cases. Crop applies screen-side physical margins independently on each selected page, retaining
MediaBox/content/resources. No pixel-based or source-width-only approximation is used.

Resize uses uniform contain scaling and center alignment, or centered canvas-only with unchanged
physical scale. Result geometry normalizes UserUnit to 1 and rotation to 0; the affine content transform
incorporates original units, origin and rotation. Explicit prepress boxes are transformed/intersected
with the new MediaBox; empty invalid results fail. Missing optional boxes retain default semantics.
A retained original-coordinate clip prevents previously hidden cropped content from reappearing in
fit padding. Content is retained, not rasterized or redacted. This is a domain plan; serializer/rendering
integration and annotation/destination transforms must be verified before the feature is exposed.

Bounds currently match the Viewer physical dimension ceiling (14,400 points); raw coordinates are
limited to ±10,000,000, UserUnit to (0,75000], parent traversal to 64 levels. These are explicit local
safety policies, not claims of universal support for every legal PDF coordinate magnitude. Existing
file/page/output/history/Worker limits remain unchanged. Planned blank insertion limit is 100 per command.

## Pending integration

- Source versus generated-blank discriminated logical pages, bounded history and dirty equality.
- Worker geometry inspection and exact source fingerprint/geometry export validation.
- Vector-safe content transformation, annotation Rect/QuadPoints/etc and coordinate destinations.
- Viewer/thumbnail geometry preview, empty generated-page rendering and bounded cleanup.
- Crop handles/numeric margins, resize units/presets/orientation/modes, blank position/size UI; JA/EN/KO.
- Full mutation/reopen/qpdf/browser/native offline/benchmark and historical coverage acceptance.

LOCAL-ONLY PDF PROCESSING remains absolute. No PDF data crosses into network/ads/updater, and no
processing backend, upload/store server or PDF-job database is introduced. Signed/forms safety gates
remain; broad compatibility cannot be claimed until annotation/appearance/reference tests pass.
