# DEV-12B validation

Baseline is merged DEV-12A at `5e845239ac560ab50e5c68248403ef87a6394e95`.
Local and remote Main matched and the checkout was clean before creating
`dev/dev-12b-ui-completion`.

See the [audit](design/DEV_12B_UI_AUDIT.md),
[control work](design/DEV_12B_CONTROL_COVERAGE.md),
[visual comparison](design/DEV_12B_VISUAL_COMPARISON.md) and
[benchmark](DEV_12B_BENCHMARK.md).

The first browser pass found the selector reverted to the larger layout
in the open PDF-to-images workspace. Fixing the responsive condition
preserved the compact selector across both document modes. The following
20 targeted cases passed, including the dirty-workspace cancellation,
localized page actions, pending dock resize, IME and direct shortcut behavior.
The later locale audit also exercises duplicate, confirmed and canceled delete,
move, image insertion and preview navigation.

Windows development uses existing project-scoped tools and caches in
`E:\Project-PDF\.dev`. Start size was 28,206,665,620 logical bytes, with
zero VM bytes. The baseline copy contains only the built Web assets for
comparison. No external packages were added.

## Local gate and Windows

Frozen Install and `pnpm check:all` passed. The gate includes Format, Lint,
Typecheck, 313 TypeScript, 18 Rust and 129 Browser E2E tests, and both
production frontend builds. Native Windows 10 Pro x64 WebView2 was tested
with the bundled Tauri executable and synthetic local input. The 150% host
scale and simulated 100%, 125%, 150% and 200% scale factors were recorded.

The native flows include open, search, navigation and zoom, Undo, crop, native
Merge/Split, image conversion, signature pad and library, CJK, guarded Save As,
reopen and document cleanup. The qpdf, Poppler and PDF.js checks cover the
applicable saved PDFs. Certified output protection remained enforced. The
browser and native captures observed zero external requests. Production PDF
processing boundaries, dependencies, CSP and native permissions are unchanged.

The npm audit reported six moderate and one low advisory. RustSec reported
the existing seven warnings. Manual screen reader, physical touch and stylus,
actual 4 GB and 8 GB hosts and the GPU display pipeline remain unverified.

The final local logs are `.dev/logs/dev12b-delivery-check-all.log`,
`.dev/logs/dev12b-delivery-native-build.log`,
`.dev/logs/dev12b-delivery-native-scale.log`, and the individual RustSec and
npm audit logs. The delivery PR records exact-head hosted and Main checks.
