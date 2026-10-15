# Local editor fonts

Noto Sans CJK JP: official notofonts/noto-cjk commit f8d157532fbfaeda587e826d4cd5b21a49186f7c,
Sans/Variable/TTF/NotoSansCJKjp-VF.ttf. SIL OFL1.1, NOTO_LICENSE.txt. FontTools4.61.1 instantiates
weights400/700 (all axes pinned), names the static derivative PDFNeko Noto Sans CJK Regular/Bold,
and retains uncompressed TrueType files for reliable glyph-outline access. No glyph subset or outline simplification in
bundled assets. Japanese Han variants, JA kana/kanji, KO Hangul, Latin/fullwidth/halfwidth coverage.
Actual local PDF export embeds only used glyphs using @pdf-lib/fontkit1.1.1 (MIT).

Liberation Serif Regular/Bold/Italic/BoldItalic: installed Debian fonts-liberation, unmodified TTF,
https://github.com/liberationfonts/liberation-fonts. SIL OFL1.1, LIBERATION_LICENSE.txt. Latin alternative;
missing CJK glyphs are explicitly refused. The Serif license copy includes separate Debian packaging notices. Noto ships the exact pinned upstream Sans/LICENSE, with its embedded Adobe copyright/reserved name Source in NOTO_NOTICE.txt.

Fonts are bundled same-origin static assets, lazy-loaded only for text work. No remote runtime font
service or system fallback. CJK italic is an explicit12-degree oblique transform in both preview/output;
Serif uses actual italic/bold-italic masters. SHA256SUMS identifies exact distributed assets.

Earlier CFF WOFF/OTF experiments were rejected: fontkit CFF subset crash / independent Poppler invalid-font
warning. The validated TrueType path preserves all glyph coverage and has no such initial proof warning.
TrueType WOFF passes an embedding-only probe but stalls during glyph-outline preview; it is also rejected.
The two CJK TTF assets total43.55MB (plus1.52MB for Serif), lazy-loaded rather than on document open.
Those experimental files remain outside checkout in .toolchains/dev07-font-probes, never shipped.

Source SHA256: `240c9b83bf7b386edbae39995ae7e068ed4583f484d92e4a74c34158b5f27b1a`.
Reproduce offline with `python3 scripts/prepare-editor-fonts.py <pinned-source.ttf> assets/fonts`
and FontTools 4.61.1. The source was downloaded from the pinned commit, not a moving branch.
Glyph records are padded to four-byte boundaries without changing outlines. This is required because
fontkit 1.1.1 chooses short loca tables for small subsets and truncates odd byte offsets. Without this
padding, extraction/CMap checks passed but independent Poppler rendering omitted CJK glyphs. The
regression test now checks actual colored glyph pixels for all eight font/style combinations, plus
qpdf, Poppler extraction and embedded/subset/Unicode font flags. PDF.js baseline-coordinate checks
cover all rotations, nonzero origins, Crop, Resize and UserUnit.
