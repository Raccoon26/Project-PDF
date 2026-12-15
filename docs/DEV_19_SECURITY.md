# Beta 3 security and supply-chain review

The PDF operations, data, search, conversion and rendering stay on the
user's device. The installer keeps the existing application identifier,
per-user scope and permission set. The updater contract still requires a
signed Tauri updater at v1.0. Beta 3 does not contain that updater.

## Dependency findings

The pinned dependency graph has seven npm findings below High. The
delivery gate treats a new vulnerability separately from warnings about
unmaintained or yanked crates. Use the following reachability and
mitigation record with the saved npm and RustSec audit outputs.

| Finding                                                                                     | Exposure and mitigation                                                                                                                                         |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Astro dynamic tag attribute injection](https://github.com/advisories/GHSA-mh32-jxcr-mh9f)  | The Web build uses fixed templates. User PDFs and imported document fields run in the editor after static rendering and do not control Astro tag names.         |
| [Astro Node image endpoint file lookup](https://github.com/advisories/GHSA-r3h5-4585-7x3w)  | Web uses static output and ships no Astro Node image service. Desktop has no server adapter.                                                                    |
| [minimatch glob amplification](https://github.com/advisories/GHSA-g3hv-75wg-m249)           | Glob processing belongs to the build or developer toolchain. No user filename or PDF field reaches it as a glob.                                                |
| [minimatch literal escape mismatch](https://github.com/advisories/GHSA-c859-jr93-m5j4)      | The roles that use glob matching are development operations. The runtime file chooser and native save path validation use direct path operations.               |
| [css-what structural delimiters](https://github.com/advisories/GHSA-4x64-245j-54h4)         | The transitive parser runs through Astro and SVGO on repository assets. Imported raster images and PDFs are processed by the local format engines.              |
| [css-what nested selectors](https://github.com/advisories/GHSA-2xp8-p559-r942)              | Untrusted PDF content does not reach build CSS parsing. Keep build source input within reviewed repository paths.                                               |
| [css-what nested selector serialization](https://github.com/advisories/GHSA-9j36-46c5-8qff) | SVGO receives controlled source selectors. Browser CSS and document content do not invoke the build serializer.                                                 |
| [chrono unmaintained](https://rustsec.org/advisories/RUSTSEC-2026-0543)                     | The current transitive crate is pinned. Track a compatible update in the dependency chain.                                                                      |
| [proc-macro-error unmaintained](https://rustsec.org/advisories/RUSTSEC-2024-0370)           | The procedural macro runs at build time. No document data is supplied to it.                                                                                    |
| [GLib VariantStrIter unsoundness](https://rustsec.org/advisories/RUSTSEC-2024-0429)         | The GTK dependency is outside Windows packaging. Linux code does not call the affected iterator. Accommodate the fix through a compatible native stack upgrade. |
| pin-project-lite 0.2.17 yanked                                                              | Existing lockfile pin. The yanked status is tracked and has no associated vulnerability error in this audit.                                                    |
| serde 1.0.229 yanked                                                                        | Existing lockfile pin. Track a compatible coordinated update with serde_core and serde_derive.                                                                  |
| serde_core 1.0.229 yanked                                                                   | Existing lockfile pin. Keep matching serde compatibility and reject unreviewed replacement packages.                                                            |
| serde_derive 1.0.229 yanked                                                                 | Existing pinned build macro, with no associated vulnerability error in the audit. Coordinate an update with serde and serde_core.                               |

## Installer integrity

The packaging script checks the Microsoft signer on the bundled Evergreen
standalone installer or bootstrapper and records SHA-256 values. The
application and its NSIS wrapper are unsigned. Windows reputation and
security protections remain active. Match the installed test evidence to
the exact Setup.exe digest. Separate CI and local builds each have their
own digest. The CycloneDX inventory records the npm production package
set, Windows Cargo runtime graph, copied PDF engine and font assets, and
the Windows runtime dependencies. Its composition status is unknown
because the inventory combines input packages and selected file hashes.
It does not claim exhaustive binary dependency extraction or attestation.

For offline setup `6c6d86c19be1af110b1b20b081938985711849adf90a868e46b9a12ffb622a5a`,
all four entries in `SHA256SUMS.txt` independently matched their files.
The 278-component SBOM passed validation against CycloneDX 1.6. Windows
Defender engine `1.1.26110.10` with definitions `1.467.6.0` reported no
threats in that setup. Real-time protection remained enabled. The SHA-256
of the separate signed Microsoft runtime payload is
`00e9d4b9a1fc262393234092f4aa5ec565479caed2801d2df01634a7429674eb`.

The installed `PDFNeko.exe` is unsigned. Its SHA-256 is
`b8e0f6314a30062898ca7bf0fa374cf60133c8b09eed5f7a5d59fbe017f593d8`.
The SBOM records the checksum of the installed NSIS payload. Tauri sets
the bundle type to `NSS` in that payload and can leave `UNK` in the loose
build output. The acceptance comparison found only those three bytes
different. The SBOM generator accounts for the pinned marker in memory,
and Windows packaging tests compare the declared digest to the executable
installed by Setup.

[Microsoft WebView2 distribution](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution) ·
[CycloneDX 1.6 reference](https://cyclonedx.org/docs/1.6/json/)
