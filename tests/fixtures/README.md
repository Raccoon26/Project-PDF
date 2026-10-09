# Synthetic PDF corpus

Run `pnpm fixtures:generate`. Generated files are ignored; `generated/manifest.json` records their hashes/sizes.
`scripts/generate-fixtures.mjs` creates 1/12/100/500/1000-page documents, mixed sizes/rotations,
Japanese/Korean/English embedded-font text, invalid/truncated/corrupted files, excessive dimensions
and a JavaScript OpenAction security regression. All content is synthetic and contains no personal data.
Generation uses pdf-lib and fontkit (MIT), test dependencies only. Creation timestamps mean hashes may
change between regenerations; provenance is the generator, dependency lock and local manifest.

`source/password.pdf` is our generated 1-page fixture encrypted using qpdf 12.2.0:

```sh
qpdf --encrypt viewer-test owner-test 256 -- tests/fixtures/generated/pages-1.pdf tests/fixtures/source/password.pdf
```

Both passwords are public test data. This small committed binary keeps password fixture generation out of ordinary tests. DEV-03 CI
installs qpdf separately for independent output validation.
`source/PDFTestSubset.otf` is a renamed subset of Debian fonts-noto-cjk's NotoSansCJK-Regular.ttc,
font index 0, limited to the generator's sample text with fontTools subset. The upstream SIL OFL
and Debian copyright notices are in `source/FONT_LICENSE.txt`. No proprietary fonts are included.

Keep committed fixtures tiny, generated or licensed and attributable. Never commit customer PDFs.
Heavy/scanned/GB-scale corpora require separate opt-in download, license, hash and storage budget
per `docs/TESTING.md`. Lightweight 1000-page fixtures prove bounded rendering, not GB-scale capacity.

DEV-02 adds synthetic metadata, text/link annotations, AcroForm, outline, repeated content and
Unicode/long filename fixtures. Preservation-capable cases keep text/vector/geometry/metadata;
unsupported structures must be detected and left view-only, never silently dropped. JA/KO embedded
font round-trip is independently decoded with PDF.js in integration tests. Generated binaries and
manifest stay ignored; only tiny licensed source inputs and generators are versioned.

DEV-03 adds 20/50-page workload sizes and `office-like.pdf`: generated text/metadata, ViewerPreferences,
Lang, named internal destination, URI link, basic outline and Roman labels. It is not a proprietary
Word/Office export. Browser tests validate Merge and reordered Split content/reference mapping with
PDF.js, plus qpdf syntax checks. Existing integration fixtures cover additional unsafe catalog,
AcroForm appearance/signature classifications, malformed graphs and annotation relationships.
