# DEV-07 actual interface comparison

Browser screenshots are actual automated synthetic-fixture sessions in EN/JA/KO, each at a wide
workspace and390px viewport. `native-text-editing.png` is the bundled Linux Tauri/WebKitGTK executable
inside an offline network namespace, not Windows. All show actual editor controls and glyph outlines.

Compared against `../../references/00_Overview.png` and the official design system: white/light-gray
surfaces, restrained blue actions, consistent labeled controls, contextual options and document-first
layout are preserved. The text mode entry shares the reading toolbar. Its inspector sits beside the
page on wide windows and below it on narrow windows, rather than covering PDF content/save controls.
New text uses actual embedded-font glyph outlines; this is not a decorative mockup.

Intentional differences: existing supported tools keep clear text labels instead of icon-only concept
controls; narrow layouts scroll vertically, and inspector focus can scroll the PDF above the viewport.
Thumbnails retain the user's visibility preference across resizing. No ad SDK or document overlay ad.
Actual Windows chrome is unverified; shared React styling does not establish native Windows behavior.

Remaining nonblocking polish: the inherited toolbar has several rows; future contextual grouping can
reduce density while preserving discoverability and keyboard access. More corpus/assistive-tech and
real Windows reviews remain useful. No current editor control is a nonfunctional placeholder.
