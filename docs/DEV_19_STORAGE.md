# DEV-19 Windows development storage

Controllable files stay in the E-drive checkout. The scoped PowerShell
environment uses `.dev/temp/runs` for temporary data, `.dev/cache` for npm,
pnpm, Cargo, rustup and browser caches, `.dev/build/cargo` for Rust targets,
and `.dev/test-output`, `.dev/logs` and `.dev/artifacts` for measured results.
The pnpm store resolves to `.dev/cache/pnpm-store/v11`. The run reused
existing validators, browser binaries, MSVC, Office and WebView2. Windows
manages application registration and operating-system logs separately.

The opening inventory measured 22,202,368,123 logical bytes,
18,992,704,329 bytes after checkout-internal hardlink deduplication, and
52,605,276 tracked bytes. E-drive free space was 2,493,939,081,216 bytes.
No new VM or ISO was created. Keep the existing 5,060,020,224-byte
checksum-mismatch download quarantined under `.dev/downloads/quarantine`.
Removal requires the user's separate approval.

The dry run validated six idle, superseded WebView2 test profiles under
`.dev/test-output/dev19-installed`, totaling 39,349,259 logical bytes.
Their paths, processes and reparse points were checked. The command runner
blocked recursive deletion under its execution policy, so those directories
remain. The preview and exact paths are in
`.dev/logs/dev19-profile-clean-preview.json`. An authorized PowerShell
session can replay the same scoped preview and delete only the verified
`webview2` subdirectories. Preserve the parent test results and source PDFs.

The three suite-owned NSIS probe binaries used to reproduce and correct
the installation recovery problem were removed after the final offline
setup passed the same installation checks. Their logical size was
93,588,183 bytes. The E-drive free space grew by 93,597,696 bytes around
that cleanup. The logs, manifests and exact offline candidate remain.

The pre-cleanup acceptance inventory reached 26,145,999,368 logical bytes
and 22,764,422,742 bytes after hardlink deduplication. The largest increases
were 1,903,838,689 bytes of reusable Windows Rust build data, 821,716,362
bytes of installer files and 616,174,074 bytes of checkout-local Rust
toolchains. Reusable caches, the existing official installers and the
final candidate remain. The delivery PR records the end inventory and
any further cleanup.
