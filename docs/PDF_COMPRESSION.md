# PDF compression

Open **Compress PDF** in the Web or Desktop workspace. Choose up to 12 PDFs
or drop them onto the workspace. The selected file shows pages, image bytes,
eligible images, fonts, stream counts, matching resources, and detected forms
or annotations. These measurements describe the input. They do not predict its
final savings. Image bytes can be compared with the source size to identify
image-heavy files.

| Preset   | Image settings                          | Intended use                   |
| -------- | --------------------------------------- | ------------------------------ |
| Lossless | Original dimensions and pixels retained | Structure and resource savings |
| High     | 300 DPI, JPEG quality 88                | Fine detail and print          |
| Balanced | 180 DPI, JPEG quality 76                | General use                    |
| Maximum  | 120 DPI, JPEG quality 59                | Smaller files where acceptable |
| Custom   | 72–600 DPI, JPEG quality 25–100         | Explicit settings              |

DPI uses the largest measured physical placement of each image. Compression
does not upscale. Custom settings include grayscale, existing-JPEG
recompression, and lossless PDF optimization. Grayscale uses an 8-bit gray
stream. Text, graphics, and existing OCR remain searchable and selectable.
Check the actual result at a usable zoom when small type, charts, or markings
matter. The **Before** and **After** controls share the current page and zoom.

The optional target size is expressed in KiB. The JPEG quality floor is
respected. Target mode tries up to three candidates and may lower image
resolution further, down to 72 DPI. A missed target still permits saving a
smaller verified candidate. A result with no savings leaves the source intact.
The workspace shows the verification result, exact sizes, savings, applied
settings, elapsed time, and excluded resource counts.

| Image or document type           | Behavior                                          |
| -------------------------------- | ------------------------------------------------- |
| Basic RGB/gray raw, Flate, JPEG  | Eligible after byte, color, and placement checks  |
| Already compact JPEG             | Kept when a replacement gives no savings          |
| Inline, nested or ambiguous use  | Preserved when every placement cannot be measured |
| CMYK, ICC, indexed, alpha, masks | Pixels, filters or decoded samples and color kept |
| JPX, CCITT, JBIG2, filter chains | Existing encoding kept                            |
| Signed, certified, locked, XFA   | Rewriting blocked                                 |
| Password-protected or encrypted  | Rewriting blocked                                 |

Each job uses one compression worker. The Web saves a local PDF or ZIP.
Desktop saves a local PDF with Save As or writes verified results to a
selected folder. Filenames are sanitized. Existing batch output is protected
from collisions. Cancel an active item or the batch, then retry when needed.
The original document is never overwritten automatically.

The compression writer accepts supported PDF 1.x files. PDF 2.0 headers,
unsupported structures and external streams stop a compression job with a
compatibility error. The existing viewer remains available for reading.
The common input ceiling is 64 MiB per file and 192 MiB per selection.
The low-memory device tier can limit a single file to 32 MiB. A file's
actual cost also depends on decoded streams, pixels, objects, and pages.
See [architecture](DEV_15_ARCHITECTURE.md), [verification](DEV_15_VALIDATION.md)
and [measurements](DEV_15_BENCHMARK.md).
