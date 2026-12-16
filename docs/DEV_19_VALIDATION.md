# DEV-19 acceptance record

The starting point is `f517643e468e5fcee3a8993067229acd2b948f21`, with 540
passing DEV-18 tests. Its [delivery PR](https://github.com/Raccoon26/Project-PDF/pull/44)
records baseline timing and browser memory. Beta 3 acceptance starts with
the actual installed Windows package. The DEV-18 debug build and browser
tests provide regression context. They do not qualify a new installer.

## Recovery behavior

Windows temporary files now use delete-on-close handles. A Windows test
starts a separate process, creates an uncommitted file and a published
hard link, terminates the process and checks both outcomes. The temporary
names disappear and the published bytes survive. Native Save As still
publishes a new destination after checking the byte count and syncing its
same-volume output. A destination race leaves the existing file intact.
The batch writer stages all files before publication and may retain a
successfully published prefix when a later destination collides. Windows
may leave an empty private staging directory after forced termination.
Previously created crash leftovers and power-loss recovery are outside the
new process-termination behavior. No recovery library stores documents.

The first setup also failed the invalid-destination recovery case. NSIS
could discard an invalid silent `/D=` value, restore the most recent
successful directory and report success. The preinstall hook compares the
explicit destination with the one NSIS resolved for a silent install. It
also checks that the chosen folder can create and remove a temporary
probe file before copying the application and registering it.
The installed test passes a destination below a regular file and checks
the failure code, absence of app registration and unchanged sentinel and
PDF hashes before installation is retried. The hook shows a JA, EN or KO
message for an interactive setup. See the [Tauri hook documentation](https://v2.tauri.app/distribute/windows-installer/).

## Verification checkpoints

- Frozen install passed with the pinned tools. The initial Windows Rust
  desktop run passed 16 tests, including the real termination regression.
- `pnpm check:all` passed locally with 355 TypeScript, 19 Rust and 167
  Chromium tests. The total is 541. The added process-termination case is
  Windows-specific. The run also passed source formatting, lint, types,
  production Web and Desktop builds, Rust format, Clippy and workspace checks.
- Three synthetic documents came from the host's installed Microsoft
  Word, Excel and PowerPoint 2021. Their reported creator and producer
  match the source applications. QPDF checked structure and Poppler
  extracted their mixed Japanese, Korean and English text.
- The first offline installer exercised the existing workflows on Windows 10
  Pro 22H2 x64 with WebView2 Evergreen `158.0.4370.61`. The host already had
  that runtime. The installed window reported 144 DPI (150% scaling) on the
  Ryzen 7 4800H host with 42,812,522,496 physical RAM bytes. Setup installed
  into a checkout-local per-user directory,
  uninstalled without changing a synthetic document, and reinstalled. The
  preliminary setup digest is recorded in `.dev/logs/dev19-install-trial.log`.

### Workflows and evidence

| Installed workflow                 | Result verified in the first package                                                                                                                                                                                                                                                                                                                                        |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Viewer, search and page management | Search, text selection and zoom. Rotated, cropped, resized, duplicated, deleted, reordered and extracted pages. Checked page count, rotation, crop and dimensions in PDF.js.                                                                                                                                                                                                |
| Content and history                | Placed PNG, JPEG, WebP, a vector shape and mixed CJK text, used layer ordering and Undo/Redo, saved and reopened. Confirmed three embedded images and CJK text in the result.                                                                                                                                                                                               |
| Merge, Split and conversion        | Merged 13 pages, split all 13 through the native directory picker, and round-tripped a PNG through PDF and PNG/JPEG/WebP output.                                                                                                                                                                                                                                            |
| Annotations and document tools     | Standard highlight, underline, strikeout, free ink and note. Saved local links, bookmarks, page labels, text and image watermarks, page numbers, headers, footers, typed visual signatures and stamps.                                                                                                                                                                      |
| Forms and compression              | Verified Unicode field values, form remapping through page operations, Undo/Redo, and compression with the field preserved.                                                                                                                                                                                                                                                 |
| Security and redaction             | Rejected a bad password, verified AES-256, rotated credentials, edited CJK metadata, explicitly removed encryption, protected a certified input, cancelled a 250-page job, and independently checked a permanent-redaction result for residue.                                                                                                                              |
| Output and recovery                | Cancelled the Windows file and Save As dialogs, cancelled replacement of a dirty PDF, and reopened saved files. An E-drive folder with a temporary deny ACL rejected batch output, preserved the source, and allowed retry in a writable folder. QPDF checked structure, Poppler checked text and visible output, and PDF.js checked page, image and navigation structures. |

The installed scenarios use synthetic input and a loopback-denied proxy with
only app IPC and local assets exempted. The observed app request count was
zero outside loopback. Logs are under `.dev/logs/dev19-installed-*`. The
native harness and the browser suite cover different paths. Browser-only
IME and touch evidence uses emulation.

Chrome PDFium and Edge's PDF Viewer also confirmed load of the same
two-page verified redaction output. A separate Poppler render visually
confirmed the mixed Japanese and Korean characters in the typed signature.
Those are reader observations. The edit and save checks use the installed
app and its native dialogs.

### Document compatibility

| Input                                   | Viewer and editing behavior                                                                                                                                                                             |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Office Word, Excel and PowerPoint 2021  | All three tagged exports rendered with readable mixed-language text. Page tree changes that could damage tags were guarded.                                                                             |
| Scans and international documents       | Synthetic grayscale and one-bit scans and mixed JA/KO/EN PDFs displayed, saved and reopened. No OCR was applied.                                                                                        |
| Interactive documents                   | Ordinary annotations, links, outlines and AcroForms displayed, saved and reopened. Separately verified the digital-signature guard and authenticated encryption transitions.                            |
| Tagged, layered, hybrid XFA and PDF 2.0 | Tagged and hybrid documents rendered with scoped editing restrictions. The tested passive layer sample and one ordinary PDF with a 2.0 header round-tripped. This covers those fixtures and operations. |
| Invalid, corrupt and truncated input    | Rejected with an error. A subsequent valid file reopened.                                                                                                                                               |

Supported tagged edits use the paths described in [PDF compatibility](PDF_COMPATIBILITY.md).
The revised JA/EN/KO message identifies edits that can change tag structure.
Adobe PDFMaker and previously reported original PDFs are unavailable here.
The corpus represents synthetic business documents and synthetic fixtures.

The final candidate digests, matched performance and hosted results are
recorded separately during acceptance.

## Exact offline installer acceptance

Setup `6c6d86c19be1af110b1b20b081938985711849adf90a868e46b9a12ffb622a5a`
passed the native suites above. It installed 38,810,610 bytes and matched
the executable checksum in its corrected SBOM. Setup cancelled cleanly,
rejected the invalid silent destination with exit code 2, and installed
and reinstalled afterward. Upgrade from the exact published Beta 2
retained the Japanese setting and the synthetic user PDF. Japanese,
Korean and English worked on the upgraded app. The relaunch kept the
selected language. The publisher remained unsigned.

The 19-case final document corpus produced 11 validated round trips,
five protected renderable cases and three safe rejections. It adds
synthetic financial, insurance and administrative documents and tests
real marked content inside an optional content group. The original
files retained their hashes. QPDF, Poppler, PDF.js, Chrome PDFium and the
Edge PDF viewer all passed their recorded structural, text or reading
checks. The individual report is in `.dev/logs/dev19-exact-native-status.json`.

The physical installed WebView2 reported Direct3D 11 through ANGLE on an
NVIDIA GeForce RTX 2060. Rasterization, Canvas and GPU compositing were
enabled. The native driver checked that the owned WebView2 profile
processes exited. This evidence covers the tested Windows 10 machine.

Clean-runtime and Windows 11 setup, Windows Arm64, physical 4/8 GiB RAM,
manual screen-reader and physical touch/stylus validation remain open.
The Windows runner checks Start menu and silent desktop shortcut behavior.
The physical E-drive run used the no-shortcut flag. The disk-full error
mapping and output abort tests passed. Exhausting a physical disk, sudden
power loss and an Adobe PDFMaker source were outside the executed cases.

No user documents belong in fixture storage or on GitHub. The public
Beta 2 asset remains the upgrade reference. See
[the installation guide and release record](WINDOWS_BETA_03.md) and [security review](DEV_19_SECURITY.md).
