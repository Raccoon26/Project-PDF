# BETA-04 development storage

All new controlled data is scoped to `E:\Project-PDF` and its ignored `.dev`
directory. The existing external tool executables were reused in place.
Windows registry, installation and Defender event records are OS-managed.

## Starting inventory

The DEV-24 final checkpoint was 25.41 GB logical and 23.66 GB after internal
hardlink deduplication. The new detailed measurement, taken during the initial
quality gate before packaging, was 25,505,387,452 logical bytes,
23,690,597,301 unique logical bytes and 23,715,042,835 filesystem-reported
bytes excluding allocation slack. The Git-tracked inventory was 64,758,647
bytes. VM storage within the checkout was zero. The exact inventory is in
`.dev/logs/beta04-storage-start.json`.

Major categories, logical bytes:

| Category                         |         Bytes |
| -------------------------------- | ------------: |
| Rust build/incremental           | 7,511,145,657 |
| Downloads (including quarantine) | 5,148,839,599 |
| pnpm store                       | 2,291,783,326 |
| Historical comparison builds     | 2,179,023,301 |
| Temporary data                   | 1,903,242,965 |
| Node dependencies                | 1,102,210,784 |
| Turbo cache                      | 1,053,178,561 |
| Verified installers              | 1,049,666,446 |
| Rust toolchains                  |   616,174,074 |
| Cargo registry                   |   451,359,003 |
| Test PDFs                        |   444,615,985 |
| WebView2 profiles                |   442,119,863 |

## Read-only external inventory

`.dev/logs/beta04-external-storage-readonly.json` contains a path inventory,
largest files, folder totals and reparse-point exclusions. No external file
was moved, deleted or written by the inventory. The prior external figures
are confirmed within ordinary filesystem variance. No `.git` directories
were encountered in the scanned regular directories. This does not certify
the contents of reparse points or virtual disks.

| External path                     |  Logical bytes | Current use / classification                                                                 |
| --------------------------------- | -------------: | -------------------------------------------------------------------------------------------- |
| `E:\PDFNeko-Dev`                  | 63,108,692,483 | Legacy development data (five reparse points skipped)                                        |
| `E:\PDFNeko-Dev\artifacts`        | 49,372,804,099 | Previous installations, VM disks, validation programs and evidence                           |
| `E:\PDFNeko-Dev\downloads`        | 10,348,389,023 | Legacy Windows media and incomplete download probes                                          |
| `E:\PDFNeko-Dev\playwright`       |    917,693,029 | Existing Chromium/Headless Shell actively reused; other browser versions retained            |
| `E:\PDFNeko-Dev\cache`            |    625,312,524 | Legacy pnpm tool cache                                                                       |
| `E:\PDFNeko-Dev\rustup-home`      |    616,174,074 | Legacy Rust toolchain; checkout has its own scoped toolchain                                 |
| `E:\PDFNeko-Dev\cargo-target`     |    597,761,263 | Legacy Tauri build outputs                                                                   |
| `E:\PDFNeko-Dev\temp`             |    334,982,332 | Legacy temporary outputs; ownership and recoverability need review                           |
| `E:\PDFNeko-Dev\browser-profiles` |    241,672,611 | Legacy browser state and QA evidence                                                         |
| `E:\.pnpm-store\v11`              |    258,284,857 | Legacy shared store (two reparse points skipped); current installs use scoped checkout store |

The QPDF, Poppler, cargo-audit and Playwright programs under the external
legacy artifacts or browser directories are actively reused. Existing
native-validation files could contain irreplaceable evidence or user data.
Public release installers and the earlier verified QA evidence are protected.
No active QEMU, VirtualBox or VMware process was observed at inventory time.

### Candidates for subsequent owner-approved cleanup

These are exact logical file sizes, not estimates of physical bytes freed.
The VM files may be sparse and may have overlay/backing dependencies. The
contents of VM disks and profiles were not opened. Confirm owner approval,
VM chain and evidence preservation before deletion. A missing VM image might
require a full reinstall and cannot be recovered from Git. No external
cleanup is authorized during BETA-04.

| Exact path                                                                                |         Bytes | Risk and possible recovery                                                                           |
| ----------------------------------------------------------------------------------------- | ------------: | ---------------------------------------------------------------------------------------------------- |
| `E:\PDFNeko-Dev\artifacts\beta02\ltsc-offline-4096\qa-diagnostics\guest-readonly.vhdx`    | 9,470,738,432 | Diagnostic disk/export; preserve relevant evidence, verify no unique data; recreation requires guest |
| `E:\PDFNeko-Dev\artifacts\beta02\ltsc-base\clean-ltsc.qcow2`                              | 9,030,860,800 | Base VM; dependent overlays must be checked; retain if future LTSC QA requires it                    |
| `E:\PDFNeko-Dev\artifacts\windows-beta-clean-test\qa.qcow2`                               | 9,004,449,792 | Historical VM, possible evidence; rebuild only from lawful installation media                        |
| `E:\PDFNeko-Dev\artifacts\windows-beta-clean-test\qa-audit-fresh.qcow2`                   | 8,455,651,328 | Historical guest state; verify chain and evidence                                                    |
| `E:\PDFNeko-Dev\artifacts\windows-beta-clean-test\qa-audit-package-overlay.qcow2`         | 4,194,893,824 | Overlay, verify backing image and guest state                                                        |
| `E:\PDFNeko-Dev\downloads\windows-beta-clean-test\Windows10-LTSC-2021-Evaluation-x64.iso` | 4,898,582,528 | May be required to reproduce guest; source/license and replacement availability must be confirmed    |
| `E:\PDFNeko-Dev\downloads\beta02\win11-iot-initial-download.part`                         | 3,272,155,136 | Incomplete download, cannot serve as verified installer; redownload only if required                 |
| `E:\PDFNeko-Dev\downloads\beta02\win11-iot-ranges`                                        | 1,787,890,811 | Partial download probes, retain integrity records; reproducible only while lawful upstream available |
| `E:\PDFNeko-Dev\artifacts\beta02\ltsc-activation-visible\probe-visible.qcow2`             |   794,951,680 | Guest overlay; possible evidence                                                                     |
| `E:\PDFNeko-Dev\artifacts\beta02\ltsc-activation-probe\probe.qcow2`                       |   559,611,904 | Guest overlay; possible evidence                                                                     |
| `E:\PDFNeko-Dev\artifacts\windows-beta-clean-test\qa-final-installer-overlay.qcow2`       |   471,138,304 | Guest overlay; possible evidence                                                                     |
| `E:\PDFNeko-Dev\artifacts\beta02\ltsc-offline-4096\scratch.qcow2`                         |   373,751,808 | Scratch overlay; verify backing chain and evidence                                                   |

No prior source checkout was confirmed in these regular files. The legacy
MSYS2 environment alone occupies 3,188,923,797 logical bytes. Removing it
would require reviewing tool dependencies. The 15 GB ordinary-data target
continues to apply to the checkout. Protected quarantine, reusable caches and
unique acceptance evidence limit safe reductions.

## Actual cleanup and final inventory

The prior DEV-24 validated QA setup, all public-release installers, source
and Git history, existing quarantine, current Rust cache, matching reference
archive and unique evidence are preserved. Fourteen older Turbo archive
sets containing only generated Web/Desktop build outputs and generated
build metadata passed the idle, path and reparse checks. The 42 files were
removed, recovering 506,799,527 logical bytes with a 506,863,616-byte
free-space increase at cleanup time. The documented completed-session
prune removed a separate 6,256,811-byte old, idle, completed run and
recovered 6,324,224 free bytes. Total actual logical removal was thus
513,056,338 bytes (513,187,840 observed free bytes during the deletions).
The Web/Desktop production builds passed after both cleanup operations.

The current 22 closed synthetic browser/WebView2 profiles and the restored
comparison-build directory were checked for reparse points and active
process command lines. Their total was 590,977,207 bytes. The attempted
normal PowerShell recursive removal was blocked by the execution policy
before execution. The directories remain intact. Exact paths, sizes and
reasons are recorded in `.dev/logs/beta04-profile-cleanup-preview.json` and
the rejection in `beta04-profile-cleanup-blocked.json`. This includes
327,291,592 bytes in the closed OCR soak profile and 82,370,330 bytes in
the reproducible DEV-24 restored Web build. An authorized PowerShell
session can revalidate each exact path, confirm no active process or
reparse points, retain the adjacent results and run `Remove-Item -LiteralPath
<verified-path> -Recurse -WhatIf` before actual cleanup. The comparison
archive and the soak's PDFs and results remain independently preserved.

| Measurement          | Initial detailed snapshot | Highest observed | Final detailed snapshot |
| -------------------- | ------------------------: | ---------------: | ----------------------: |
| Logical bytes        |            25,505,387,452 |   26,027,046,662 |          25,979,619,842 |
| Unique logical bytes |            23,690,597,301 |   24,276,473,610 |          24,229,046,790 |
| Free E: bytes        |         2,474,633,641,984 |                — |       2,474,036,609,024 |
| Git-tracked bytes    |                64,758,647 |                — |              64,804,616 |
| VM bytes             |                         0 |                0 |                       0 |

Initial inventory was taken during the initial foundation gate before the
substantial package build. The peak is the largest measured inventory,
not a continuous maximum. The final logical increase was 474,232,390 bytes
and unique logical increase was 538,449,489 bytes. Whole-volume free space
decreased by 597,032,960 bytes over these detailed snapshots. Other desktop
activity may contribute to the whole-volume change. The verified candidate,
test results and retained blocked profiles account for additional checkout
growth. The final inventory found 1,750,573,052 bytes of internal hardlink
duplication, 348,430,528 bytes of large generated duplication and zero
filesystem size errors.

Major final categories are Rust build/incremental 7,508,272,182 bytes,
downloads (including protected quarantine) 5,148,839,599, pnpm store
2,291,783,326, historical comparisons 2,179,023,301, temporary 2,098,444,659,
verified installers 1,388,165,215, Node dependencies 1,102,210,784, test
results 646,595,243, Rust toolchains 616,174,074, Turbo cache 546,379,926,
test PDFs 469,848,632 and Cargo registry 451,359,984. The 10–15 GB goal is
unmet. Even the protected downloads, Rust build cache, pnpm store, toolchains,
registry, Node dependencies and verified packages alone exceed 15 GB in
logical size. Reusable caches were retained to avoid unnecessary rebuilds
and downloads. No new VM or external installation media was created.

The scoped environment uses `.dev/temp/runs` for TEMP/TMP and browser
profiles, `.dev/cache/pnpm-store` for pnpm, `.dev/cache/npm` for npm,
`.dev/cache/cargo` and `.dev/cache/rustup` for Rust, `.dev/build/cargo` for
native build output, `.dev/cache/turbo` for Turbo and `.dev/test-output`,
`.dev/logs`, `.dev/benchmarks` and `.dev/artifacts` for validation and
candidate output. The pre-existing external Playwright executable and PDF
tools ran in place with project-scoped writable paths. No controlled
development data or tools were intentionally installed on C: or D:.
Windows registry, installer and Defender system records remain OS-managed.

Evidence: `beta04-storage-{start,pre-cleanup,final}.json`,
`beta04-disposable-turbo-preview.json`, `beta04-turbo-cleanup.json`,
`beta04-prune-result.json`, `beta04-prune-free-space.json` and
`beta04-post-final-prune-build.log` under `.dev/logs`.

On 2026-12-21, release publication reused the existing verified offline
installer and four adjacent metadata files from `.dev/artifacts/beta04/offline`.
Public download verification streamed bytes through SHA-256 in memory and
retained only the integrity logs inside `.dev/logs`. The approved installer
was preserved and the external legacy paths remained read-only.
