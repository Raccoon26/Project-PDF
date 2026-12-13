# DEV-15 validation

The baseline is DEV-14 Main `67cbeaf1331ffae9332b2fb735ee7964201f2fa3` from PR #38.
See the [development request](dev/DEV-15_REQUEST.md) and
[measurements](DEV_15_BENCHMARK.md).

## Verified checkpoints

- Frozen pnpm install reused the local store. Production builds emitted
  the static Japanese, English and Korean routes with the existing CSP.
- The first PDF-byte integration and browser runs checked lossless stream
  compression, identical Poppler images, protected source rejection, actual
  lossy XObject dimensions, exact form values, matched text and links, target
  success and miss, local download and ZIP, and the hidden form design toggle.
- A packaged-assets debug Tauri build ran on Windows 10 Pro x64, build
  19045, with WebView2 158.0.4370.61 and no development server.
  The runtime used a local-only proxy. Native open and Save As worked,
  QPDF parsed the compressed file, Poppler found the OCR text, and PDF.js
  found the existing widget appearance. PDFNeko reopened the result and the
  field retained its value. Input was 4,804,166 bytes and output 41,126 bytes.
  Application page errors and external requests were both zero.
- The native form was edited and saved again. The resulting value was read
  from the saved PDF by PDF.js. Chrome PDFium independently reopened,
  modified and saved the original interactive field. Edge rendered the
  original text, image and field; Edge form saving was outside this probe.
- Browser evidence covers Japanese, English and Korean controls and six
  viewports from 390 × 844 to 1920 × 1080. The cancellation harness holds
  one real worker request and checks termination, then performs a real
  retry and checks that a malformed PDF does not affect other outputs.
  The focused run passed all five browser workflows and all seven
  compression integration tests. The control table links 30 interaction
  and input IDs to execution, with four additional read-only output IDs.
- The first full run exposed a Web type error under Astro's exact optional
  prop checking. A subsequent run exposed early hidden-input test access
  before Astro/React hydration and an exact workspace menu expectation that
  needed to include the new compression entry. The related tests retain
  their time and option-order assertions.
- Push Foundation passed on the initial delivery commit. PR Foundation
  showed a related intake race in the existing malformed-PDF viewer test.
  Three controlled delayed-hydration runs confirmed that a programmatic file
  entered into the disabled SSR input misses the React handler. The
  malformed-PDF test now uses the enabled visible picker for every fixture.
  It retains the same alert, empty canvas and embedded-action assertions.
  The two focused viewer checks passed five times each without retries,
  and the full local 504-test gate passed again after the change.
  [Initial PR Foundation run](https://github.com/Raccoon26/Project-PDF/actions/runs/49128382139).
- Real PDF inputs included a retained Office fixture, existing editable
  CJK forms, a linearized color PDF, and generated grayscale and 1-bit
  scans. The Adobe fixture had an encryption dictionary and existing
  restrictions. The compression workflow kept it protected.
- The initial npm audit found six moderate issues and one low issue, with
  zero high or critical issues. The direct pako declaration pins the existing
  MIT-licensed version from PDF-lib. Cargo audit reported the seven
  existing tracked warnings and found no vulnerability failure.

## Final checks and evidence

`pnpm check:all` passed formatting, lint, typechecking, both production
builds, 343 TypeScript, 18 Rust and 143 Browser E2E tests. All 492 original
tests remain in scope. The seven PDF integration cases and five browser
workflows add twelve tests. The scoped Windows debug build and real
WebView2 workflow passed separately. The delivery PR tracks the exact-head
Push Foundation, PR Foundation and PR Windows packaging results, along
with the applicable Main rules and post-merge checks.

Use the Windows project-scoped environment and installed QPDF/Poppler.
Run `pnpm check:all` and `pnpm audit:deps`. The local logs are kept under
`.dev/logs/dev15-*`. Run the Windows build with bundled assets and no
development URL, then run `node tests/native/windows_compression.mjs` with
`PDFNEKO_NATIVE_EXE` set to the executable inside the checkout.
The native runner records compression, offline network and PDF evidence
in `.dev/test-output/windows-compression`.

Physical low-memory hardware, a manual screen reader, standalone Acrobat
Reader, and advanced image codecs remain compatibility areas. Signed
or encrypted PDF rewriting remains unavailable. WebView2 tests used the
installed runtime, without a new installer or public release.

## Post-merge HiDPI recovery

A 683 × 384 browser probe with 2× device scale, touch, forced colors and
reduced motion exposed a compression preview whose visible size used the
render bitmap dimensions. The preview now sizes the canvas from the page's
CSS geometry at the requested zoom while PDF.js retains the scaled raster.
The regression compares original and compressed preview geometry, measures
the backing pixel density, zooms with touch and checks document overflow.
The separate probe measured a 565.375 CSS-pixel canvas backed by 1,130
raster pixels at 100% zoom. The Korean workspace stayed within the
683 CSS-pixel window and made zero external requests.

The follow-up passed `pnpm check:all` with 343 TypeScript, 18 Rust and 144
Browser E2E tests. The native Windows build also passed the offline
compression, Save As, reopen and form re-save workflow on the updated UI.
The original DEV-15 merge passed both
[Main Foundation](https://github.com/Raccoon26/Project-PDF/actions/runs/49131054052)
and [Main Windows packaging](https://github.com/Raccoon26/Project-PDF/actions/runs/49131054018).
