# Production release checklist

## BETA-04 candidate acceptance

- [x] Confirm the public Beta 3 predecessor; verify the real 0.1.0-beta.4
      offline installer, manifest, exact checksum, notices and SBOM.
- [x] Verify native install, cancellation, invalid destination recovery,
      uninstall/reinstall, upgrade, locale and document preservation.
- [x] Verify actual installed layout and batch OCR, independent PDF text
      and appearance, and irreversible removal from cells, paragraphs and
      mixed writing directions.
- [x] Complete full installed PDF/OCR acceptance, repeated performance,
      ordinary UI feedback, sustained installed OCR lifecycle and final
      storage audit.
- [x] Require applicable Foundation and Windows Packaging CI before and
      after merge. Preserve actual support limits, especially the existing
      WebView2 Windows 10 scope.
- [x] Obtain owner authorization for the limited Beta 4 GitHub prerelease
      and tag. Verify the exact draft assets, publish, stream all five public
      downloads and preserve Beta 1–3. See [validation](docs/BETA_04_VALIDATION.md)
      and [published release record](docs/WINDOWS_BETA_04.md).
- [ ] Obtain separate authorization for website deployment.

## DEV-24 advanced OCR acceptance

- [x] Verify actual region geometry, mixed models, table cells, blank/merged cells,
      corrections, logical order, cancellation and local batch failure isolation.
- [x] Reparse searchable copies, compare rendered pixels and verify irreversible
      removal of selected cell and mixed-direction text.
- [x] Record independent viewer extraction, timing, memory, language accuracy,
      scoped installed Windows validation and storage results.
- [x] Run the local complete foundation gate and actual Windows packaging,
      install, offline editing and uninstall workflows; verify integrity.
- [ ] Confirm exact-head hosted Foundation and Windows Packaging CI, applicable
      reviews/rules and post-merge Main CI. Preserve the Beta 3 release.
      See [DEV-24 layout](docs/DEV_24_OCR_LAYOUT.md).

## DEV-23 searchable PDF acceptance

- Compare exact multilingual extraction and reading order in PDF.js and Poppler.
- Confirm pixel equality, object preservation, no duplicate OCR and protection refusal.
- Confirm permanent removal of OCR text, cancellation and original-source integrity.
- Measure batch generation, independent validation, native offline usage and resource release.
- Review hosted Foundation and Windows Packaging CI before and after merge.
  See [DEV-23 searchable PDF](docs/DEV_23_SEARCHABLE_PDF.md).

## DEV-22 OCR acceptance

- Verify all existing recognition presets with the original and automatic modes.
- Check custom adjustments, region selection, preview updates and cancellation.
- Compare the DEV-21 build and all DEV-22 modes on the same labeled images.
- Verify PDF coordinates with independent rendering, source integrity, resource
  cleanup, normal-CPU feedback and offline recognition in the installed Windows app.
- Confirm the Foundation and Windows Packaging checks before and after merge.
  See [DEV-22 OCR](docs/DEV_22_OCR.md).

## DEV-21 multilingual OCR acceptance

- Verify the four packaged language digests and the Windows SBOM.
- Exercise mixed and vertical recognition through the Web build and
  installed Windows WebView2 app with external requests blocked.
- Check text and geometry, result invalidation, clipboard and English
  regression. Report actual quality limits for complex direction layouts.
- Verify `pnpm check:all`, audits, native build and applicable GitHub gates.
  The Windows candidate for this milestone is for internal QA only.

## DEV-20 OCR acceptance

- Verify the pinned OCR engine and English model hashes, license notices
  and the installed WebView2 package with external requests blocked.
- Exercise current-page and range recognition, page geometry, local
  images, copying, cancellation, retry, document replacement and cleanup.
- Record regression checks, OCR accuracy, performance and remaining
  language and device coverage in [validation](docs/DEV_20_VALIDATION.md).

## DEV-19 Beta 3 candidate

- [x] Confirm the DEV-18 base and preserve the existing Beta 2 installer and tag.
- [x] Verify exact offline NSIS digest, Microsoft payload signature, notices and SBOM.
- [x] Verify clean install, Beta 2 upgrade, preferences, uninstall and reinstall.
- [x] Verify installed offline PDF workflows, error recovery and independent PDF checks.
- [x] Record paired performance, dependency audit and language coverage.
- [x] Verify 30 minutes of installed use, including over 100 closes and replacements each.
- [ ] Verify the required exact-head GitHub workflows and applicable review rules.
- [ ] Verify Main Foundation and Windows packaging after any accepted merge.

The [release guide](docs/WINDOWS_BETA_03.md) documents local verification
and the separate authorization for publication. The delivery PR records
the same-digest repeat, final storage and workflow results.

## DEV-18 performance and resources

- [x] Measure the existing production build and profile real PDF processing.
- [x] Verify the batch structure, extracted text and unchanged source in focused checks.
- [x] Compare matched final builds, repeated resource counts and storage cleanup.
- [x] Pass the full local gate, bundled Windows checks and independent output checks.
- [ ] Verify the exact source and Main workflows and the applicable GitHub rules.

See the [validation record](docs/DEV_18_VALIDATION.md).

## DEV-17 permanent redaction

- [x] Confirm permanent text, image and vector removal using independent PDF tools.
- [x] Confirm selective sanitization, earlier revision cleanup and protected-document handling.
- [x] Pass the local Foundation gate, packaged Windows offline Save As and benchmark.
- [x] Review the scoped storage evidence, dependencies and remaining limitations.
- [ ] Confirm the exact source and Main checks and the applicable GitHub rules.

See the [validation record](docs/DEV_17_VALIDATION.md).

## DEV-15 compression

Track the local gate, source preservation, independent render and structure
checks, native Windows execution, performance and hosted checks in the
[validation record](docs/DEV_15_VALIDATION.md). Public release publication
continues to require a separate release decision.

## DEV-14 advanced AcroForms

- [x] Verify copied fields, new pages, widget movement and shared Undo/Redo on production Web.
- [x] Verify the full Foundation gate, Windows Save As and independent interoperability.
- [x] Record matched performance, scoped storage cleanup and security audit results.
- [ ] Verify hosted Foundation and Packaging checks and all applicable review rules.

See [DEV-14 validation](docs/DEV_14_VALIDATION.md).

## DEV-13 forms

- [x] Verify the core field modes and structural ownership using saved PDF bytes.
- [x] Verify independent copied fields after reopen, the Chrome interchange and the normal-rate feedback target.
- [x] Pass the local Foundation gate, scoped native build and native form workflow.
- [x] Record the Chrome and Windows workflows and the browser accessibility and control checks.
- [ ] Expand physical-device and independent-reader coverage in a follow-up validation.
- [ ] Confirm hosted gates and the repository's required review after local acceptance closes.
- [ ] Record performance and storage evidence without changing the public Beta release.

See [DEV-13 validation](docs/DEV_13_VALIDATION.md).

## DEV-12 visual and digital signatures

- [x] Verify the focused visual workflows and real detached CMS fixtures.
- [x] Verify native offline Save As, signature library and certificate protection.
- [x] Measure signature workflows, image reuse and cleanup at 1/100/1,000 pages.
- [x] Pass the full local gate with 311 TypeScript, 18 Rust and 115 browser tests.

The delivery PR tracks exact-head Push and PR checks, applicable branch rules
and both Main workflows. See [DEV-12 validation](docs/DEV_12_VALIDATION.md).

## DEV-11 page decorations

- [x] Verify managed groups, independent content rendering, original bytes and references.
- [x] Exercise native pickers, offline Save As, reopen and JA/EN/KO on Windows.
- [x] Measure the mixed 1/100/1,000-page workload and cleanup.
- [x] Pass the full local gate with 307 TypeScript, 18 Rust and 111 browser tests.

The delivery PR tracks exact-head Push and PR CI, applicable branch rules and
the two Main workflows. See [DEV-11 validation](docs/DEV_11_VALIDATION.md).

## DEV-10 PDF navigation

- [x] Standard links, nested outlines, named destinations and page label structures in PDF.js.
- [x] Windows Tauri debug build, native Save As and reopen, and qpdf/Poppler/PDF.js checks.
- [x] Local foundation gate, keyboard and touch regressions, resource measurements and independent reader acceptance.
- [ ] Exact-head Push and PR CI, required review, and merged Main checks.

[DEV-10 validation](docs/DEV_10_VALIDATION.md)

## DEV-09 annotations

- [x] Standard markup, ink and note dictionaries, appearances and Unicode round trip.
- [x] Independent qpdf, PDF.js and Poppler mixed and rotated output checks.
- [x] One-, 100- and 1,000-page resource and export measurements.
- [x] Final Windows native, browser and whole-foundation acceptance.
- [ ] Verify required review and CI before any Main merge.

[DEV-09 validation and remaining checks](docs/DEV_09_VALIDATION.md)

## Windows Desktop BETA-02

- [x] Preserve the beta.1 package and measure its application, frontend, runtime and NSIS payload.
- [x] Verify bounded binary Save As with the native picker and byte-identical paired output.
- [x] Verify the exact offline candidate, Windows 10 install lifecycle and installed editing.
- [x] Verify the corrected image picker and Windows file drop with the exact NSIS candidate.
- [x] Record online setup and Portable limits and exclude both trials from the release files.
- [x] Pass the local source, native PDF, dependency, localization and accessibility checks.
- [x] Record the paired browser and installed-app performance on the Windows 10 host.
- [x] Record the owner's limited public scope for Windows 10 Pro x64 with existing WebView2 Evergreen.
- [x] Match the NSIS size, SHA-256 and packaged inputs to the installed acceptance record.
- [ ] Verify exact-head Push and PR CI, applicable GitHub review and branch rules, then merge.
- [ ] Verify Main Foundation and Windows packaging on the merge commit.
- [ ] Publish the verified NSIS, SHA-256, third-party notices, manifest and limited release notes.
- [ ] Verify the published installer size and SHA-256.

### Follow-up compatibility validation

- [ ] Test Windows 11 x64 and Windows Arm64 in their own environments.
- [ ] Test first offline installation on a clean system without WebView2.
- [ ] Measure 4/8 GiB and extended editing sessions on low-end hardware.
- [ ] Qualify the online installer and Portable separately before offering either.

[BETA-02 evidence and reproduction](docs/WINDOWS_BETA_HARDENING.md)

## Windows Desktop Beta

- [x] Windows x64 NSIS candidate, branded identity, signed Microsoft runtime payload and SHA-256 manifest.
- [x] Windows source checks, dependency audit, install lifecycle and mixed-object output verification.
- [x] Installed offline geometry, Merge, Split, conversion and release of Worker resources.
- [x] Foundation Push CI and hosted Windows packaging, Start menu registration and install lifecycle.
- [x] Verify Microsoft's manual offline recovery guidance for a missing WebView2 runtime.
- [ ] Confirm the first-install path on Windows without an existing WebView2 runtime.
- [ ] Exact final-head CI, review, merge commit and post-merge checks.
- [ ] GitHub prerelease with the verified installer, checksums, notices and release notes.

Build and installation instructions are in [Windows Desktop Beta](docs/WINDOWS_BETA.md).

## DEV-08 milestone verification — 2026-11-23 JST

- [x] Full Windows workspace, TypeScript, Rust and browser gates.
- [x] Bundled Windows Tauri build, WebView2 edit, Save As, reopen, close and restart.
- [x] QPDF, Poppler and PDF.js output, original stream comparison and local-only audit.
- [x] Exact source [Push CI](https://github.com/Raccoon26/Project-PDF/actions/runs/45058476954)
      and [PR CI](https://github.com/Raccoon26/Project-PDF/actions/runs/45059290612), merge commit
      `8ce207b` and [Main CI](https://github.com/Raccoon26/Project-PDF/actions/runs/45059998654).

See [DEV-08 validation](docs/DEV_08_VALIDATION.md) for local evidence and its platform limits.

## Active DEV-07 CI correction — 2026-10-23 JST

- [x] Corrected local263 TS,83 Browser twice, core12/post-edit10/readiness10, independent PDF/fonts and resource checks verified.
- [x] Node24 action/bootstrap, frozen install/warm caches and absence of Node20/DEP0169 confirmed in both source Push/PR logs.
- [ ] Both final-head hosted jobs pass without failed/retry/flaky results; ordinary merge commit and main CI verified.
- [ ] Windows native WebView2/physical IME/low-spec/manual screen-reader release matrix (still unverified).

See [CI recovery](docs/DEV_07_CI_RECOVERY.md). Previous local acceptance checkmarks below are historical.
Final83-case HEAD must pass both events before the authorized conditional merge; the live PR/Git
delivery record is authoritative for merge/main SHA and post-merge main CI. No release is published.
Missing Windows MSVC linker is an environment blocker, not successful native compilation. No installer work.

DEV-00 is a foundation preview, **not a production release**. Unchecked items are intentional future gates.

## Product and privacy

- [ ] All claimed tools work and match master spec/requirements coverage; Beta labels are accurate.
- [ ] No signup/usage caps/paywall on core PDF functions.
- [ ] No document bytes/content/metadata/paths/thumbnails leave the device (network capture + tests).
- [ ] Offline Desktop open/edit/save/merge/split/compress/convert/OCR/batch validated with bundled assets.
- [ ] Ad/update failure/timeouts cannot delay startup or local work; no direct sponsorship ads.
- [ ] Privacy disclosure, licenses, model/font redistribution and third-party policy review complete.

## Correctness, security and performance

- [ ] All CI, regression and supported OS native tests pass on the release commit.
- [ ] Real fixture corpus covers malformed/encrypted/unusual fonts, page sizes and save fidelity.
- [ ] Save As/original protection, temp permissions/cleanup/crash recovery and disk exhaustion tested.
- [ ] Memory, queue, page/pixel/decompression/CPU limits and cancellation verified on large workloads.
- [ ] Workers/multicore/streaming/virtualization and optional GPU fallback benchmarked.
- [ ] Tauri permissions, CSP, navigation/external browser allowlist and ad-view isolation reviewed.
- [ ] Dependency audits, licenses and SBOM reviewed; no unaccepted exploitable vulnerabilities.
- [ ] No secrets/build outputs/large private fixtures in Git or published frontend.

## International UX / Web

- [ ] Japanese, English, Korean catalogs complete, accessible keyboard/focus/error UI reviewed.
- [ ] Initial locale detection and manual preference persistence work across supported OS/browsers.
- [ ] Production `SITE_URL` is set; preview/noindex behavior remains separate.
- [ ] Real tool titles/descriptions/canonical/reciprocal hreflang/sitemap/FAQ/guide/privacy/related tools verified.
- [ ] Structured data accurately describes shipped behavior, safely serialized.
- [ ] Static hosting serves strict generated headers; no server runtime or processing APIs.
- [ ] Remove development noindex/robots blocking only when content and launch review pass.

## Desktop and GitHub Releases (v1.0 onward)

- [ ] Final brand/application identifier and upgrade continuity selected.
- [ ] Windows/macOS builds tested; artifacts OS-signed/notarized as appropriate.
- [ ] Tauri updater included; trusted public key configured, private keys protected.
- [ ] GitHub Releases artifacts, updater signatures and latest metadata agree.
- [ ] Optional/mandatory online behavior, tamper rejection, safe install/restart and recovery tested.
- [ ] Offline startup always works; update unavailability does not break local tools.
- [ ] Playwire approval and isolation verified, or release ships without ads and supports later signed addition.
- [ ] Release permission/secret scope, key rotation and rollback process documented.

## Delivery

- [ ] Status, DEV progress, requirements coverage, changelog and release notes match the exact commit.
- [ ] Human review/publish step and tagged immutable artifacts complete; hosted CI results recorded.
- [ ] Mobile remains out of scope unless separately authorized and tested.

## DEV-02 additional release matrix

- [ ] Validate page operations/Save As/close guard on Windows and macOS, including volume/filesystem variants.
- [ ] Verify native no-clobber save behavior on filesystems without hard links; provide a clear safe failure.
- [ ] Review abandoned private temp files after hard process termination/power loss; crash recovery is not automatic yet.
- [ ] Review pdf-lib's slow release cadence and restricted preservation policy before broad product launch.
- [ ] Extend annotation/link/form/outline/tagged-PDF remapping with real preservation tests before enabling those files.
- [ ] Test scan-heavy/compressed-object/adversarial workloads; lightweight 1000-page tests do not establish GB capacity.
- [ ] Validate browser-controlled download outcomes and explain download initiation versus native committed save.
- [ ] Review PDF text/PDF-UA accessibility and touch-first multi-selection in their future feature DEVs.

## Durable UX / DEV-03 compatibility obligations

- [ ] First-use open/drop and Merge/Split source → preview → save flows remain self-explanatory.
- [ ] No rating/review/share/promotion/login-request modal; no automatic watermark insertion.
- [ ] Windows provides Setup.exe and Portable; auto-start defaults OFF and PDF association is explicit opt-in.
- [ ] Actual Print Size supports calibrated physical size before claiming print accuracy.
- [ ] Crash recovery preserves originals, renews input permissions and cleans only owned temporary data.
- [ ] Output reparsing and independent viewer checks cover exact page content/order/rotation and links/outlines/labels.
- [ ] Broader Office/Acrobat/Preview/Chromium corpus is exercised on supported release OS versions.
- [ ] Form values have correct appearance streams/widget ownership/inheritance/name collision policy before editing is enabled.
- [ ] Signed/certified/encrypted documents cannot be silently rewritten or lose security guarantees.
- [ ] Native batch late collisions report partial output; unusual filesystem, disk-full and power-loss behavior reviewed.
- [ ] Current safe limits and benchmark caveats remain visible; synthetic lightweight tests are not GB/scanned PDF guarantees.

- [ ] LOCAL-ONLY PDF PROCESSING audit: no PDF backend, document storage server, PDF-job database or external OCR/Office conversion API.
- [ ] Ads/updater/analytics cannot access PDF bytes/objects/metadata/names/thumbnails; offline or blocked networks never gate core tools.
- [ ] No forced ad viewing, ad-dependent feature limits or free-user watermark; own processing-server cost target remains zero.
- [ ] Every visible setting demonstrably changes its advertised behavior and has a functional regression test.

## DEV-04 geometry release matrix

- [x] Shared Crop/Resize/Blank tests cover all rotations, origins, UserUnit, boxes, history and output reparse.
- [x] Actual Linux offline GUI checks include geometry Save As/cancel, qpdf, reopen and original protection.
- [ ] Execute the same flows on actual Windows WebView2/Save As and macOS before release certification.
- [ ] Broaden annotation/appearance/prepress and real Office/Acrobat/Preview corpus beyond synthetic cases.
- [ ] Verify physical print calibration, crash/power-loss recovery and unusual filesystems in their planned scope.

DEV-03 Merge/download was confirmed working by the user on another physical PC (2026-10-11 JST).
The original PC report has no confirmed root cause and is not a mandatory DEV-04 blocker. This does
not replace regression tests or exempt a newly reproducible defect. DEV-05 design/adaptive performance
work remains future scope.

## DEV-05 additional release matrix

- [ ] Real Windows/WebView2 JPG/PNG/WebP ↔ PDF, native Save As/folder and OS drop verified.
- [ ] Low-RAM physical Windows: repeat jobs/cancel/first preview, process memory, CPU and 100/150/200% DPI measured.
- [ ] Non-sRGB/professional color expectations reviewed; unsupported input restrictions are explicit.
- [ ] Scan-heavy/large-image corpus and unusual filesystem/disk-full/hard-crash recovery verified.
- [ ] Screen-reader/PDF text accessibility and supported browser codec matrix reviewed on target devices.

These production gates remain open. DEV-05 Linux GUI, Chromium and constrained-CPU evidence cannot
be labeled as Windows execution. Actual ad SDKs remain absent; the isolated NullAdProvider slot never
covers or gates the workspace. Development completion is separate from production-release approval.

## Continuing maintenance after milestone merge

- Required current-DEV scope, document safety, real output, privacy/security, regressions and CI must
  pass before merging; optional future improvements cannot excuse a known mandatory failure.
- A post-merge issue is reproduced, triaged, recorded and fixed through a normal fix/hotfix PR with
  regression/CI. Security, corruption or data loss is prioritized immediately.
- Nonblocking refinements remain in PDFNEKO_FOLLOWUP.md/status; merged features remain maintained.

## DEV-06 milestone gates (separate from full production release)

- [x] Official virtual text selection/copy and local search/highlights, no OCR claim.
- [x] Page edits/history/generation invalidate text/search, read-only dirty/source preservation.
- [x] Navigation and distinct fit/manual/100%/calibrated-print modes, local ruler reset and warnings.
- [x] JA/EN/KO, keyboard/focus, forced colors, narrow/HiDPI automated checks; shared Web/Desktop UI.
- [x] Bounded extraction/search/cache/DOM, cancellation and resource cleanup; measured before/after.
- [x] Latest bundled native build and 82 actual offline Linux checks passed.
- [x] Final full foundation gate: 233 TS /16 Rust /70 Browser, both frontend builds.
- [x] Source19928c1 hosted CI: 233 TS /16 Rust /70 Browser and both jobs PASS, no retry/flaky result.
- [x] DEV-06 PR #11 merged at bedc6b7; main CI passed.
- [ ] Actual Windows/WebView2/low-spec hardware, monitor/ruler and real screen-reader release matrix.

Nonblocking maintenance: richer semantic/column/vertical text support, corpus and soak expansion,
further contextual toolbar grouping. Current correctness, source safety, privacy, CI and required
regressions cannot be deferred. DEV-07 is covered below; installers and updater are not started.

## DEV-07 acceptance and release follow-up

- [x] Real vector text and embedded CJK/Latin fonts, explicit missing-glyph errors, supported source structure preserved.
- [x] Independent qpdf/Poppler actual glyph pixels/text/fonts plus PDF.js Unicode/coordinate validation.
- [x] Shared text/page history, draft protection, pre-save search/copy, raster output and native Save As.
- [x] Final hosted source42924e5:263 TS /16 Rust /83 browser, both Push/PR and native executable build; earlier Linux92 is historical.
- [x] Final added acceptance tests, design/JA/KO/EN narrow evidence and requirements review recorded.
- [x] Same-host/same-input baseline comparison and memory limits recorded in DEV_07_BENCHMARK.
- [x] Source42924e5 Push39923962459 and PR39923971350 passed without retries/flakes; Node20/DEP0169 absent.
- [ ] Final documentation-head CI, conditional Merge Commit and main CI: authoritative delivery tracked in PR #20.
- [ ] Production release: real Windows/WebView2, low-RAM hardware, physical IME and screen-reader matrix.
- [ ] Expand complex script/vertical text/overlapping-object reading order only with fidelity evidence.

The last two are explicit platform/longer-term release follow-up, not claims of completed testing.
Any reproducible output corruption, data loss, privacy violation or current mandatory failure remains
a pre-merge blocker. No DEV-08, source-text rewrite, installer or updater development is authorized.

## DEV-08 mandatory acceptance (in progress)

- [x] Durable scope/design; first real vector/image output and shared history/UI slice.
- [ ] Independent pixel/coordinate/order/alpha, corruption/error/cancel and page integration audit.
- [ ] All locales/responsive/forced-colors/keyboard/pointer/IME and actual native scope recorded.
- [ ] Bounded resource/matched performance and security/dependency/historical audits.
- [ ] Final frozen/format/lint/types/boundaries/TS/Rust/E2E/build/native/offline gates.
- [ ] Final Push+PR logs without retries/flakes, conditional Merge Commit/main CI, branch retained.

## DEV-16 security evidence

- [x] Verify revision 6, distinct user and owner credentials, and actual PDF permission bits.
- [x] Reopen a protected metadata save and confirm AES and permissions persist.
- [x] Check Info/XMP removal, reachable PDF structures and existing signature protection.
- [x] Complete offline native Save As and independent PDF reader checks.
- [x] Record the dependency audit and resource limits.
- [ ] Confirm the applicable exact-head GitHub checks and final Main results on the delivery PR.
