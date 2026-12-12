# DEV-12 validation

The branch starts at `47f0cccd573adecf17bbed31eeacfb9eef3e4751` (DEV-11, PR #33).
Local and remote Main matched before development. The checkout began clean.

## Executed checks

- The final `pnpm check:all` passed formatting, lint, type checking, both
  production frontend builds and all 444 tests (311 TypeScript, 18 Rust and
  115 browser). See `.dev/logs/dev12-delivery-check-all.log`. The delivery PR
  records exact-head hosted checks and the two post-merge workflows.
- The focused integration suite verified actual RSA/SHA-256 and SHA-384
  detached CMS, altered covered bytes, malformed CMS and invalid coverage,
  unsupported format, two signed revisions, DocMDP/FieldMDP, and rewrite
  protection. The same suite checks standard visual ink, image and Unicode
  output plus managed reopen and deletion.
- The two focused browser workflows saved visual marks, exercised explicit
  library save/reuse/delete and reopened a real certified PDF without enabling
  edits. qpdf, Poppler and PDF.js checked the visual output. All six existing
  workspace size and drop tests in the focused run passed.
- The frozen install with the scoped E-drive store passed. npm high-severity
  audit passed with six moderate and one low advisory.
- RustSec reported seven previously tracked warnings and no vulnerability
  error across 435 locked crates. The existing audit tool was reused on E.
- The signature and viewer field benchmarks passed. The 1,000-page synthetic
  case reused one stamp and alpha mask and saved in about 3.04 seconds.
  The larger signed sample and both incremental revisions were inspected.
  See [measurements and limits](DEV_12_BENCHMARK.md).
- The final Windows WebView2 build ran with its packaged assets. Native
  PDF and image pickers, drawing, opt-in library save and deletion, stamps, CJK
  text, shared Undo/Redo, Save As and reopen passed with zero external requests.
  qpdf, Poppler and PDF.js verified the output. The same app read the certified
  fixture, confirmed the covered bytes and kept Save As unavailable. JA/EN/KO
  and canvas release passed. See `.dev/logs/dev12-exact-native.log` and
  `.dev/test-output/dev12-native/1797077595580`.
- Edge 158.0.4370.61 and Chromium 153.0.8010.12 rendered the offline native
  output, including ink, stamp transparency and CJK text. A separate viewer
  run rendered the existing public Word- and PowerPoint-authored Adobe PDF
  samples, a Cairo PDF and a synthetic image-only scan with zero external
  document requests. These samples do not establish a result for the earlier
  user-reported PDF.

The original user-reported PDF is unavailable. Physical stylus, standalone
Acrobat, manual screen reader and other Desktop platforms remain unverified.

At start the project used 23,680,392,573 logical bytes and zero VM bytes. After
the dependency relink and local builds it measured 27,266,792,309 bytes.
The scoped setup keeps controllable work under the E-drive checkout. The
previously blocked DEV-10 scratch build remains preserved pending allowed
cleanup. There is no new release in the DEV-12 delivery.
