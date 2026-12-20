# DEV-23 searchable PDF

Open a PDF, select **Recognize text (OCR)**, choose language, scope and
preparation, then recognize and review the result. **Skip pages with existing
text** excludes pages during recognition. The save summary lists eligible
and excluded pages. **Save searchable PDF** publishes a separate copy. Review
low-confidence text before saving because the invisible text becomes
searchable and copyable in other PDF viewers.

The save path requires the original page plan. For document edits, save a
copy and reopen it before creating searchable output. A mixed text and scan
page can be processed using a separately selected region if independent
glyph inspection finds no overlapping existing text. Full-page output on
pages containing existing text is excluded. Regions over existing widgets,
FreeText annotations and stamps are refused. Encrypted, signed, XFA, tagged
and layered documents are subject to the existing protection checks and
the new export restrictions. The normal editing capability gate also
limits attachment-bearing and other unsupported source structures.

## Implementation

The mutation Worker reads the inspected PDF through the existing bounded
range protocol. It checks the source fingerprint, source page identity and
document protection. It appends text objects with rendering mode 3 (neither
fill nor stroke). The same Noto Sans CJK font program is subset once per job.
Unicode scalar-specific CIDs, a CID-to-GID map and ToUnicode distinguish
characters that share a glyph. Horizontal and vertical font dictionaries
share the descendant font. The vertical mode uses Identity-V. Unsupported
characters or a mismatch between the recognized string and projected text
exclude a page or fail export explicitly. No text correction is applied.
An additional pass over a previously unrecognized page uses a new subset
tag if the original document already contains the initial tag. The font
program is shared within each export and a two-pass regression verifies
both independent subsets and extracted values.

Four original-space corners are retained even after quarter turns, crop and
deskew. Horizontal non-CJK word runs use their projected inline positions
with the common line baseline. Horizontal CJK lines use a contiguous
affine text run fitted to the recognized line, and the vertical mode places
complete columns. The OCR preview retains the individual word quadrilaterals.
Selection inside a CJK line follows its embedded font advances, so the
precise internal word fit may differ from the OCR preview. This preserves
reading order in PDF.js and Poppler for the verified fixtures.
Slanted lines use their original four-corner affine matrix in a single
text run with standard `ActualText`. Poppler's layout extractor otherwise
moved punctuation across slanted lines. The single run also preserves
PDFium character bounds for partial redaction. A regression test checks
the original pixels, exact extraction, cancellation/retry and absence of
the redacted line's encoded text after reserialization.
PDFium's independent text parser can enumerate the vertical columns left to
right; the output verification accepts that specific reversal only while
retaining the exact characters within each column. Complex mixed writing
directions and ruby remain limited as in DEV-22.

The export retains original page references, streams and resources. Before
publication it reparses the output, compares original indirect object
identities and encoded stream SHA-256 values, and checks PDFium extraction.
The source stays in the viewer; the output travels through the existing
platform Save As target. Cancellation terminates the export Worker and
document changes invalidate the coordinates. Recognition and font loading
remain local, with the existing model and font assets.

## Verification

The focused checks passed real rotated Japanese, Korean, trilingual and
vertical scans, English scans, localized JA/KO region exports on a mixed
page, PDF.js selection and Poppler extraction, and permanent removal of
the generated hidden text. Independent integration tests check Unicode
scalar variants, image and form preservation, source integrity and
protected-document refusals. The first full gate passed 374 TypeScript,
19 Rust and 185 browser tests. The additional slanted-scan regression
exposed the layout-extraction issue described above. The corrected build
and the added repeat-export test passed the final `pnpm check:all` gate
with 375 TypeScript, 19 Rust and 188 browser tests (582 total). Poppler's Cairo PDF
print conversion of the original and searchable three-language scan also
produced identical 144 dpi PNG digests. This is a PDF print-rendering check;
a physical printer has not been exercised.

### Hosted extraction regression

The first PR #50 head `e3a7b14` passed the local gates, but both hosted
Foundation runs (50573694217 and 50573720586) failed their Linux Browser
E2E runs. On the rotated Japanese notice fixture, Poppler re-ordered the
recognized parenthetical `(木)` from its intended line to the end of the
next line. The assertion remains exact, including the diagnostic raw OCR
lines. Both `TJ` and `Tj` with `ActualText` on a rotated CJK line exposed
invalid glyph bounds in the supplemental partial-redaction test. The
existing privacy gate prevented the invalid redacted output. Horizontal
CJK lines now use a single affine `Tj` run and the standard ToUnicode map.
The marked-content solution remains in use for the separately validated
slanted-line case. All eight local searchable-PDF Browser E2E tests,
including the new partial-redaction assertion, passed. The PR remains draft
through recovery and the required checks.

The second head `589b9f4` still failed both hosted Foundation runs
(50575735484 and 50575739324). The raw OCR diagnostic identified the
underlying cause. The printed date row was segmented into multiple
separate OCR lines, and `(木)` was a separate final fragment. Converting
each fragment to a contiguous text object could not preserve row order
in the older Poppler layout extractor. Adjacent horizontal Japanese and
Korean fragments now combine only when their original-space bands share a
row and their inline positions progress within a bounded gap. The union
retains the original affine page orientation and the recognized sequence.
The separate preview geometry remains available. Vertical and oblique
rows keep their existing mappings. A synthetic rotated-page regression
checks actual PDF text operators and independent exact extraction of
the fragmented sequence before the next printed row. Hosted failures
and the original assertion are retained.

The first full Windows recovery run also encountered a separate local
execution failure in the existing ZIP/CRC test (5-second test timeout)
and a Vitest fork startup timeout in AppShell. The ZIP test and AppShell
probe passed all 13 tests after choosing the existing Python 3 launcher
directly and the documented process-scoped thread pool. The recovery gate
uses `PDFNEKO_VITEST_POOL=threads`, `VITEST_MAX_WORKERS=1` and
`TURBO_CONCURRENCY=1` for the constrained E-drive run. Test assertions and
timeouts remain unchanged. The original failure and probe logs are kept.

Chrome and Edge were operated as installed independent PDF viewers on
Windows. Their whole-document copies matched Poppler for the English and
three-language files. Their built-in find controls highlighted the English
and Japanese terms. On the vertical Japanese file, Edge's whole-document
copy matched Poppler's right-to-left column order. Chrome's copy retained
every non-whitespace character and the text within each column, but it
reversed the column sequence. This reader-specific reading-order limitation
remains; the actual browser could find and highlight text inside a column.
Edge's vertical highlight geometry differs slightly from Chrome's. The
PDF.js and Poppler checks match the OCR column order. No Acrobat Reader
execution has been recorded.

Local viewer reports and screenshots are retained under
`.dev/test-output/external-searchable-viewers`: the English run
`1797733099822`, mixed-language run `1797733607315` and vertical-copy
order run `1797733631349`. Both viewers also passed exact whole-document
copy and confirmed the slanted English search on the final QA output
(`1797735536176`). The first Windows QA run on the pre-deskew-fix
build passed native opening, OCR, Save As, PDF.js re-opening and search for
English, three-language and vertical scans, with identical Poppler PNG
outputs, no external requests, and zero WebView2 profile processes after
exit. Its installer and input hashes are recorded separately from the final
installer. Final acceptance uses the corrected package.

### Final installed Windows verification

The final local NSIS QA file was built and installed on Windows 10 Pro x64
(19045, WebView2 159.0.4402.55). Its 337,790,932 bytes match SHA-256
`ef0057d102fd17944d108520e0b2c67c4ebd691bb594734aa6f60503dcd60b9e`.
The package manifest records the baseline commit and dirty build state;
all 17 changed product input SHA-256 values match the final source.
The package is an internal unsigned QA artifact. The published Beta 3
release and its installer remain unchanged.

The installed app used an isolated project WebView2 profile and a blocked
external proxy. Native open, recognition, Save As, reopen, search,
selection/copy and exit passed. The vertical second pass skipped the
already searchable page, cancelled the native Save As dialog without
changing its input or recognition, then saved both independently tagged
font subsets. QPDF, exact Poppler extraction and pixel equality passed, with
zero external requests, page errors and remaining WebView2 profile
processes. Installation, removal and reinstallation also passed.

| Installed workflow              | Original bytes | Output bytes | OCR / Save As (ms) | Sampled WS / private peak (MiB) |
| ------------------------------- | -------------: | -----------: | -----------------: | ------------------------------: |
| English                         |         21,444 |       26,679 |      1,527 / 1,940 |                   541.0 / 436.7 |
| Japanese + Korean + English     |         25,230 |       34,446 |      2,473 / 1,936 |                   625.4 / 549.9 |
| Vertical Japanese (first page)  |         27,287 |       35,629 |      1,955 / 2,113 |                   651.0 / 618.1 |
| Vertical Japanese (second pass) |         35,629 |       43,728 |                  — |                               — |
| Deskewed English                |         31,305 |       36,616 |      1,453 / 2,709 |                   635.2 / 576.3 |

The times include the actual native file dialog interaction where applicable.
The memory values are the maximum of the stage snapshots of the app and
matching profile processes. The sequential run covers this Windows host.
Low-memory hardware remains unverified. The final English, three-language
and vertical PDFs are byte-identical (SHA-256) to the files used in the
Chrome/Edge viewer and Cairo print checks above.

Evidence: `.dev/test-output/windows-searchable-ocr/1797734760407`;
`.dev/artifacts/dev23-searchable/offline-qa-accepted`; and
`.dev/logs/dev23-accepted-package-inputs.json`,
`dev23-accepted-native.log`, `dev23-external-accepted-hashes.json`,
`dev23-acceptance-check.log`. Frozen install and the npm high-risk audit
passed; eight Moderate and one Low advisories and seven existing RustSec
warnings remain. No dependency, license or lockfile was added or changed.

## Performance and resource lifetime

Production Chromium 153.0.8010.12 ran at 1366×768 on the same Windows
10 Pro host (Ryzen 7 4800H, 8 cores/16 logical processors, 42.8 GB RAM).
The DEV-20 and DEV-22 synthetic PDFs were reused. The 1,000-page case
recognizes pages 991–1,000 only. Save time includes font loading, source
inspection, embedding, graph verification and browser download initiation.
CPU time below is the observed increment in sampled cumulative browser
process CPU. Memory values are sampled sums across browser processes.

| Fixture / recognized pages  | OCR (s) | Save (s) | Sampled CPU (s) | Peak WS / private (MiB) | PDF bytes (input → output) |
| --------------------------- | ------: | -------: | --------------: | ----------------------: | -------------------------: |
| English 1 / 1               |   1.449 |    0.890 |            1.81 |           412.9 / 262.1 |            21,444 → 26,679 |
| English 10 / 10             |   6.606 |    0.698 |            8.50 |           473.9 / 314.2 |            22,882 → 35,714 |
| English 100 / 100           |  60.506 |    0.909 |           69.10 |           519.1 / 367.3 |           37,624 → 126,611 |
| English 1,000 / 10          |   6.087 |    1.361 |            8.57 |           498.1 / 333.3 |          185,450 → 198,396 |
| Shadowed Japanese 100 / 100 |  81.587 |    0.892 |           89.41 |           557.8 / 414.5 |          173,653 → 211,190 |

| Fixture               | Text layer (ms) | Serialization + graph verification (ms) | PDFium output verification (ms) | QPDF + Poppler (ms) | Search (ms) |
| --------------------- | --------------: | --------------------------------------: | ------------------------------: | ------------------: | ----------: |
| English 1             |           223.8 |                                     5.6 |                             8.2 |               101.6 |       279.2 |
| English 10            |           215.0 |                                    11.4 |                            22.4 |               101.1 |       347.0 |
| English 100           |           256.3 |                                   118.2 |                            74.8 |               161.9 |       418.1 |
| English 1,000 / 10    |           233.5 |                                   506.3 |                            33.8 |               191.5 |       908.5 |
| Shadowed Japanese 100 |           216.8 |                                   119.4 |                            34.8 |               201.0 |       218.8 |

The measured normal-rate p95 was 11.6 ms for idle thumbnail selection
(28 actions), 11.1 ms during recognition (28 actions), 16.9 ms for OCR
start and 29.4 ms for searchable-save feedback (five actions each). The
normal 50 ms target passed. Ten-page cancellation took 59.9 ms. All five
batches returned to zero document Workers, canvases and tracked Blob URLs
after close within 146–1,012 ms, with zero external requests. During the
runs the peaks were three Workers, eleven canvases, approximately 1.35
million canvas pixels, one tracked Blob URL and 15.49 MiB of renderer JS
heap. Renderer backing storage peaked at 4.24 MiB and browser private
memory is reported separately. The CDP backing-storage figure is aggregate.
isolated per-Worker WASM allocation sizes remain unmeasured. The scan
renderer reported zero loaded FontFace objects during recognition. Font
program sharing in the generated PDF was independently checked.

The shadowed workload took 81.6 s against DEV-22's 80.3 s with the same
browser version and PDF. Its sampled working set was 557.8 MiB compared
with the earlier 1,251.9 MiB observation. The current single repeat also
closed at 357.9 MiB working set and 177.7 MiB private memory. Shared-memory
accounting and process cache states can vary between runs. These are
observations of the tested host.

The first shadow batch completed and exported all 100 pages. Its reference
search for `書` returned no matches, because the recognition omitted the
source title and other text. The rerun retained the four other measurements,
verified the first page's actual preview against Poppler extraction,
confirmed the same negative search (406.2 ms), and measured a successful
search for the recognized amount label. The original failed benchmark
log remains available. The two exported shadow PDFs were byte-identical
with SHA-256 `e895c5aed66de0398f383a47dff4b4c6899f6c56cb5c3ae0d05a34c2b290845a`.
The redundant first-attempt PDF was removed after recording its checksum.
This records a recognition accuracy limitation. The verified output contains
the actual recognized text.

For the regression investigation, the combined historical cache-extraction
command was rejected by the runner policy. A separate matched Windows
test used the existing verified DEV-22 and DEV-23 NSIS installers and the
same WebView2 runtime, original PDF, first page, language and automatic
preparation. Both apps produced the exact same recognized string, including
the pre-existing recognition errors. Each ran with the blocked external
proxy, and both released their profile processes. The headless Chromium
shadow result differs from the native result, and its PDF extraction matches
the actual headless recognition. Local evidence and the reproducible
comparison script are in `.dev/benchmarks/dev23-ocr`, including
`performance.json`, `summary.json`, `shadow-native-comparison.json`,
`shadow-native-compare.mjs` and the individual native reports.

## Development storage

The audit began at 26,416,492,498 logical bytes and 24,663,348,828
bytes excluding internal hardlink duplicates. Source and product assets
accounted for 64,730,386 bytes. The largest measured intermediate inventory
at this point was 27,289,178,899 logical bytes. Reports include the top 50
folders and files, duplicate groups and per-category totals.

The documented completed-session cleanup removed 38 idle old sessions
(282,899,725 logical bytes). A separate preview inspected the manifests
of older Turbo archives from December 12–14. Each selected archive
contained only generated Web/Desktop distribution, Astro and Turbo log
outputs. After validating the resolved checkout paths, rejecting reparse
points and checking exclusive file access with Turbo idle, 91 obsolete
archive groups (273 files) were removed, reclaiming 2,554,748,837 logical
bytes. The observed free-space increase during that operation was
2,530,050,048 bytes. Current build-cache keys, compiler and package caches,
verified release packages, historical evidence and the reserved quarantine
were retained. The latest quality gate rebuilds the current source after
that cleanup.

After the accepted installer was verified, the two superseded DEV-23 QA
setups and two byte-identical duplicate benchmark PDFs were removed
(675,629,338 logical bytes). Their manifests, checksums and unique test
evidence remain. The three cleanup operations removed 3,513,277,900 logical
bytes in total, with a combined observed free-space increase of
3,517,071,360 bytes during cleanup.

A final one-day retention preview identified eleven completed prior
sessions. Their two small installation reports were copied to archival
evidence, and the two preservation-test PDFs matched the existing fixture
SHA-256. The documented prune removed another 71,209,854 bytes. Total
logical cleanup reached 3,584,487,754 bytes. Web and Desktop builds passed
again with the retained active caches. The final detailed local inventory
was 24,953,929,800 logical bytes and 23,200,736,466 bytes after excluding
internal hardlink duplicates. Net available volume space increased by
1,400,041,472 bytes from the initial audit, including intervening builds
and tests. The 10–15 GB target remains open. The current Cargo build cache,
the 5.06 GB reserved quarantine, the pnpm store and verified historical
packages and evidence are the principal retained categories. VM storage
is zero.

Detailed records: `.dev/logs/dev23-storage-start.json`,
`dev23-storage-mid.json`, `dev23-prune-preview.json`,
`dev23-prune-result.json`, `dev23-obsolete-turbo-preview.json`, and
`dev23-obsolete-turbo-cleanup.json`, `dev23-superseded-cleanup.json`,
`dev23-prune-recent-result.json`, `dev23-storage-final.json`.
The previous command-policy blocks
on the DEV-10/11 comparison directories are still respected. No VM or
additional development tools on C: or D: were created.
