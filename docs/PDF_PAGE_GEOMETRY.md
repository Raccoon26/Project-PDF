# Page geometry — DEV-04

Original scope: dev/DEV-04_REQUEST.md. Crop, Resize and generated blank pages share the existing editor, history, renderer and local output
contracts. Acceptance evidence is in DEV_04_VALIDATION.md. DEV-05 redesign is outside this scope.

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
fit padding. Content is retained, not rasterized or redacted. The serializer wraps original streams with q/cm/clip/Q operators. Resources, text, vectors and images
remain PDF objects. The preview uses the same affine mapping; pixel comparisons cover every rotation.

Bounds currently match the Viewer physical dimension ceiling (14,400 points); raw coordinates are
limited to ±10,000,000, UserUnit to (0,75000], parent traversal to 64 levels. These are explicit local
safety policies, not claims of universal support for every legal PDF coordinate magnitude. Existing
file/page/output/history/Worker limits remain unchanged. Blank insertion limit is 100 per command.

## Workflow and state

Open a PDF and select pages (no selection uses the current page). Crop exposes screen-side physical
margins, four draggable corners and arrow-key alternatives (Shift increases the step). Reset adjustment
clears the pending margins; Cancel leaves the document unchanged. Apply to all pages applies the same
margins independently to mixed sizes; the entire plan fails atomically if any page would be empty.
Crop hides content and explicitly does not redact it. Reopen Crop starts an additional adjustment;
Undo restores a previously applied crop. Numeric invalid values show an associated localized error.

Resize supports current/A3/A4/A5/Letter/Legal/custom, mm/in/pt, orientation, uniform Fit and centered
canvas-only. Smaller canvas-only output can hide content without deleting it. Units change presentation,
not stored lengths. Preview shows the first selected page; validation covers every target.

Blank defaults to the first selected/current visible size and can be inserted before/after the selected
range, at document start or end; 1–100 pages per action, retaining the existing document page limit.
A generatedBlank discriminant carries real geometry without a fake source index. It renders a bounded
white canvas and exports a valid empty page without a synthetic content stream. Reorder, rotate,
duplicate, delete and extraction use the same logical model. Metadata comes from the original document
when output contains only generated pages.

Source page edits contain geometry, an original-to-output affine transform and an optional original-space
clip. History stores immutable descriptors, never PDF bytes/canvases. Existing 50-snapshot/200,000-reference
limits, dirty saved-snapshot equality and cancel/discard/save guards remain. Applying each operation is
one Undo step; save clears dirty only after the output adapter succeeds. Browser success is download
handoff, while native success means validated bytes committed to a new file.

## Preservation and capability policy

Crop retains MediaBox and stream bytes. Resize normalizes output to /Rotate 0 and /UserUnit 1 with the
original visible physical orientation folded into its affine matrix. Original content hashes are checked
before wrapping; output stream hashes, all five boxes, rotation, UserUnit, optional-box provenance and
annotation dictionaries are compared after serialization/reparse. Existing compatibility inspection
also checks ownership, internal page references and outlines. Independent PDF.js/qpdf tests supplement
these self-checks.

Supported annotation rectangles, quads, vertices, ink strokes, callouts, inset rectangles and border
geometry use the same transform. Normal/rollover/down appearance streams are preserved as nested Form
XObjects with transformed bounds/resources. Rounded border radii swap axes on right-angle rotations.
URI strings stay unchanged. XYZ (including null coordinates and physical zoom), FitH/FitV/FitBH/FitBV
and FitR destinations are remapped, including bookmarks; duplicate targets use the first surviving
instance. Fit/FitB remain semantic destinations. Crop keeps annotation coordinates unchanged.

Resize refuses fixed NoZoom/NoRotate appearance flags, unrecognized geometry fields/border effects,
measurement/external-data structures, state-dictionary appearances and FreeText without a safe appearance.
Annotations crossing the prior crop boundary are refused during affine resize so clipped appearances
cannot silently reappear in padding. Error reasons are localized; output is not published on refusal.
Existing unsupported annotation subtypes (including Ink/Polygon in the broader compatibility inspector),
forms, signed/encrypted/tagged/layered documents retain their conservative gates. Transform helpers alone
do not imply full support for those document classes.

All PDF work stays in local Workers/renderers/native I/O. No upload, processing server, new native
permission, dependency, telemetry, advertisement or watermark was added. Cancellation terminates export
Workers; closing releases render Workers/canvases and native grants. Windows/macOS GUI and wider real-world
PDF certification remain release matrix checks, distinct from actual Linux offline validation.
