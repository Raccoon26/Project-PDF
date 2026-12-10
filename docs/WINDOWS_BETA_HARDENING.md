# Windows Desktop BETA-02

## Final offline candidate and delivery status

The verified Windows x64 offline candidate was built from
`a1a5287a4d3dfdef3ebff231ee199e3c2b56931c`. The canonical local package is
`.dev/artifacts/beta02/offline/PDFNeko_0.1.0-beta.2_x64-setup.exe`. The exact artifact
was moved into the project without rebuilding. It is 325,624,450 bytes and the SHA-256 is
`3de12fffc6220c4ccbc3ddaa9aedcc5451b92f4edf84c9dee15dfb2ce3015a42`.
The application installer is unsigned. The embedded Microsoft Evergreen runtime has a
valid signature. Defender found no threats in the outer installer.

Windows 10 Pro 19045 installed, removed and reinstalled the candidate with the existing
Evergreen runtime. Native JPEG, transparent PNG, WebP, Unicode filenames, continuous scrolling,
OLE drop, edit/history and blocked-network Save As passed. QPDF, Poppler and PDF.js verified
the saved PDFs. The extracted progressive JPEG was byte-identical. The source gate passed
with 288 TypeScript, 17 Rust and 101 browser tests. Push and PR Foundation and Windows packaging
passed for the artifact source. Workspace storage changes are documented and tested separately.
[Push Foundation](https://github.com/Raccoon26/Project-PDF/actions/runs/48314260894) ·
[Push Windows](https://github.com/Raccoon26/Project-PDF/actions/runs/48314260933) ·
[PR Foundation](https://github.com/Raccoon26/Project-PDF/actions/runs/48314277464) ·
[PR Windows](https://github.com/Raccoon26/Project-PDF/actions/runs/48314277835)

The local follow-up used the same candidate after its move and repeated install, remove and
reinstall with WebView2 158.0.4370.61 already present. The upgrade test used the published
beta.1 asset whose GitHub digest is
`ccb069c4c9ff3b5b407d55d7495ec09a2584b6724cb566428bfc561af6867616`.
It installed beta.2 over beta.1, preserved the PDF fixture and removed the isolated test app.
The 18 focused image and workspace browser regressions passed again.

On 2026-12-10 JST the owner approved a public prerelease limited to Windows 10 Pro x64
22H2 with WebView2 Evergreen already present. Delivery uses
[PR #27](https://github.com/Raccoon26/Project-PDF/pull/27), exact-head Push and PR CI,
applicable GitHub merge rules, and the Main Foundation and Windows packaging checks.
Windows 10 application compatibility and Microsoft's security servicing follow separate
policies. [Microsoft Windows 10 lifecycle](https://learn.microsoft.com/en-us/lifecycle/products/windows-10-home-and-pro)

The candidate source remains `a1a5287`. Later changes to storage, CI, tests and documentation
do not change application or bundle inputs. The build script changes only validate output paths
and move the completed NSIS package into its destination. Reuse the exact verified installer
and retain its original source commit in the public manifest.

### Follow-up compatibility

Windows 11 x64, Windows Arm64, 4/8 GiB and extended low-end sessions, and first offline setup
without WebView2 still require validation. The previous LTSC activation returned
`0x87E10BC6`. Two official-source Windows 11 IoT evaluation downloads returned the same
digest, which differs from Microsoft's published SHA-256. Keep the rejected media quarantined.
The online and Portable trials remain outside the release file list.

## Image insertion correction

The published beta.1 NSIS installer reproduced the reported failure on Windows 10 Pro when
the image Worker was held for 2.2 seconds after the native read. The Windows picker returned the
209-byte alpha PNG, and the Worker subsequently returned a usable asset. The page placement
surface was already clickable during preparation. Its image handler returned silently while the
asset was unavailable, and decoding alone did not place the image. A second click after decoding
created the object. The original user's image and device were unavailable for comparison.

The installed beta.1 also rejected a 2400×1600, 1,696,002-byte synthetic JPEG before dispatching any
image Worker message. The viewer incorrectly supplied its 512 KiB PDF range-read allowance as the
entire image job budget. This capped the native intake at about 171 KiB and the codec at 128 KiB
and 32,768 pixels. Image picker, drop and codec paths now receive the existing device-tier memory
budget. Native image reads still use 256 KiB chunks and the existing codec retains its own byte,
pixel and aggregate asset caps. A native adapter regression reads a multi-chunk image on the lowest
device tier, and the delayed browser regression uses a JPEG larger than 512 KiB.

The corrected flow captures the current logical page at import start. PNG, JPEG and WebP
picker and drop inputs share the same bounded codec job. Successful decode adds one centered,
aspect-locked object and selects it. Rotation, crop, page origin and UserUnit use the existing
visible-to-PDF transform. The busy state blocks a second import, and localized outcomes distinguish
reading, decoding, resource limits and placement errors. The original PDF, image codec,
metadata filtering, permissions and export path use the existing implementations.

This release hardening pass preserves DEV-00–08 and the `io.github.raccoon26.pdfneko`
per-user application identity. The base is Main `754d6e67e562ce84a9f111213a480ca75af1482d`
and the work branch is `dev/windows-beta-hardening`. The existing
[beta.1 prerelease](https://github.com/Raccoon26/Project-PDF/releases/tag/v0.1.0-beta.1)
remains the comparison baseline.

## Packaging baseline

The published `beta.1` package is 325,371,554 bytes (310.30 MiB), with SHA-256
`ccb069c4c9ff3b5b407d55d7495ec09a2584b6724cb566428bfc561af6867616`.
The extracted files and the build tree provide independent measurements.

| Component                              | Baseline bytes |
| -------------------------------------- | -------------: |
| Complete NSIS setup                    |    325,371,554 |
| Solid compressed stream                |    325,316,254 |
| Microsoft standalone WebView2 payload  |    294,099,168 |
| Tauri PE including compressed frontend |     34,194,432 |
| App-local Visual C++ DLLs              |      2,035,520 |
| Third-party notices                    |        544,870 |
| Uncompressed editor font directory     |     45,084,187 |
| Uncompressed compiled JavaScript/CSS   |      6,165,572 |
| Uncompressed PDF.js WASM               |      1,543,489 |
| Uncompressed PDF.js CMaps              |      1,167,747 |
| Uncompressed PDF.js standard fonts     |        798,046 |
| Uncompressed PDF.js ICC profiles       |         15,017 |

The frontend asset rows are pre-embedding sizes, so they are already represented in the Tauri
PE row after Tauri's compression. The NSIS stream is solid LZMA (8 MiB dictionary).
A per-file compressed byte count cannot be derived from its file listing. The extracted
installer contains no PDBs, fixtures or developer tools. The candidate frontend audit found
222 files, no source maps and no byte-identical duplicates. The full CJK fonts, PDF.js maps,
standard fonts, codecs and ICC profiles retain their validated coverage.

Thin LTO at optimization level 3 produced a 325,434,498-byte offline trial and a
29,188,192-byte online trial. The online trial contains the 1,826,528-byte Microsoft-signed
Evergreen bootstrapper. The comparison holds the app and project assets fixed and shows the
different runtime delivery cost. Size-optimized release settings and the exact delivery
candidate are measured separately.

The size-focused profile (`opt-level = "s"`, Thin LTO and symbol stripping) reduced the
application PE to 31,817,728 bytes in the trial. Both candidates below come from the clean
source checkpoint `41a6b24b6a9cf14692a637a6cb6752a35835e748` with the patched Rust dependency
lockfile. The standalone Microsoft runtime digest matches beta.1.

| Candidate         |       Bytes |    MiB | SHA-256                                                            |
| ----------------- | ----------: | -----: | ------------------------------------------------------------------ |
| Offline x64 setup | 325,015,791 | 309.96 | `72e28bb86fb0ed94e4bd672d3de545a89e56cc8e47c7781b23f1305e16960d22` |
| Online x64 trial  |  28,763,227 |  27.43 | `e67756cb6c0e1201b2390ee23f93c65e12f55ad30c9a7859bf2ad7ab6060650a` |

The offline installer is 355,763 bytes smaller than beta.1. The online trial is 91.2% smaller
than the offline candidate. Its Microsoft-signed bootstrapper downloads the shared Evergreen
runtime when needed. The setup files and application PE are unsigned. Windows SmartScreen
can warn about an unsigned or unfamiliar executable. [Microsoft's Evergreen deployment
guidance](https://learn.microsoft.com/microsoft-edge/webview2/concepts/distribution) ·
[Tauri's Windows installer reference](https://v2.tauri.app/distribute/windows-installer/)

## Save transport and quality

Windows Save As now sends each bounded 256 KiB view to the existing local native command
as bytes. The pending native-selected grant ID travels separately in IPC metadata. The fallback
transport also accepts a bounded numeric array when Tauri cannot use its custom protocol.
Grant authorization, output format checks, size limits, cancellation and no-clobber publication
remain in the native output path.

A 9.76 MB synthetic 100-page PDF exercised 38 real native output chunks with a local
network-blocking proxy. The measured chunk requests dropped from 2,294.8 ms with beta.1
to 737.3 ms with the exact offline candidate. The picker-response-to-publication interval
was 4,908.1 ms and 1,000.7 ms respectively. These are single observations, with background
compilation and emulation varying between runs. Both outputs reopened and had the same SHA-256
`4730bd3f3321be3c4b518bbaaa871633c7d911535f295ec122ba27a073f607e6`.

## Installed Windows 10 acceptance

The exact offline setup installed, uninstalled and reinstalled under a non-elevated Windows 10
Pro 19045 token. The install used an E-drive directory and the smoke test disabled shortcut
creation on the host. The test verified PE and registry identity, packaged notices and VC runtime,
unchanged startup and PDF associations, and an unchanged test document outside the install path.
The installed app launched in WebView2 157.0.4341.60 with a loopback-only test route and an
unreachable external proxy.

A separate same-directory upgrade from the published beta.1 passed with the original app
registration, the expected beta.2 version and an unchanged saved PDF after uninstall.
The deployed PE sizes were 34,194,432 and 31,817,728 bytes, respectively.

The native flow opened and scrolled 100 pages, used three zoom actions, placed PNG, JPEG and
WebP, moved, resized and rotated an image, checked shared Undo and Redo, edited and reordered a
rectangle, added a double arrow and inserted Japanese, Korean and English text. Save As used the
Windows dialog. The installed app reopened the export, selected original text and found the
added Korean text. It also scrolled 500 and 1,000 pages with three pages mounted at the end,
closed both documents, and switched among the three UI locales.

The installed exact offline package also rotated, cropped, resized, reordered and deleted
pages and saved the independently checked 99-page result. It merged two inputs into 13 pages,
split 12 pages into two six-page PDFs with the native folder picker, saved PNG as PDF and
exported that PDF as PNG. QPDF verified the PDF outputs and Poppler independently confirmed
the geometry export's textual page order. The conversion checked PNG signature and dimensions.

With WebView2 already installed, the online trial completed the same installer lifecycle and
the installed application launched through the scoped offline proxy. In a WebView2 layout
emulation at 390 × 620 CSS pixels and 150% device scale, the three locale controls remained
reachable. Collapsing thumbnails increased the document pane width from 241 to 373 CSS pixels
at a height of 288 pixels. Keyboard PageDown moved to page two, and the window had no
document-level horizontal overflow. The native installation and editing checks were automated
walkthroughs. Physical high-DPI hardware and first-use observation with a new participant
remain untested.

QPDF accepted the export. Poppler extracted original and added text and rendered the text,
transparency, ICC JPEG and vector objects. The independent PDF.js check found three image
draws and vector commands on page one, with the original 100 page streams preserved.
Poppler reported missing display fonts for Symbol and ArialUnicode in the fixture environment.
The text assertions and the rendered added glyphs passed.

## Installed-app performance

The host has a Ryzen 7 4800H and 39.87 GiB of visible RAM. Both runs used the same synthetic
files and scoped offline proxy. Startup to the hydrated local UI was 981 ms for beta.1 and
1,486 ms for the candidate. The detailed reports retain sampled CPU, private bytes and handles.

| Pages | First paint after picker (ms), beta.1 → candidate | Active working set (MiB), beta.1 → candidate | Sampled CPU delta (s), beta.1 → candidate |
| ----: | ------------------------------------------------: | -------------------------------------------: | ----------------------------------------: |
|     1 |                                         820 → 658 |                                    447 → 441 |                              5.45 → 11.98 |
|   100 |                                         929 → 292 |                                    456 → 459 |                              12.52 → 6.00 |
|   500 |                                         636 → 483 |                                    478 → 468 |                              13.86 → 7.41 |
| 1,000 |                                         638 → 596 |                                    495 → 485 |                               8.11 → 6.59 |

The process-tree working-set sum can double-count shared allocations. CPU samples span the
native selection and navigation workflow, including differing UI waits and startup background
work. These observations establish tested bounds and do not quantify a general CPU speedup.
At 1,000 pages the candidate had one active Worker, nine canvases, and four mounted page views.
Each close released all document Workers, canvases and Blob URLs, and the closed document
could be opened with an exclusive Windows handle. The post-close renderer heap at 1,000 pages
was about 6 MiB for both versions. The separate browser benchmark completed 12 open/close cycles
without retained Workers or canvases. Browser first-paint timings varied across file sizes.

## Source and security gates

Frozen install, formatting, lint, TypeScript typechecking, 283 TypeScript tests, both frontend
builds, 17 Rust tests, and the locked Rust lint/check passed. The first full browser run had
99 passes and one multilingual Apply Text timeout. Eight focused traced runs passed, followed
by a full `pnpm check:all` pass with all 100 browser cases. The first timeout did not recur and
its precise cause remains unidentified. Existing assertions and timeouts were preserved.

The production CSP and Tauri permission set stayed unchanged. Native Save As still authorizes
the selected path through its existing output grant. The npm high-severity gate and the updated
RustSec vulnerability gate passed. Lower-severity npm advisories and three informational
RustSec warnings remain in the audit reports. Microsoft Defender reported no threats on the
exact candidate directory. The signature log, checksums and compiled package manifests
identify both installers and their signed Microsoft payloads. See [dependency
decisions](DEPENDENCIES.md).

The unsigned app folder was explored on the Windows 10 host with an existing Evergreen
runtime, bundled VC DLLs and a writable WebView2 profile. It launched without installer
registration. Read-only and removable-media operation, missing-runtime behavior, and separate
PC validation are open. The experiment is not a Portable download.

Windows 11 and Windows Arm64 remain untested. The available Windows QEMU build lacks a
virtual TPM backend, and the host has no configured hardware-virtualization runner available
for mainstream Windows 11. Microsoft documents a separate hardware profile for Windows 11
IoT Enterprise LTSC 2024, including optional TPM and BIOS firmware. The official x64
evaluation download produced the same 5,060,020,224 bytes over an independently completed
direct transfer and a resumed transfer. Both produced SHA-256
`2CEE70BD183DF42B92A2E0DA08CC2BB7A2A9CE3A3841955A012C0F77AEB3CB29`.
Microsoft's verification document lists
`8ABF91C9CD408368DC73AAB3425D5E3C02DAE74900742072EB5C750FC637C195` for that edition.
A single rejected copy is retained in `.dev/downloads/quarantine`. Arm64 packaging would
require its separate MSVC cross-target tools and
installation tests on a supported device.
[Microsoft's Windows 11 VM requirements](https://learn.microsoft.com/windows/whats-new/windows-11-requirements)
· [Windows IoT hardware requirements](https://learn.microsoft.com/windows/iot/iot-enterprise/hardware-guidance/hardware_requirements)
· [Microsoft's x64/Arm64 evaluation checksums](https://cdn-dynmedia-1.microsoft.com/is/content/microsoftcorp/microsoft/final/en-us/microsoft-brand/documents/Windows11IoTEnterpriseLTSC2024EvalHashValues.pdf)
· [Tauri's Arm64 build instructions](https://v2.tauri.app/distribute/windows-installer/)

The fresh Windows 10 LTSC evaluation reached Audit Mode and shut down cleanly before
the 4 and 8 GiB test overlays were created. Neither overlay recorded a candidate installer
result. The 4 GiB desktop showed an expired Windows license and its archived Application
log contains Windows License Monitoring Service event 100. The test machine and generated
images are preserved. The installed Windows 10 Pro host findings still apply to the
machine with a pre-existing Evergreen runtime. The clean standalone-runtime installation
and the bootstrapper's fresh and blocked-network cases remain follow-up tests.
A subsequent guest inspection found the original evaluation license in notification
state with zero grace minutes. Two 4 GiB retries became unresponsive at Windows boot,
before the candidate installer was invoked. The last standard activation attempt uses
a separate 6 GiB overlay and the original Microsoft evaluation license.

## Reproduction and evidence

Use the process-scoped [Windows setup](WINDOWS_DEVELOPMENT.md). Current reports, native output
and the verified setup are under `.dev/logs`, `.dev/test-output` and
`.dev/artifacts/beta02/offline`. Historical trial data lives in the earlier Windows
development storage. Reuse the verified installer for delivery.
Keep new package variants in distinct output directories. The default package includes the
Microsoft-signed Evergreen standalone runtime. The optional online trial requires an Internet
connection if the runtime is absent. PDF processing remains local with either delivery mode.

```powershell
. ./scripts/windows-dev-env.ps1
./scripts/build-windows-beta.ps1 -OutputDirectory .dev/artifacts/beta02/new-offline -ExpectedTag v0.1.0-beta.2
./scripts/build-windows-beta.ps1 -OutputDirectory .dev/artifacts/beta02/new-online -Mode online -ExpectedTag v0.1.0-beta.2
```

Run the package builds sequentially with other builds in this checkout. The Tauri bundler
embeds the shared Desktop `dist` tree and writes to the shared Cargo bundle output. A trial that
overlapped the Desktop frontend build lost files during Rust embedding. The sequential clean
builds passed. See the [Windows environment table](WINDOWS_DEVELOPMENT.md)
for cache and build redirection. The LTSC system disks and their QA data remain historical
VM evidence. Windows-managed registry, native dialog history, Defender/installer
activity and event records can be written by the OS on its system drive.

The current release gates are in [the checklist](../RELEASE_CHECKLIST.md).
