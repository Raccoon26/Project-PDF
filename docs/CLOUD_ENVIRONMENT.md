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
privacy/preview text. For native desktop development a usable GUI/WebView session is also needed.
Use existing checkout; no Git worktree unless explicitly requested.

If this toolchain directory is absent in a different environment, use README prerequisites or the
saved environment installation configuration. Do not claim snapshot restoration without testing it.
