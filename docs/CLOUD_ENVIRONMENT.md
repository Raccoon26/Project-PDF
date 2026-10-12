# Current cloud development environment

Normal local/CI setup is in README. This page records the onboarding machine's constraints,
not application runtime requirements. No secrets are required.

The cloud user cannot install system packages globally. Rust and verified Debian 13 development
packages were prepared outside the repository at `/workspace/.toolchains`. For this snapshot:

```sh
. /workspace/.toolchains/activate.sh
cd /workspace/Project-PDF
pnpm install --frozen-lockfile
pnpm check
pnpm check:rust
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium pnpm test:e2e
```

Activation sets writable pnpm/Astro caches, Rust toolchain homes, a local GTK/WebKit pkg-config
sysroot and linker library search paths. Four Cargo workers fit this machine's 5 CPUs / 33 GiB RAM.
These local paths are never required by project code or GitHub CI. The signed APT Release metadata
and package hashes remain verified; no TLS/signature bypass was used. No separate VPN was installed.

Installed files may persist in a cloud snapshot; live dev servers do not. Start only needed services
with `pnpm dev:web` or `pnpm dev:desktop-ui`. Verify a localized page responds and has the expected
privacy/read-only viewer text. Wait for the React island to hydrate before injecting a test File. For native desktop development a usable GUI/WebView session is also needed.
Use existing checkout; no Git worktree unless explicitly requested.

If this toolchain directory is absent in a different environment, use README prerequisites or the
saved environment installation configuration. Do not claim snapshot restoration without testing it.

DEV-01 was also tested in the real Linux native WebView with external networking disabled.
Optional native smoke prerequisites: Xvfb, xdotool, WebKitWebDriver and tauri-driver 2.1.0.
The user-space WebKit installation needs its helper executables visible at WebKitGTK's compiled
`/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1` path. This run used a read-only bubblewrap library-path
overlay (no system-file changes), and a separate network namespace with loopback only.
Inside it: start Xvfb and tauri-driver, then `python3 tests/native/viewer.py`. The script waits for
native chooser visibility/focus; a fixed startup sleep was insufficient on this cloud host.
This optional runtime setup is separate from ordinary CI/native compile prerequisites.

DEV-03 validators need Python 3 and qpdf. This snapshot exposes the verified sysroot qpdf through
`/workspace/.toolchains/bin/qpdf`, included by activation; ordinary system installs use PATH directly.
Do not omit the independent validation because a tool is missing from PATH.

DEV-05 adds test-only Pillow 12.3.0 in `/workspace/.toolchains/python`, exposed through activation's
PYTHONPATH. It independently decodes native saved images and generates synthetic ICC fixtures.
Installation/start instructions were saved to the environment configuration draft; this does not
claim publication or a fresh-machine restore. Current native five-suite offline execution passed.
