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
VM chain and evidence preservation before deletion; a missing VM image might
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
MSYS2 environment alone occupies 3,188,923,797 logical bytes; removing it
would require reviewing tool dependencies. The 15 GB ordinary-data target
continues to apply to the checkout. Protected quarantine, reusable caches and
unique acceptance evidence limit safe reductions.
