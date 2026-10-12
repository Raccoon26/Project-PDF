# DEV-05 UI evidence

Real Chromium 154 screenshots at 1365 × 1000 CSS pixels, Linux, synthetic public fixtures.
`before-*` serves the retained DEV-04 production build (Turbo key `0346e84bc3bd5c16`,
base `15ff40d`); `after-*` serves the DEV-05 build. No source checkout was reset.
These are actual UI captures; the separate `../references/` files are user-supplied concepts.

- Home: explicit open/drop, restrained cat mark, shared blue/white controls and task navigation.
- Workspace: existing thumbnail/canvas/geometry controls retained, common colors and focus targets.
- Merge: source order, content preview and output/save columns collapse on narrow windows.
- Images: ordered source list, truthful page layout and contextual options/save.
- Desktop shell: shared frontend in Chromium, **not Windows GUI evidence**. Actual Tauri/Linux
  offline execution is recorded separately; actual Windows/WebView2/physical HiDPI is unverified.

Intentional reference differences: only implemented tools are clickable; geometry uses accessible
modal controls rather than an always-open inspector; there is no fake OS chrome or empty fixed ad
banner. NullAdProvider keeps the separate bottom slot hidden. No ad SDK, decorative animation or
promotional overlays were added. The generic synthetic fixture content is not product copy.

Localized 390px screenshots are produced by `tests/e2e/design.spec.ts`; keyboard, no horizontal
page overflow, actual previews and no external document requests are asserted for JA/EN/KO.
