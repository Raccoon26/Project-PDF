# DEV-12A validation

Base `ddcbcc220a342ea9359df569c2affec649dedf6e` is merged DEV-12 (PR #34).
The working tree began clean on the base. The dedicated branch is
`dev/dev-12a-global-ui-ux`.

See the [interface audit](design/DEV_12A_UI_AUDIT.md),
[control coverage](design/DEV_12A_CONTROL_COVERAGE.md) and
[benchmark](DEV_12A_BENCHMARK.md).

Frozen install passed. The initial layout suite identified a viewport height
regression while toolbar overflow was being removed. Moving app navigation
into the header, placing advanced view controls in a disclosure and limiting
compact chrome recovered space. The existing viewport assertions remain.

The exact `pnpm check:all` passed Format, Lint and Typecheck, Web and Desktop
production builds, and 452 tests (313 TypeScript, 18 Rust and 121 Browser)
with zero failures. The two performance suites passed separately.
See `.dev/logs/dev12a-capture-check-all.log` and
`.dev/logs/dev12a-anchor-pdf-benchmarks.log`.

## Windows and independent PDF checks

The native Debug Tauri executable ran with bundled assets and the installed
Windows 10 Pro x64 WebView2 runtime. The host reported 150% scale. CDP exercised
100%, 125%, 150% and 200% logical scale factors without changing OS settings.
The 1093 × 614 and 911 × 512 layouts kept about 342 and 267 CSS px for the PDF.
The 683 × 384 simulated window kept the viewport inside the window.

Native workflows exercised file selection, search, page navigation, fit,
rotation and Undo, crop dialog, document navigation, merge and split, image
conversion, BETA-02 image insertion, all five standard annotation appearances,
Unicode marks, signature library, native Save As and reopen. The Merge and Split
outputs had 13 and 2 pages. The conversion produced a one-page PDF and a PNG.
qpdf, Poppler and PDF.js independently checked the applicable outputs. The
certified fixture stayed readable and protected. EN/JA/KO and canvas release
were verified. Native WebView2 traces recorded zero external requests.
The native reopen probe waits for the chosen filename and available signature
controls before opening the panel. The final native build also passed the
zoom anchor and localized Undo-label checks. See
`.dev/logs/dev12a-rail-native.log` and `.dev/logs/dev12a-exact-native-edit.log`.

Physical touch or stylus hardware, a manual screen reader, changing OS scale
by hand, the hardware GPU pipeline, and physical 4 GB or 8 GB machines remain
unverified. The browser tests exercised touch emulation, keyboard, localized
controls, Reduced Motion and Forced Colors.

## Security and storage

The npm audit had six moderate and one low advisory, with zero high or
critical. RustSec returned the existing seven warnings and no vulnerability
errors. Production dependencies, CSP, allowed origins and native permissions
are unchanged. The browser audit observed zero external requests in its
synthetic workflow captures.

Controlled data stays under the E-drive checkout. The startup measurement was
27,442,502,354 logical bytes. The highest sampled pre-delivery measurement was
28,466,583,040 bytes and VM usage was zero. The cached baseline was restored
only for comparison. Its 55,645,184-byte decompressed temporary tar was removed
after extraction and verification. The compressed cache and original captures
remain. No new project tool or controllable project output was placed on C or D.

The delivery PR records the exact-head Push and PR checks, GitHub rules and
both Main workflows. No public release accompanies this milestone.

The first hosted checks surfaced two layout-related races and a native UI
selection mismatch. The scroll anchor now retains the document end through
pending viewport changes. The text-selection test waits for the measured
Fit Width geometry and the ready text layer before its precise pointer drag.
Icon-only commands retain their localized text in the DOM for native tooling.
The hosted narrow-layout capture also failed once on the Japanese home
screen. The test waits for hydration and font loading, then captures
the fixed viewport after a paint opportunity. The page overflow, keyboard,
preview and local-only assertions remain in place. The narrow-layout and
forced-colors cases passed 20 runs in five repetitions, followed by the full
local gate.
