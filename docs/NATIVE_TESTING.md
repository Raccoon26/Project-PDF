# Opt-in Linux native integration

Build actual bundled assets first:

```sh
pnpm fixtures:generate
pnpm --filter @pdf/desktop tauri build --debug --no-bundle --ci
```

Prerequisites: working GTK/WebKitGTK installation, Xvfb or a graphical session, Python 3,
xdotool, qpdf, tauri-driver 2.1.0 and matching WebKitWebDriver. Tests operate on synthetic
fixtures and temporary directories only. No test-only IPC or app security override is added.

Start Xvfb (for example `Xvfb :100 -screen 0 1280x900x24 -nolisten tcp`) and set `DISPLAY=:100`.
Start `tauri-driver --native-driver /path/to/WebKitWebDriver`; then run one suite:

```sh
PDFNEKO_DIRECT_WEBKIT=1 python3 tests/native/viewer.py
# Stop and wait for the driver before starting a fresh driver for the next suite.
PDFNEKO_DIRECT_WEBKIT=1 python3 tests/native/page_management.py
```

`PDFNEKO_DIRECT_WEBKIT=1` talks directly to the driver's Linux WebKit backend on loopback
port 4445 (set `TAURI_WEBVIEW_AUTOMATION=true` when starting the backend directly) using the same `webkitgtk:browserOptions` binary capability translation as
Tauri's driver. The default uses the usual tauri-driver proxy on 4444. On this runner the
proxy intermittently reset connections during polling; the native application remained
alive and direct WebKit transport completed all assertions. A persistent HTTP client also
stalled, so it is not used. No assertion is retried or disabled to hide an application error.
Do not wrap WebKitWebDriver in a shell that fails to forward signals: it can leave the
backend alive and cause an occupied port when the next driver starts.

For an **offline** claim, run Xvfb, driver, tests and app together in a network namespace
with loopback enabled and no external route. The JSON reports include `/proc/net/route`;
an ordinary online run alone is not offline evidence. This cloud run used `bwrap --unshare-net`
with loopback enabled, read-only system mounts and writable workspace/temp directories.
User-space WebKit packages needed a read-only helper-path overlay and the injected-bundle/
GSettings paths from `/workspace/.toolchains/sysroot`; standard system installs do not.
Cloud-specific tested harness: `/workspace/.cache/dev02-offline-run.sh` (not a repository file).
That helper is retained setup state, not a running service; processes must restart.

Foundation CI runs the existing text and graphic suites against the rebuilt Linux desktop.
The Ubuntu runner provides WebKitWebDriver, Xvfb, D-Bus, the dialog driver, QPDF and Poppler.
After generating the synthetic fixtures, the job starts the GUI and driver as the runner user
inside a loopback-only network namespace. Its logs record the extraction checks and route table.
The graphic suite verifies that the enabled Add image button receives pointer hit testing
before using WebDriver to open the real GTK file dialog.

Outputs: ignored `test-results/native-{viewer,page-management}.json`. Save reviewed aggregates
before other Playwright runs clear `test-results/`. DEV-02 evidence is retained in
`docs/validation/dev-02-native-{viewer,pages}.json`. Viewer suite checks ten flows including
password retry; page suite checks sixteen flows including native Save As, qpdf output checks,
exact page order/dimensions/rotation, original protection and OS close cancellation.

Linux GUI validation is real, but physical native file drag/drop, Windows/macOS GUI,
installers/signing, unusual filesystems and crash/power-loss recovery remain release checks.

## DEV-03 composition

Run `python3 tests/native/composition.py` with the same bundled native executable/driver prerequisites.
The actual GTK multiple picker selects two generated PDFs, the UI changes order, native Save As writes
Merge output, qpdf/reopen validates it, then Split uses a folder chooser and validates every output.
Collision/cancel cases leave existing files unchanged; ungranted batch writes fail and staging cleans up.
The GTK folder harness exits Recent mode with Alt+Home before entering a location and confirming Open;
that is an automation navigation detail, not a product filesystem bypass.

Reviewed route/check evidence lives in `validation/dev-03-native-{viewer,pages,composition}.json`.
Current cloud runner: `/workspace/.cache/dev03-offline-all.sh` starts fresh drivers for all three suites.
Its network namespace has loopback only; no Internet route. A new snapshot must recreate processes.

## DEV-04 geometry and current cloud harness

Run `PDFNEKO_DIRECT_WEBKIT=1 python3 tests/native/geometry.py` against a fresh backend and bundled
executable. It exercises Crop with nonzero origins/UserUnit, Resize, Blank, Undo/Redo, native chooser/
Save As/cancel, qpdf/exact boxes, output reopen, original protection, dirty close and canvas/temp cleanup.
Reports for all four current suites are retained in `validation/dev-04-native-*.json`.

The tested snapshot helper is `/workspace/.toolchains/dev04-offline.sh viewer page_management composition geometry`.
It launches a separate loopback-only bwrap network namespace, temporary library-path overlay, Xvfb,
D-Bus and one WebKitWebDriver per suite. No application sandbox/permissions are disabled. If the outer
cloud sandbox disallows namespace creation, the runner must allow this isolated local test command.
Prerequisites additionally include xvfb, xdotool and webkit2gtk-driver (Debian signed packages).
Retained scripts are setup state; no process survives snapshot restoration. Missing WebKit helper mount
and the direct backend automation flag were diagnosed during setup; the successful run has no routes.
