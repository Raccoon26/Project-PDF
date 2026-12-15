# DEV-18 development storage

The DEV-17 handoff inventory measured 23,026,226,858 logical bytes and
19,816,564,600 bytes excluding duplicate hardlinks. The scoped Windows
environment writes local caches, build outputs, temporary browser
profiles and evidence under the E-drive checkout. The comparison uses
only the two built frontend directories from the DEV-17 source, with
their hash and timestamp checkpoints. There is no separate VM.

The current cleanup resolved the 180 old Turbo entries beneath
`E:\Project-PDF\.dev\cache\turbo`. Their lengths and timestamps matched
the prior manifest. The checks rejected reparse points and confirmed
Turbo was idle. PowerShell previewed and removed exactly the 180 files,
totaling 1,616,488,815 logical bytes. The E-drive free-space reading
immediately increased by 1,616,740,352 bytes. The preview and measured
result are `.dev/logs/dev18-turbo-cleanup-preview.json` and
`.dev/logs/dev18-turbo-cleanup-result.json`.

Two previously blocked comparison and review directories also passed the
normal scoped cleanup. `.dev/build/dev14-dev13r-comparison` freed
55,569,092 bytes and `.dev/downloads/dev16-engine-review` freed 3,057,051
bytes. The DEV-13R delivery cache reference and recorded benchmarks
remain available. The QPDF review archive matched the current lockfile
integrity before removal. The separately recorded volume reading rose
88,088,576 bytes while other volume activity was present. See
`.dev/logs/dev18-compat-cache-cleanup.json` for each path and reading.

After the browser and native reader checks, QPDF and Poppler independently
verified the disposable 262,144,856-byte synthetic attachment fixture.
The test retained the generator, digest and measurements. The cleanup
validated the full path, checked for reparse points, obtained an exclusive
read handle and removed only that generated file. Immediately observed
free space increased by 262,148,096 bytes. See the
`.dev/logs/dev18-large-reader-cleanup.json` record. Total logical bytes
removed by these three cleanups were 1,937,259,814.

The two older DEV-15 WebView2 profiles lack a completed-session marker.
They stay outside the normal session cleanup candidates. Their absolute
paths and recorded sizes are in
`.dev/logs/dev15-profile-cleanup-blocked.json`. Review them in the file
manager after confirming the associated tests are closed and their
separately stored validation evidence is available.

The 5,060,020,224-byte Windows 11 IoT download stays in the recorded
checksum-mismatch quarantine under the existing preservation policy.
The recorded source, expected and observed digests and failed
verification are in the [Beta hardening record](WINDOWS_BETA_HARDENING.md).

The full inventory uses `python -B scripts/windows-storage-inventory.py`
from the scoped environment. Its output records logical, hardlink-adjusted
and filesystem-reported bytes, plus the top 50 files and folders. Report
the volume free-space readings immediately before and after a permitted
cleanup independently from other volume activity.

The closeout snapshot under `.dev/logs/dev18-storage-final.json` measured
22,193,619,177 logical bytes, 18,983,955,383 bytes after deduplicating
hardlinks and the same filesystem-reported size before cluster slack.
Git-tracked files totaled 52,535,511 bytes at the snapshot. VM storage
was zero. Excluding the separately preserved quarantine, ordinary
hardlink-adjusted storage was 13,923,935,159 bytes. The logged handoff
and closeout give point-in-time observations for this session.

| Major retained data                            | Logical size |      Hardlink-adjusted size |
| ---------------------------------------------- | -----------: | --------------------------: |
| Rust/Tauri build and incremental cache         |      4.95 GB |                     4.46 GB |
| Node workspace dependencies                    |      2.75 GB |                     2.25 GB |
| pnpm store                                     |      2.21 GB | 0.075 GB counted separately |
| Turbo                                          |      2.68 GB |                     2.68 GB |
| Downloads, including quarantine                |      5.07 GB |                     5.07 GB |
| Verified installers                            |     0.652 GB |                    0.652 GB |
| Previous and current comparison builds         |     0.416 GB |                    0.416 GB |
| Web and Desktop production frontends           |     0.135 GB |                    0.135 GB |
| Test PDFs, screenshots, reports and recordings |     0.494 GB |                    0.494 GB |

Development caches and all controllable outputs used the E-drive
checkout and installed tools were reused. The portable tooling and test
runs installed no new program or project data on C: or D:. Windows
managed logging and registration are separate from the inventory.
