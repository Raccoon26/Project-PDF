# PDFNeko Windows Desktop Beta

Version `0.1.0-beta.1` packages the existing DEV-00–08 editor. The Git tag for this candidate is
`v0.1.0-beta.1`. Tauri's base configuration is the source of the version and
`io.github.raccoon26.pdfneko` application identifier. Keep the identifier, Windows product name,
and per-user install scope stable across Beta updates and the first stable installer. The earlier
development profile remains separate. The icon uses the cat mark and palette of the existing
PDFNeko interface.

## Install and remove

Download the x64 NSIS Setup.exe and SHA256SUMS.txt from the same GitHub prerelease. Compare the
installer digest with `Get-FileHash -Algorithm SHA256` before running it. Choose English, Japanese,
or Korean in the installer. Setup installs for the current Windows account and registers PDFNeko
in Start. It offers app launch and a desktop shortcut as explicit choices. PDF file associations
and login startup entries are absent.

The Beta setup and app are unsigned. Windows can show an unknown-publisher or SmartScreen
warning. The bundled Evergreen WebView2 installer carries Microsoft's Authenticode signature.
Setup uses the existing Evergreen Runtime when available and carries the complete x64 offline
installer for systems without it. Windows can update Evergreen independently. PDFNeko keeps
the viewer, Workers, fonts and save processing local. [Tauri Windows installer](https://v2.tauri.app/distribute/windows-installer/) ·
[Microsoft WebView2 distribution](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution)

Remove PDFNeko through Windows Installed apps. Keep the app-data deletion checkbox cleared to
retain application preferences. Files explicitly saved outside the program directory remain
where the user saved them. Windows 10 22H2 x64 is the local validation target. Support claims for
another Windows release or architecture require separate evidence.

The Setup.exe is the Beta distribution format. A copied executable would still depend on
WebView2, app-local Visual C++ DLLs and a writable WebView profile. Portable requires its own
profile placement, clean-machine lifecycle and cleanup tests. MSI is a separate packaging path.

## Build and verify

Use the pinned tools and E-drive environment in [Windows development](WINDOWS_DEVELOPMENT.md).
The Windows configuration enables only NSIS. Tauri caches NSIS and its WebView2 download in
`CARGO_TARGET_DIR\.tauri`. The release script uses locked Cargo dependencies, collects third-party
notices from the installed package sources, verifies the WebView2 payload's Authenticode signature,
and writes a size and SHA-256 manifest. The Evergreen download and Visual C++ runtime depend on
the available Microsoft toolchain and payload, so rebuilds can have different hashes.

```powershell
Set-Location E:\Project-PDF
. ./scripts/windows-dev-env.ps1
pnpm install --frozen-lockfile
./scripts/build-windows-beta.ps1 -OutputDirectory E:\PDFNeko-Dev\artifacts\beta-candidate -ExpectedTag v0.1.0-beta.1
./tests/native/windows_beta_install.ps1 -PackageDirectory E:\PDFNeko-Dev\artifacts\beta-candidate -ScratchDirectory E:\PDFNeko-Dev\test-output\beta-install -KeepInstalled
```

The test installs to its E-drive scratch directory and uses `/NS` to avoid creating host
shortcuts. The hosted Windows job performs the Start menu registration and removal check in
its disposable runner. It publishes CI artifacts for inspection. Publish only a prerelease
whose source commit, installer digest and Windows acceptance record have been verified.

The installer does not provide an in-app updater. The [release design](UPDATES_AND_RELEASES.md)
retains the signed updater requirement from v1.0. The [release checklist](../RELEASE_CHECKLIST.md)
and the exact-head CI and Windows evidence are the acceptance record.

## Windows 10 22H2 x64 validation

- The installed app reopened a 100-page PDF with PNG, ICC JPEG, WebP, vectors and Japanese,
  Korean and English text. QPDF checked the output. PDF.js verified the original streams and
  page boxes and counted three image draws. Poppler independently extracted the text and
  rendered the page.
- The installed release app ran with a test-scoped WebView2 proxy pointed to an unused
  loopback port. Its 100-page rotate, crop, resize, move, delete and Save As checks passed.
  After closing the document, the tracked Workers, canvases and Blob URLs all reached zero.
  The same scoped environment exercised the native picker for merge, multi-file split and
  PNG-to-PDF-to-PNG conversions with independent output checks.
- The installed viewer reached the final page in separate 500- and 1,000-page runs with
  three page views mounted at each final position, then closed the documents.
- One sample after the 100-page geometry workflow showed a 458.0 MiB summed Windows
  working set and 16.0 CPU seconds for the app and its WebView2 subprocesses since launch.
  CDP recorded 0.844 seconds of main renderer thread time and an 8,481,040-byte main JS heap.
  Summed working set can count shared memory twice. Physical low-memory and long-duration
  tests remain outside this evidence.
- The local host already had Evergreen WebView2. The installer embeds the verified
  Microsoft-signed standalone payload. Execution of the first-install branch on a Windows
  machine without an existing runtime remains open.

Local artifacts, including the installer, its checksum manifest, synthetic PDFs and reports,
are under `E:\PDFNeko-Dev`. The npm high-severity audit and the Rust vulnerability audit
passed. The remaining notices were reviewed in [dependencies](DEPENDENCIES.md).
