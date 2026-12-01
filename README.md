# DICOM Header Check

See what's inside a `.dcm` file before you share it: every header tag, which ones identify the patient, and a windowed preview of the image. Runs entirely in the browser — the file is never uploaded.

Live: https://raushan0007.github.io/dicom-header-check/

## Features (v2)
- Drag-and-drop or file picker; two synthetic sample files (CT explicit VR, MR implicit VR)
- Own little-endian DICOM parser (explicit + implicit VR, nested/undefined-length sequences, raw datasets without the 128-byte preamble)
- Privacy flags guided by the DICOM PS3.15 Basic Confidentiality Profile: direct identifiers, dates/places/devices, UIDs to remap, private tags
- Search, "flagged only" view, copy as CSV
- Window level/width preview for uncompressed 8/16-bit monochrome images

## v1 → v2
`v1.html` is the first version (flat tag list). Testing it showed that preamble-less files were rejected and the list didn't show what was sensitive; v2 fixes both and adds preview, search and export.

## Limits
Little-endian only; compressed pixel data is listed but not previewed; flags are a review aid, not a de-identification guarantee (burned-in pixel text is not detected). Sample files are synthetic (pydicom, fake names).

Built by Raushan Kumar Gupta with help from Claude.
