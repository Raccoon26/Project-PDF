# Local image conversion

Image conversion is shared by Web and Tauri Desktop. Choose **Images to PDF** or **PDF to images**
from the task bar. Japanese, English and Korean controls describe the same operations.

## Images to PDF

Add or drop still JPG/JPEG, PNG or WebP files. The ordered list supports adding, removing and moving
items using labeled buttons. Preview the selected image with the same page placement used in output.
Choose A4, Letter, original size (96 pixels/inch) or custom point dimensions, portrait/landscape,
margins, **Fit entire image** or **Fill and crop**. Create PDF downloads locally on Web or opens native
Save As on Desktop. Download started means browser handoff, not guaranteed disk persistence.

JPEG compressed data and supported RGB ICC profiles are preserved; EXIF orientations 1–8 use PDF
matrices without re-encoding JPEG. PNG alpha becomes a PDF soft mask. WebP needs local decoding and
lossless PNG embedding because PDF has no native WebP image filter. Originals remain unchanged.
The engine reopens generated PDFs before publication; tests also use independent PDF.js and qpdf.

Supported safe color subset: ordinary 8-bit PNG, RGB/grayscale JPEG (RGB ICC supported), still WebP
with ordinary/sRGB color. CMYK JPEG, PNG ICC/16-bit/nonstandard gamma or chromaticities/EXIF, WebP
EXIF/non-sRGB ICC and animated inputs are refused with an actionable localized message. Browser
color management is not a certified print/prepress workflow. Explicitly convert unsupported originals
in a trusted local color-managed tool; PDFNeko does not silently discard profiles.

## PDF to images

Open a PDF, choose current/selected/range/all pages, PNG/JPEG/WebP, DPI (36–600), and lossy codec
quality (1–100). Preview reflects Crop, rotation and physical UserUnit. PNG/WebP can have transparent
backgrounds; JPEG uses white. Output dimensions are exact ceil(width × DPI / 72), never silently
reduced to fit a device budget. Generated blanks and edited page geometry use the existing renderer.

One page downloads/saves directly; multiple pages become a local Web ZIP with CRC32 or files in a
native selected folder. Numbered output filenames preserve document page numbers. Native publication
is atomic per file, not the entire batch: a late collision reports partial output and preserves both
existing files and already published valid results. Save As requires a new destination (no overwrite).

Viewer ↔ PDF-to-images navigation retains editable state and Undo/Redo. Image output never replaces
or flattens the source PDF. Password prompts and permissions follow the existing viewer; unsupported
PDF mutation structures remain view-only. Rendering an unlocked page does not authorize rewriting it.

## Resource and error behavior

Image input: up to 200 files, 64 MiB per file, 128 MiB aggregate; effective job limits can be smaller
on conservative devices (96/192/384 MiB working-budget tiers). Image size is bounded by 8/16/32 MP
and 16,384 pixels per dimension. These are safety ceilings, not paid quotas or measured free RAM.
The worker additionally reserves headroom for decoding and PDF buffers. Jobs have a 120-second
safety deadline, progress, cancellation and retry. Choose fewer files or explicitly lower DPI if a
job cannot run safely; quality is never reduced automatically.

Input inspection is sequential and shows the first preview early. Failed/cancelled input batches
roll back only their additions. Job Workers terminate; bitmaps/canvases and object URLs are released.
Preview caches are byte bounded and shrink under observable heap pressure. Desktop native read/save
handles remain opaque scoped grants. No new external service, upload, advertising SDK or telemetry
is involved. Actual Windows/WebView2 and low-spec Windows remain the release verification matrix.
