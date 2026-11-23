# Windows Desktop BETA-02

This release hardening pass preserves DEV-00–08 and the `io.github.raccoon26.pdfneko`
per-user application identity. The base is Main `754d6e67e562ce84a9f111213a480ca75af1482d`
and the work branch is `dev/windows-beta-hardening`. The existing
[beta.1 prerelease](https://github.com/Raccoon26/Project-PDF/releases/tag/v0.1.0-beta.1)
remains the comparison baseline.

## Packaging baseline

The published `beta.1` package is 325,371,554 bytes (310.30 MiB), with SHA-256
`ccb069c4c9ff3b5b407d55d7495ec09a2584b6724cb566428bfc561af6867616`.
The extracted files and the build tree provide independent measurements.

| Component                              | Baseline bytes |
| -------------------------------------- | -------------: |
| Complete NSIS setup                    |    325,371,554 |
| Solid compressed stream                |    325,316,254 |
| Microsoft standalone WebView2 payload  |    294,099,168 |
| Tauri PE including compressed frontend |     34,194,432 |
| App-local Visual C++ DLLs              |      2,035,520 |
| Third-party notices                    |        544,870 |
| Uncompressed editor font directory     |     45,084,187 |
| Uncompressed compiled JavaScript/CSS   |      6,165,572 |
| Uncompressed PDF.js WASM               |      1,543,489 |
| Uncompressed PDF.js CMaps              |      1,167,747 |
| Uncompressed PDF.js standard fonts     |        798,046 |
| Uncompressed PDF.js ICC profiles       |         15,017 |

The frontend asset rows are pre-embedding sizes, so they are already represented in the Tauri
PE row after Tauri's compression. The NSIS stream is solid LZMA (8 MiB dictionary).
A per-file compressed byte count cannot be derived from its file listing. The extracted
installer contains no PDBs, fixtures or developer tools. The candidate frontend audit found
222 files, no source maps and no byte-identical duplicates. The full CJK fonts, PDF.js maps,
standard fonts, codecs and ICC profiles retain their validated coverage.

Thin LTO at optimization level 3 produced a 325,434,498-byte offline trial and a
29,188,192-byte online trial. The online trial contains the 1,826,528-byte Microsoft-signed
Evergreen bootstrapper. The comparison holds the app and project assets fixed and shows the
different runtime delivery cost. Size-optimized release settings and the exact delivery
candidate are measured separately.

The size-focused profile (`opt-level = "s"`, Thin LTO and symbol stripping) reduced the
application PE to 31,817,728 bytes and the offline trial to 325,011,765 bytes (309.96 MiB).
The exact standalone Microsoft payload digest stayed the same.

## Save transport and quality

Windows Save As now sends each bounded 256 KiB view to the existing local native command
as bytes. The pending native-selected grant ID travels separately in IPC metadata. The fallback
transport also accepts a bounded numeric array when Tauri cannot use its custom protocol.
Grant authorization, output format checks, size limits, cancellation and no-clobber publication
remain in the native output path.

A 9.76 MB synthetic 100-page PDF exercised 38 real native output chunks with a local
network-blocking proxy. The first paired trial saw the measured chunk requests drop
from 2,294.8 ms to 760.2 ms in total. The picker-response-to-publication interval was
4,908.1 ms for beta.1 and 1,065.5 ms for the trial. These are single observations, with
background compilation and emulation varying between runs.
Both outputs reopened and had the same SHA-256
`4730bd3f3321be3c4b518bbaaa871633c7d911535f295ec122ba27a073f607e6`.
The full acceptance evidence uses the release candidate separately.

## Reproduction and evidence

Use the process-scoped [Windows setup](WINDOWS_DEVELOPMENT.md). The benchmark reports live in
`E:\PDFNeko-Dev\benchmarks`, integration fixtures and local tools live in
`E:\PDFNeko-Dev\artifacts\beta02`, and native output lives in `E:\PDFNeko-Dev\test-output`.
Keep new package variants in distinct output directories. The default package includes the
Microsoft-signed Evergreen standalone runtime. The optional online trial requires an Internet
connection if the runtime is absent. PDF processing remains local with either delivery mode.

The current release gates are in [the checklist](../RELEASE_CHECKLIST.md).
