# PDFNeko Windows Desktop Beta

Version `0.1.0-beta.2` packages the existing DEV-00–08 editor and fixes Windows image insertion
and native Save As. Its release tag is `v0.1.0-beta.2`. Tauri's base configuration is the source of the version and
`io.github.raccoon26.pdfneko` application identifier. Keep the identifier, Windows product name,
and per-user install scope stable across Beta updates and the first stable installer. The earlier
development profile remains separate. The icon uses the cat mark and palette of the existing
PDFNeko interface.

## Beta 2 compatibility

The limited public prerelease was verified on Windows 10 Pro x64 22H2 (build 19045)
with Microsoft Edge WebView2 Evergreen Runtime already installed. The installed app
opened, edited, saved and reopened PDFs offline. The bundled runtime is Microsoft-signed.
First offline installation without WebView2, Windows 11 x64, Windows Arm64 and 4/8 GiB
or extended low-end workloads still require validation. Portable and online setup are
outside the release.

PDFNeko application compatibility and Microsoft's Windows security servicing are separate.
Microsoft's standard support for Windows 10 Home and Pro 22H2 ended on October 14, 2025.
[Microsoft Windows 10 lifecycle](https://learn.microsoft.com/en-us/lifecycle/products/windows-10-home-and-pro)

## Install and remove

Download the x64 NSIS Setup.exe and SHA256SUMS.txt from the same GitHub prerelease. Compare the
installer digest with `Get-FileHash -Algorithm SHA256` before running it. Choose English, Japanese,
or Korean in the installer. Setup installs for the current Windows account and registers PDFNeko
in Start. It offers app launch and a desktop shortcut as explicit choices. PDF file associations
and login startup entries are absent.

To upgrade from beta.1, close PDFNeko and run the beta.2 setup under the same Windows
account. Follow the installer to update the existing per-user installation.

The Beta setup and app are unsigned. Windows can show an unknown-publisher or SmartScreen
warning. The bundled Evergreen WebView2 installer carries Microsoft's Authenticode signature.
Setup uses the existing Evergreen Runtime when available and carries the complete x64 offline
installer for systems without it. Windows can update Evergreen independently. PDFNeko keeps
the viewer, Workers, fonts and save processing local. [Tauri Windows installer](https://v2.tauri.app/distribute/windows-installer/) ·
[Microsoft WebView2 distribution](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution)

If Windows reports a missing runtime, get the **x64 Evergreen Standalone Installer** from
Microsoft, verify its Microsoft Authenticode signature, and run it on the target PC before
starting PDFNeko again. The standalone file can be transferred from another machine for
installation without network access. [Microsoft runtime download](https://developer.microsoft.com/en-us/microsoft-edge/webview2/#download-section)

Remove PDFNeko through Windows Installed apps. Keep the app-data deletion checkbox cleared to
retain application preferences. Files explicitly saved outside the program directory remain
where the user saved them. Windows 10 22H2 x64 is the local validation target. Support claims for
another Windows release or architecture require separate evidence.

The Setup.exe is the Beta distribution format. A copied executable would still depend on
WebView2, app-local Visual C++ DLLs and a writable WebView profile. Portable requires its own
profile placement, clean-machine lifecycle and cleanup tests. MSI is a separate packaging path.

## Build and verify

Use the pinned tools and checkout-local environment in [Windows development](WINDOWS_DEVELOPMENT.md).
The Windows configuration enables only NSIS. Tauri caches NSIS and its WebView2 download in
`CARGO_TARGET_DIR\.tauri`. The release script uses locked Cargo dependencies, collects third-party
notices from the installed package sources, verifies the WebView2 payload's Authenticode signature,
and writes a size and SHA-256 manifest. The Evergreen download and Visual C++ runtime depend on
the available Microsoft toolchain and payload, so rebuilds can have different hashes.

```powershell
Set-Location -LiteralPath (git rev-parse --show-toplevel)
. ./scripts/windows-dev-env.ps1
pnpm install --frozen-lockfile
./scripts/build-windows-beta.ps1 -OutputDirectory .dev/artifacts/beta-candidate
./tests/native/windows_beta_install.ps1 -PackageDirectory .dev/artifacts/beta-candidate -ScratchDirectory .dev/test-output/beta-install
```

The test installs to its checkout-local scratch directory and uses `/NS` to avoid creating host
shortcuts. The hosted Windows job performs the Start menu registration and removal check in
its disposable runner. It publishes CI artifacts for inspection. The Windows Beta package
workflow also accepts a manual run at a release tag and checks that the tag matches the app
version. Publish only a prerelease whose source commit, installer digest and Windows acceptance
record have been verified.

The installer does not provide an in-app updater. The [release design](UPDATES_AND_RELEASES.md)
retains the signed updater requirement from v1.0. The [release checklist](../RELEASE_CHECKLIST.md)
and the exact-head CI and Windows evidence are the acceptance record.

## Beta 1 Windows 10 22H2 x64 validation

- The delivery package was built on the clean source commit
  `9cf4bf4ea50a7db969c29ef29ecc4bd657aa9c27`. Its unsigned Setup.exe is 325,371,554 bytes
  (310.30 MiB) and its SHA-256 is `ccb069c4c9ff3b5b407d55d7495ec09a2584b6724cb566428bfc561af6867616`.
  The exact file passed installation, uninstall with the new edited PDF preserved,
  reinstallation, repeated WebView2 launches and 22 installed-viewer checks.
- The final Windows `pnpm check:all` passed with 283 TypeScript, 16 Rust and 100 browser
  tests. The new installed-app save reopened in WebView2 and passed independent QPDF,
  Poppler and PDF.js verification. All 100 original content streams and page boxes survived.
  The edited text retained its original decomposed accent as well as Japanese and Korean.
- The initial clean packaging commit `443732aa7416955e6d43b8a7d47a557a6f08dafd` produced an
  unsigned Setup.exe of 325,365,272 bytes (310.29 MiB). Its SHA-256 is
  `8b168b801a383f73b142a44531725fb5574fa7bbe1895c4d379a616b7b2ab534`.
  The exact installer passed installation, uninstall with the edited PDF preserved,
  reinstall, and two WebView2 launches on the local host.
- Concurrent Windows testing exposed an existing race where Undo could reach the
  previous edit while text resize was still reflowing. Shared history and saving now
  wait for the pending text transaction. A controlled Worker pause reproduced the
  issue and the corrected check passed five consecutive runs.
- Foundation CI and the hosted Windows Server 2025 x64 lifecycle passed on the packaging
  commit. The Windows runner verified the Start menu target and removal, the absence of
  changes to user startup and PDF associations, and document preservation during uninstall.
  [Foundation](https://github.com/Raccoon26/Project-PDF/actions/runs/45110424384) ·
  [Windows package](https://github.com/Raccoon26/Project-PDF/actions/runs/45110424491)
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
- The local host used its existing Evergreen WebView2. The included standalone payload has
  a valid Microsoft Authenticode signature. The manual offline recovery steps above match
  Microsoft's supported x64 download and installation path. The automated first-install
  exercise on Windows without an installed runtime is a separate evidence item.

Local artifacts, including the installer, its checksum manifest, synthetic PDFs and reports,
are under `E:\PDFNeko-Dev`. The delivery installer, checksum and notices are in
`artifacts\windows-beta-9cf4bf4` under that root. Installed app reports and the independent
PDF.js output are in `artifacts\native-validation`, with resource measurements in
`benchmarks`. The npm high-severity audit and the Rust vulnerability audit passed. The
remaining notices were reviewed in [dependencies](DEPENDENCIES.md).
