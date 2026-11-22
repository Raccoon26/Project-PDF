# Image and shape editing (DEV-08 work in progress)

This guide describes the developing workspace. DEV-08 has not yet completed its release validation;
availability and platform behavior should be checked against the final validation record.

1. Open a supported PDF and wait until editing controls are available.
2. Choose **Add image**, select a local PNG, JPEG or WebP file, and click the page to place it.
   You can also drop a supported local image into the open workspace and then click the page to
   place it. The image is added to the open document.
3. Choose **Add shape** and select a rectangle, ellipse, line, arrow or double arrow. Click the
   page to place it. Select an existing object to adjust its properties.
4. Drag the selected object to move it; use its resize handle to change its size. Images have an
   aspect-ratio lock, and Shift maintains proportions during handle resizing. Line and arrow
   endpoints have separate handles. The inspector provides dimensions, opacity, and relevant
   image or shape controls, including stroke, fill and line width. Apply or cancel property drafts.
5. Duplicate or delete a selected object and use the ordering controls to move added text, images
   and shapes forward or backward. Undo and redo use the same document history as page edits.
   Arrow keys move a focused object; Shift uses a larger step. Delete/Backspace removes it and
   Escape clears selection or cancels an active edit. Return to reading mode to select PDF text.
   Use **Object properties** to hide or show the inspector without clearing selection. The selected
   object remains selected as you scroll through the document.
6. Save a copy and reopen the resulting file to check it in your intended viewer. The saved image
   is an image object and shapes are vector paths; existing pages are not flattened for this tool.
   Existing document compatibility restrictions and unsaved-change protection still apply.

Images are processed locally. JPEG scan data is preserved rather than repeatedly recompressed;
personal metadata is removed. WebP is converted locally to PNG. The current safety checks reject
animated files, PNG EXIF and some color profiles and high-bit-depth PNGs. Damaged or unsupported
files and images exceeding device resource limits cannot be inserted. If an image is rejected, use
a compatible still image and preserve your original file. The admission cap is at most 20 MiB and
32 million pixels per image and may be lower on constrained devices.

The tools add new content above the existing PDF; they do not edit existing text or graphics inside
the original PDF. For signed, encrypted or other unsupported documents, follow the compatibility
message rather than assuming edits preserve signatures or unsupported structures. Windows/WebView2,
physical input devices and assistive technology require their own validation; do not infer those
results from browser or Linux testing. See [PDF compatibility](PDF_COMPATIBILITY.md) and
[DEV-08 validation](DEV_08_VALIDATION.md).
