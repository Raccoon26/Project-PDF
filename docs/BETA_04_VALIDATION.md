# BETA-04 integrated release validation

## Source and installer identity

Base Main `32b9517715c8e0806967c15abfa0e7c56066f91e` includes DEV-24
(PR #51). The candidate's product inputs were built from the clean
`7821d996508fe68944e40b37477972e68fa03701` checkpoint on
`dev/beta-04-release-preparation`. The app identifier, product name and
per-user installation policy remain compatible with Beta 3. The desktop
footer displays the Tauri manifest version in all three locales. Existing
OCR and PDF engines, model assets and protection gates were retained.

Package evidence is under `.dev/artifacts/beta04/offline`. The actual
offline NSIS candidate is `PDFNeko_0.1.0-beta.4_x64-setup.exe` (337,735,411
bytes, SHA-256
`7e75920e67381f7ba780e03da15ef65bd0c5fa00f1c842974e3f718041b2558f`).
The package is 7,234,870 bytes larger than published Beta 3. The checksum
list, notices, SBOM (285 components, including four OCR language models,
engine assets and CJK fonts), executable, runtime signature and manifest
were checked. WebView2's signed distribution was 295,136,992 bytes with
SHA-256 `6cc7c2c8b4b220aac1d593aa80b1bec425933cfc5c57f2a0156409fc13580e01`.
The PDFNeko installer is unsigned. No new public release or tag is made.

## Foundation and installation

Node 24.19.0, pnpm 11.19.0 and Rust 1.94.0 were used with the scoped
Windows development environment. Frozen install, format, lint, strict
TypeScript, Web/Desktop build, Rust format/clippy/check/test and the
production Browser E2E suite passed locally. `pnpm check:all` passed all
608 historical tests (388 TypeScript, 19 Rust, 201 Browser E2E) in
`.dev/logs/beta04-check-all.log`. The extended desktop version check had
an initial Node ESM JSON import-attribute error in the test harness. After
adding the standard `with { type: 'json' }` import attribute, all six
foundation E2E tests passed again in `beta04-foundation-version-retry.log`.
The new native evidence scripts are outside the 608 foundation count.

Actual setup tests ran on Windows 10 Pro 22H2 x64 build 19045, AMD Ryzen 7
4800H (16 logical processors), 39.87 GiB visible RAM, with the existing
WebView2 Evergreen Runtime 159.0.4402.55. New installation, cancellation, invalid destination
recovery, registration, application checksum, uninstall/reinstall and
preservation of a synthetic document passed. Installed application and
resources were 46,270,486 bytes. Local `/NS` prevented new shortcut files
on the system drive. Start-menu and desktop-shortcut checks are part of the
hosted Windows Packaging workflow. The local installation report is
`.dev/test-output/beta04-install/windows-beta-install.json`.

The exact published Beta 3 asset was checked against GitHub and its local
SHA-256, then installed and upgraded to Beta 4 in the same per-user
directory. Japanese language selection survived the upgrade. The new
localized version text was exercised in Japanese, Korean and English,
followed by offline open, close, relaunch and uninstall. The synthetic
user PDF's original digest was preserved. Evidence:
`.dev/test-output/windows-beta-upgrade/1797779698532/results.json`.

## Installed OCR and irreversible removal

The exact installed candidate passed the column, table, mixed Japanese and
English, and merged-cell workflows, with independent QPDF and Poppler
checks, real PDF.js search, native Save As and reopen, and byte-for-byte
equivalent Poppler page renderings. The table's uncorrected `ltem` OCR
value was retained in the evidence. The existing explicit correction
workflow set `Item`, and all 12 reviewed cells matched the fixture.
The three-input native batch saved two independent PDFs, isolated one
invalid PDF, and exercised cancellation and retry. Batch processing took
6.29 seconds. All four source PDFs remained unchanged.

Using the installed app, redaction removed the table cell `SECRET`, column
paragraph `Alpha evidence` and mixed-direction text `Archive notice 2026`.
QPDF checks passed and neighboring text remained extractable. An independent
script parsed every indirect stream, decoded the OCR font ToUnicode maps
and found the encoded phrases in all three source documents. It then
confirmed that none of the encoded phrases survived in the corresponding
redacted outputs and that each output had one `startxref` revision. The
source/output object proof is retained alongside the PDFs. No external
requests, JavaScript page errors or matching WebView2 profile processes
remained after the test exited. Evidence:
`.dev/test-output/windows-ocr-layout/1797779856259/report.json`,
`object-proof.json` and `.dev/logs/beta04-native-object-proof.log`.

The follow-up installed run verified the actual Windows clipboard for
row, column and complete safe TSV copy after explicit review, including
the blank cell. It repeated the entire layout, saved output and encoded-CID
redaction proof successfully. Evidence:
`.dev/test-output/windows-ocr-layout/1797782421762/report.json` and
`object-proof.json`. The native app tests launch the actual installed
binary in an isolated WebView2 profile with a deliberately unavailable
HTTP proxy, local IPC exceptions, disabled background networking and a
request-origin audit. The host's network and security settings remain
available to other applications.

## Installed long-duration OCR lifecycle

The exact installed Beta 4 executable ran for 1,869.36 seconds (31 minutes
9.36 seconds) in one WebView2 session. The 70 completed cycles comprised
14 each of columns, table, mixed Japanese/English, a 10-page English
range and a 100-page shadowed Japanese document. This represents 1,582
pages cumulatively across repeated documents. Every cycle wrote a
separate native Save As output, checked QPDF and Poppler extraction and
the original file digest, then closed the document. Every second cycle
also reopened the output (35 reopens). All 70 closes reached zero Workers,
canvases and tracked Blob URLs. App exit left zero matching profile
processes, zero external requests and zero JavaScript errors.

The 572 samples recorded aggregate Windows working set, private bytes,
CPU and handle counts for the native app and WebView2 process family,
plus the renderer's CDP heap and backing storage, Worker and DOM resources.
Per-worker WASM linear-memory usage is not separately exposed by this
CDP measurement. GPU-process private memory is not a VRAM measurement.

| Measurement (MiB unless noted) | Initial | Sampled peak | Final closed |
| ------------------------------ | ------: | -----------: | -----------: |
| Working set                    |   343.6 |      1,052.3 |        833.9 |
| Private bytes                  |   283.3 |        893.0 |        723.4 |
| Renderer JS heap               |    3.59 |        13.29 |        10.39 |
| Renderer backing storage       |    0.69 |         6.11 |         1.98 |
| Workers                        |       0 |            3 |            0 |
| Canvases                       |       0 |           10 |            0 |
| Tracked Blob URLs              |       0 |            0 |            0 |
| Aggregate handle count         |   2,989 |            — |        3,636 |

After approximately 17 minutes, closed working set remained in the
795.8–863.8 MiB range. Closed private bytes varied between 551.1 and
723.4 MiB. The process-type sample during the test showed the native app
working set increasing from 25.2 to 235.9 MiB while its private bytes
increased from 5.7 to 24.5 MiB. Renderer and GPU-process private memory
also increased during warm-up. This is evidence of elevated resident
memory and a later working-set plateau on this host. Physical low-memory
stability and the independent contribution of WASM and GPU allocations
remain open measurements. Resource counters alone cannot establish the
absence of every memory leak.

For the 14 shadowed Japanese 100-page cycles, OCR stage elapsed time
ranged from 73.83 to 124.68 seconds (mean 85.64 seconds). Native Save As
ranged from 1.59 to 3.26 seconds. The 10-page English range took
6.62–10.46 seconds and column/table/mixed cases took 0.93–5.00 seconds.
The sampling loop includes the PowerShell/CDP observation overhead.
A host CPU sample during the slower early cycles observed other active
browsers and applications consuming CPU concurrently. The last five
100-page cycles recovered to 73.83–78.11 seconds. This installed stress
workload differs from the matched isolated browser benchmark. Aggregate
CPU time increased by 1,767.78 seconds across the complete process family.

Evidence: `.dev/test-output/beta04-ocr-soak/1797779943083/report.json`,
`.dev/logs/beta04-soak-summary.json`, `beta04-soak-process-types.json` and
`beta04-soak-host-cpu.txt`.

## Security

`pnpm audit:deps` reported the prior 8 moderate and 1 low npm advisories,
with no high or critical advisories. Cargo audit scanned 435 dependencies
and reported the prior seven allowed warnings (unmaintained, target-specific
unsoundness and yanked versions). No dependency or OCR asset version was
changed. The Microsoft Defender custom scan of the exact candidate completed
with real-time protection enabled, signature 1.467.87.0, zero matching
detections, and the same candidate digest (`beta04-defender-scan.json`).
Existing local-only, file grant, CSP, encryption/signature protection and
permanent-redaction gates passed their regression cases. After cleanup,
the 23 SBOM-listed deployed PDF/OCR assets were rehashed against the actual
Desktop build, and the final installer digest was rechecked. Evidence:
`.dev/logs/beta04-sbom-assets.json`.

## Installed product regression and business scans

The final candidate passed the existing installed editing, publishing,
document tools, security, redaction, forms, compression, annotations,
compatibility corpus, basic OCR, multilingual/preprocessing and searchable
OCR scripts. Native evidence is indexed in `.dev/logs/beta04-native-suite.json`
and individual `beta04-native-*.log` files. The tests generated and
independently checked saved PDFs, exercised native pickers, Save As, Undo/Redo,
cancel/retry, source preservation and native reopen. The compatibility corpus
rendered actual fictional Word, Excel and PowerPoint 2021 exports, scan,
annotation, PDF 2.0, layer and form fixtures. Tagged and hybrid XFA structures
retained their existing operation-specific protections. Invalid, corrupted
and truncated samples were rejected. The originally reported user PDF is
unavailable for a direct regression check.

The newly authored business-style corpus is separate from the DEV-24
development and holdout data. It contains fictional memos, contract,
invoice, Korean receipt, Japanese administrative notice, financial table,
two-column research paper, Japanese book, mixed-script document, low-resolution
Japanese invoice and a complex-grid table. Chromium printed the source
documents and Poppler rendered their scan images. The installed app processed
the resulting scan PDFs using fictional document content.
Two independent runs of these eleven scans produced the same accuracy scores.
All eleven saved files in both runs passed QPDF, retained the recognized
character multiset in Poppler and matched the original scan's rendered pixels.

| Business scan                   | Normalized character errors / reference characters | Exact detected cells |
| ------------------------------- | -------------------------------------------------: | -------------------: |
| Office memo                     |                                              0/130 |                    — |
| Service contract                |                                              0/150 |                    — |
| Invoice                         |                                               0/76 |                12/12 |
| Korean receipt                  |                                               3/48 |                 9/12 |
| Japanese administrative form    |                                               0/64 |                    — |
| Financial statement             |                                               0/82 |                12/12 |
| Two-column paper                |                                              0/177 |                    — |
| Japanese vertical book          |                                               0/37 |                    — |
| Mixed writing                   |                                              12/53 |                    — |
| Low-resolution Japanese invoice |                                              14/54 |                    — |
| Complex grid                    |                                              0/139 |                20/20 |
| Total                           |                                   29/1,010 (2.87%) |                53/56 |

The Korean receipt's three won signs were recognized as backslashes.
The 85-DPI Japanese invoice lost a company line and misrecognized monetary
characters and punctuation. The mixed-writing sample interleaved the two
Japanese columns and omitted characters. These are genuine recognition
limitations. The emitted layer reproduced the recognized text and maintained
the scan pixels. Users must review original amounts, dates, identifying
numbers, addresses and mixed direction text, regardless of confidence.
The scores describe this specific authored corpus. They cannot establish
accuracy for the full range of real-world business documents.

The additional two-page mixed scan/existing-text test initially failed its
fixture precondition: the marker was placed outside the page CropBox. The
second attempt placed it inside the CropBox, but pdf-lib's repeated-page
copy shared content arrays and exposed the marker on both pages. QPDF showed
the same indirect content references and Poppler confirmed the duplicated
marker. The fixture was corrected to use two independent page copy calls and
now asserts independent source-page extraction before initiating OCR. The
targeted run and the final full 12-case run both passed. The visible existing-text page was skipped, the
second scanned page was recognized, the saved copy retained the marker and
the source and both rendered pages remained identical. The prior two failed
harness logs and all successful corpus results are preserved. After the
final full run, the exact test installation was removed with exit code 0,
registration and binary were removed, and the synthetic document hash
remained unchanged (`.dev/logs/beta04-final-uninstall.json`).

Evidence: `.dev/test-output/beta04-business-ocr/1797782141544/report.json`,
`1797782276528/report.json`, `1797782411390/report.json`,
`1797783514952/report.json`, and
`beta04-native-business-ocr.log`, `beta04-native-business-ocr-retry.log`,
`beta04-native-business-mixed-only.log`, `beta04-native-business-final.log`.

## Independent readers

Actual Google Chrome 159.0.8154.110 (PDFium) and Microsoft Edge
159.0.4402.72 opened the latest installed-app column, table, mixed-writing
and vertical Japanese searchable PDFs. In all eight reader/document
combinations, whole-copy retained the character multiset from the Poppler
extraction. The following reading-order results compare the complete copied
text with Poppler's logical `-raw` traversal.

| Document          | Chrome                         | Edge            |
| ----------------- | ------------------------------ | --------------- |
| Columns           | Exact                          | Different order |
| Table             | Exact                          | Different order |
| Mixed writing     | Different order                | Exact           |
| Japanese vertical | Reversed vertical-column order | Exact           |

The local Find action was sent in both readers for all four documents.
The column query was independently confirmed in both readers by Windows
UI Automation and the saved screenshots visibly highlight `Alpha evidence`
at its actual position in both viewers. Match-count evidence in the embedded browser dialogs was
unavailable for the remaining cases. Actual search matches were independently
verified in PDFNeko/PDF.js on the saved documents. The Chrome vertical
copy-order limitation reproduces on the current installed candidate. The
document's standard text layer, Poppler and Edge order remain correct.
Acrobat Reader was unavailable in this environment. Evidence is in
`.dev/test-output/external-searchable-viewers/1797782504743`,
`1797782521488`, `1797782537974`, `1797782554259`, and the four
`beta04-reader-*.log` files.

## Matched browser performance and prior corpus reproduction

The same machine, Chromium headless shell 153.0.8010.12, viewport, static
host, synthetic PDF bytes, page ranges and benchmark code were used in
candidate → DEV-24 reference → candidate order. The reference is the
retained DEV-24 measurement build `4bd6f32`, recovered only from its existing
Turbo Web archive `1c8091d4872d1eed.tar.zst`. From that measurement build to
base Main, the only product change was the visible layout-region number
badge contrast CSS (seven added and one removed line). The restored archive
checksum, source metadata and allowed extraction paths are recorded in
`beta04-baseline-provenance.json`. No comparative toolchain or source checkout
was downloaded. Results from all runs are retained.

| Document / recognized pages | DEV-24 reference OCR (s) | Beta 4 runs OCR (s) | Beta 4 save (s) | Beta 4 peak WS (MiB) |
| --------------------------- | -----------------------: | ------------------: | --------------: | -------------------: |
| ENG 1/1                     |                     0.92 |          0.89, 0.89 |      0.82, 0.63 |         358.9, 360.0 |
| ENG 10/10                   |                     6.09 |          6.09, 6.13 |      0.62, 0.65 |         464.4, 472.8 |
| ENG 100/100                 |                    56.01 |        56.95, 55.24 |      0.85, 0.91 |         514.0, 518.6 |
| ENG 1000, pages 991–1000    |                     6.09 |          6.13, 6.08 |      1.31, 1.26 |         486.0, 484.2 |
| Shadowed JPN 100/100        |                    73.84 |        76.65, 74.22 |      0.87, 0.77 |         572.5, 562.2 |

The previous DEV-24 two-run values were 56.19–56.39 seconds for ENG100,
74.71–75.97 seconds for shadowed JPN100 and 764.9 MiB peak sampled shadow
working set. The new matched reference shadow peak was 570.9 MiB and both
candidate samples were comparable. Candidate ENG100 CPU time across the
measured operation was 66.46 / 64.30 seconds (reference 65.55). Candidate
JPN100 was 86.62 / 83.34 seconds (reference 83.45). Peak private bytes for
the candidate shadow cases were 421.8 / 415.6 MiB (reference 424.3). All
15 runs closed with zero Workers, Canvases and Blob URLs, and no external
requests. The 10-page cancel test responded in 51.54 / 47.10 ms. The
1000-page source test recognized only pages 991–1000. It reopened and
searched the output in 895–912 ms.

Output sizes were identical between candidate runs for each input. The
1-page input/output was 21,444/26,679 bytes, 10-page 22,882/35,714,
100-page English 37,624/126,611, 1,000-page specified-range 185,450/198,396,
and shadowed Japanese 173,653/211,190 bytes. Independent output verification
for the candidate runs took 97–179 ms. The full resource, CPU, JS heap,
backing storage, verification and search measurements are retained in
`.dev/benchmarks/beta04-ocr-{candidate,baseline,candidate-repeat}/performance.json`
and `.dev/logs/beta04-matched-summary.json`.

The original DEV-24 layout corpus was also rerun: tuning 1/300 normalized
character errors with 28/29 exactly recognized cells and holdout 25/494 errors
(5.06%), 20/25 cells. Both splits saved all five outputs, with pixel
identity and recognized text preservation. This reproduced the earlier
results. The previous old-form/ruby sample had one normalized character
substitution in 32 reference characters. Furigana/full mixed-direction
layout remains subject to manual review. Evidence:
`.dev/benchmarks/beta04-layout/accuracy.json` and `ruby.json`.

### UI feedback and throttling investigation

The established first visible state/frame protocol was retained, with
12 samples per action and CPU rate per execution. The normal-rate p95
50 ms gate passed on both candidate runs. The CPU 4× emulation remains a
limited-device reference and is distinct from a physical low-RAM PC.

| Advanced UI p95 (ms)      | Start (normal / 4×) | Save (normal / 4×) | Reorder (normal / 4×) | Cancel (normal / 4×) |
| ------------------------- | ------------------: | -----------------: | --------------------: | -------------------: |
| Prior DEV-24              |         19.2 / 87.5 |        18.6 / 85.4 |           13.5 / 37.5 |          13.0 / 39.4 |
| Beta 4 first              |         15.9 / 67.5 |        15.3 / 61.8 |           13.4 / 27.6 |          13.1 / 27.6 |
| Same-day DEV-24 reference |         22.4 / 91.5 |        16.1 / 58.1 |           13.5 / 27.8 |          13.4 / 33.8 |
| Beta 4 repeat             |         19.2 / 66.9 |        16.5 / 72.4 |           13.1 / 36.8 |          12.6 / 34.0 |

The 4× start p95 improved. Save delay varied between the two runs with
the normal-rate response preserved. A separate diagnostic pass added
CDP Performance metrics around the Playwright click/actionability and
first visible feedback interval (four iterations per rate, retained
separately from the primary benchmark). Means are in milliseconds.

| CPU rate / action | Feedback | Renderer task time | Script | Layout | Recalculate style |
| ----------------- | -------: | -----------------: | -----: | -----: | ----------------: |
| 1× start          |     14.5 |               27.2 |    4.6 |    0.6 |               4.5 |
| 1× save           |     14.0 |               27.9 |    5.9 |    1.1 |               7.1 |
| 4× start          |     59.9 |              161.8 |   12.4 |    2.0 |              25.7 |
| 4× save           |     56.8 |              139.7 |   23.2 |    4.9 |              36.6 |

The diagnostic interval includes automation preparation and metric sampling,
so renderer task time and measured click latency are separate quantities.
The substantial amplification of renderer task, style and script durations
under emulation explains the slower visible UI feedback despite asynchronous
OCR and PDF work. Source inspection confirms the UI enqueues stage/saving
state before recognition/export, with shared state and style updates on
the renderer thread. The measurements show a remaining slow-CPU responsiveness
limit and do not identify a new OCR engine throughput regression. Product
safety and rendering behavior were preserved. Evidence:
`.dev/benchmarks/beta04-layout{,-baseline,-repeat,-diagnostic}/feedback.json`.

## Acceptance and publication scope

Local BETA-04 development acceptance is **READY_WITH_LIMITATIONS** and
local release preparation is **LIMITED_RELEASE_READY**, conditional upon
applicable hosted Foundation and Windows Packaging checks and repository
review/merge rules. The actual supported validation scope is Windows 10
Pro 22H2 x64 with existing WebView2 Evergreen. Windows 11, Arm64, physical
4/8 GB, actual touch/stylus, manual assistive technology, GPU-specific
display, fresh offline WebView2 installation and longer physical low-memory
use remain environment-limited. Difficult scan accuracy, mixed writing
and reader-specific copy order require documented review. The 4× emulated
start and save feedback remains above 50 ms in some samples. The 10–15 GB
storage objective remains unmet with protected and reusable data retained.

PR [#52](https://github.com/Raccoon26/Project-PDF/pull/52) merged at
`7b2281f4b5270e90f013a31506b775d13dbfdec7`. All five applicable hosted
Foundation and Windows Packaging runs passed. On 2026-12-21 the owner
approved the limited GitHub release. The exact verified offline installer
and the four associated assets were uploaded to a draft, checked and
published at 10:51:14 UTC. Independent public streaming checks confirmed
the byte counts and SHA-256 digests of all five assets. Beta 1–3 releases,
asset metadata and tags were preserved. The resulting release status is
**LIMITED_RELEASE_PUBLISHED** with the same verified compatibility scope.
See [published assets and integrity](WINDOWS_BETA_04.md#published-assets-and-integrity).
The approval covers the GitHub prerelease and tag. Website deployment,
external development-folder cleanup and DEV-25 require separate authorization.

### Post-publication CI recovery

The documentation-only release record PR #53 passed its hosted checks and
merged at `fde01a837d86fd2b539a921b34e3a405b2acade9`. Its initial Main
Foundation run [50787443235](https://github.com/Raccoon26/Project-PDF/actions/runs/50787443235)
reported 200 passed E2E tests and one flaky forms E2E test. The first attempt
could not find the forms launcher within the existing assertion timeout. The
automatic retry passed, and the flaky-test quality gate failed the run.
The failed job was rerun with the same source and assertions.

A controlled local production-browser reconstruction held hydration and
injected a fixture into the disabled file input. It reproduced the absent
forms launcher after hydration. Waiting for the enabled input and injecting
the same fixture loaded the PDF and enabled the forms launcher. The test
helper now waits for that existing readiness state. Actual user file opening
already observes the disabled-until-hydrated control contract. No product or
packaging input changed. The complete nine-case forms E2E suite passed twice
(18/18) after this change on the existing local production build.

The second hosted attempt also reported 200 passed and one flaky forms test,
this time the 390×844 Japanese keyboard-accessibility case. Its viewport was
267.34375 px when focus was restored, below the existing 470 px threshold.
A local 4× CPU focus-event probe reproduced exactly 267.34375 px while the
form inspector was still open. Once the inspector closed, the viewport was
495.21875 px. The test now explicitly waits for the inspector to close and
the viewport to restore at least 470 px. The same height requirement and
flaky-test gate remain in place. Evidence is retained in
`.dev/logs/beta04-public-record-main-attempt1.json`,
`beta04-public-forms-hydration-probe.log`,
`beta04-public-record-main-attempt2.json`, `beta04-public-forms-close-probe.log`
and `beta04-public-forms-readiness-local.log`. Both fixes together passed all nine forms E2E cases twice (18/18, 43.2 s), with targeted formatting, ESLint and TypeScript checks passing. See `beta04-public-forms-readiness-and-close-local.log`.

PR #54 passed its exact-head Push and PR Foundation runs (201/201 E2E on
each) and merged at 2e66e881f2902a5bec833fcedb906ac0c456ef32. Its Main
Foundation run [50791712284](https://github.com/Raccoon26/Project-PDF/actions/runs/50791712284)
exposed the same early file-injection path in the narrow JA/KO geometry
test: the Korean Crop control was absent after file injection, with the
existing five-second assertion timing out. The retry passed (200 passed,
one flaky). The same disabled-during-hydration contract applies across
the viewer file input. All 103 direct E2E file selections now use a small
shared helper that waits for the existing enabled state before injection.
All original selectors, file payloads, test cases, existing assertions and
flaky-test policy are retained. No application or packaging source changed.
The exact hosted failure is retained in
.dev/logs/beta04-public-fix-main-web-attempt1.log.
