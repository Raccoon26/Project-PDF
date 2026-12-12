# DEV-11 validation

Status **local acceptance passed** on `dev/dev-11-watermarks-page-numbers` from
`f4995fab078373c6031f344260c5084ea19365ba` (DEV-10, PR #32).

The frozen install and `pnpm check:all` passed. The full gate covered format,
lint, typechecking, 307 TypeScript tests, Web and Desktop frontend builds,
Rust format, Clippy, 18 Rust tests and 111 browser E2E tests. No test failed
in the final run. The two browser benchmark workloads passed separately.

The first hosted attempt exposed timing races. A canvas could be invalidated
between the test's readiness check and the pixel read, and the password test
could select a file before hydration completed. The checks now read the live
canvas atomically and follow the enabled file control. A browser download now
acknowledges initiation before the delayed URL release. The new regression
checks that initiation resolves while the URL is still available to the browser.
The original output and status assertions and CI flaky-test gate are retained.

## PDF and Web verification

The byte-level integration tests check Unicode, shared fonts and images,
CropBox, rotation, UserUnit, links, form values, foreign artifacts, exact
original stream bytes and group removal. They also check printed marks through
Merge and Split and reject a stored image descriptor with dimensions that
disagree with the embedded source bytes.

The focused Web workflow applies all four kinds of decorations, cancels and
commits a draft by keyboard, moves a draft by touch at 390 CSS pixels and
2× pixel ratio, tests Japanese/Korean text and guarded IME handling, and
switches between decoration and navigation panels. The downloaded file passes
qpdf and Poppler rendering and PDF.js text checks. The source comparison in
the reopened PDF removes the managed preview marks while preserving the
original page text. Old edit gates continue to allow read-only viewing.

## Windows and independent readers

Windows 10 Pro x64 build 19045 ran the Tauri debug app using embedded
production assets, with no installer. Native pickers opened a synthetic
100-page PDF and a two-page Cairo PDF, imported a transparent PNG and saved
the mixed output. Undo/Redo, local Save As, reopen, JA/EN/KO labels and canvas
release passed. The WebView2 proxy blocked outbound traffic and the harness
observed zero external requests and zero app errors. Local evidence is under
`.dev/test-output/dev11-native` and `.dev/test-output/dev11-native-cairo`.

qpdf 12.4.2, Poppler 26.09.0 and PDF.js verified the native output. Visual
checks in Edge 158.0.4370.61 and Chromium 153.0.8010.12 showed the same
transparent image, rotated CJK watermark and running header. Poppler's full-page
render also showed both footer positions and matched the final build's PNG
byte-for-byte. The independent readers and app were used offline with local files.

The Web viewer also rendered four alternate local inputs with no external
requests, including two real tagged Adobe PDF Library outputs authored in Word
and PowerPoint, a Cairo file and an image-only synthetic scan. The public
documents were downloaded to `.dev` for local verification and excluded from
Git. The original user-reported file remains unavailable.
[Adobe Word-produced FAQ](https://opensource.adobe.com/dc-acrobat-sdk-docs/pdflsdk/pdflfaq.pdf) ·
[Microsoft PowerPoint-produced Quick Start](https://download.microsoft.com/download/1/2/6/1269C192-F79E-4918-B737-D828E0522349/Word%20QS.pdf)

Acrobat Reader was unavailable. Manual screen-reader testing, physical stylus
testing and native tests on other operating systems remain unrun. Decoration
controls and limited labels are covered by automated keyboard and locale checks.

## Security, resources and delivery

No changes to CSP, Tauri capabilities, dependency locks or network permissions.
See [dependency findings and mitigation scope](DEPENDENCIES.md) and
[real workload measurements](DEV_11_BENCHMARK.md). The package license inventory
and audit logs are stored in `.dev/logs`.

At start the project used 22,991,333,734 logical bytes. It measured
22,817,945,467 at a build checkpoint and 23,297,660,957 at the largest recorded
checkpoint. After the local acceptance gate it used 23,285,607,878 bytes,
including 22,491,138,668 bytes in `.dev` and zero VM bytes. All new controllable
Windows data uses the scoped E-drive checkout setup. Existing linked pnpm
dependencies were reused. No new tool was installed on C: or D:. Windows owns
its system logs and registration.

The idle `.dev/build/dev10-smoke-web` directory measured 54,907,869 bytes and
had no reparse points. The command runner rejected removal under its execution
policy. The documented cleanup dry run did not remove it. Both Beta releases
remain in place. Exact-head hosted CI and the applicable GitHub rules determine
delivery after the local gate.
