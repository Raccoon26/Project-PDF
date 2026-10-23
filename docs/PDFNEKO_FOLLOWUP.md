# PDFNeko UI/UX follow-up

## Current DEV-07 correction is a merge gate

The2026-10-23 [CI recovery](DEV_07_CI_RECOVERY.md) addresses confirmed design/stream CI failures and
deprecated Action/bootstrap behavior. These are current blocking work, not future polish. Keep
physical Windows/WebView2/OS IME/screen-reader/long-soak follow-up separate from actual CI correctness.
New native build observation: absent MSVC link.exe blocks local Windows validation; distinct Rust lib
target naming resolves the PDB filename collision in configuration, with compilation verification pending.

Nonblocking upstream maintenance: retain visible RustSec INFO findings for Linux GTK's unused
VariantStrIter API (RUSTSEC-2024-0429) and build-time proc-macro-error (RUSTSEC-2024-0370). Re-audit
reachability before adding GLib variant-string iteration and evaluate a coordinated compatible native
stack update; do not force an incompatible GLib major upgrade or silence audit findings.

The user confirmed on 2026-10-07 that the recently discussed PDFNeko UI/UX principles guide future
work, but DEV-01 must not be rebuilt or rolled back to apply a broad redesign.

DEV-01 keeps its existing read-only viewer architecture and task-first toolbar, bounded thumbnail
sidebar, document workspace, modest privacy message, localized errors, focus treatment and responsive
controls. No decorative dashboard, marketing hero, real ad or fabricated download route was added.

The detailed PDFNeko agreement is not present in the current repository/conversation context.
Do not invent a palette, mascot, layout specification, brand assets or application identity decision.
At the next UI DEV, import/reference the agreed source, map it to these components and propose the
smallest migration consistent with that agreement. Keep PdfViewerEngine, controller, local sources,
security boundaries, offline behavior and regression coverage intact.

Potential follow-up areas to assess against that agreement: toolbar density/grouping, accessible
navigation on narrow screens, final brand assets, empty states and translation wording. These are
review topics, not newly invented mandatory PDFNeko requirements. Production domain, bundle identity
and signing changes belong to release planning and must not be inferred from the brand name alone.

## DEV-02 accepted direction and incremental application — 2026-10-08 JST

The user's DEV-02 request now supplies the design principles: zero-learning task flow; roughly
90% professional productivity tool and 10% subtle cat identity. DEV-02 keeps the existing viewer,
adds labeled contextual page actions, selected count, Undo/Redo, Save a Copy, explicit progress/
cancel/errors and dirty dialogs. Secondary move controls live under More Page Actions. PDFNeko
wordmark has one small outline cat; no repeated mascot, animation, gradients, floating cards or
ad SDK. Open is the dominant empty-state button; local privacy remains visible.

The earlier note about the missing detailed agreement was accurate for DEV-01 and is superseded
for these supplied principles. Final production identity/signing/marketing artwork and a broader
responsive layout redesign remain separate work. Do not rebuild completed core logic for design changes.

## DEV-03 incremental application / future obligations

Merge/Split use labeled tools, primary open/save actions, optional page arrangement, bounded preview,
output names/counts and cancel/error feedback. The working viewer is retained. No promotional/rating/
review/share/login modal or automatic watermark is allowed. Assess toolbar density and physical-size
zoom in later DEVs without rebuilding domain logic. Actual Print Size, crash recovery, Windows Setup.exe
plus Portable, auto-start OFF and explicit file-association opt-in are preserved in the master spec.
The everyday UX/utility target is better than Acrobat for ordinary tasks, not an assertion of current parity.

Local-only is now explicit: every PDF operation stays on the user's device, never a processing server.
Core work cannot require ad viewing or gain a watermark due to free use/ad failure. Settings must
actually work and have functional tests; do not add decorative settings. These obligations apply to
future designs without rebuilding the working DEV-03 composition core.

## After DEV-05: continuing maintenance (2026-10-13 policy)

Merge completes a milestone's mandatory scope, not the lifetime of its code. New correctness,
save/data-loss/security regressions receive reproduction, severity/impact documentation and prompt
fix/hotfix PRs with regression and CI. Mandatory DEV-05 failures must not be deferred here.

Nonblocking follow-up beyond this milestone: broaden color-managed input support (PNG ICC/CMYK/
wide-gamut profiles) with independent fidelity evidence; extend adversarial/scanned large-image corpus;
profile larger batches and browser process memory on physical low-spec Windows; refine inspector/tool
layout through usability feedback; extend screen-reader/PDF text accessibility in its dedicated scope.
Windows/WebView2/physical HiDPI and filesystem release matrix remain unverified until actually run.
Existing crash recovery, signed installers/updater and expanded PDF structure compatibility obligations
remain tracked, not implicitly delivered by DEV-05. Do not start DEV-06 without separate instruction.

## DEV-06 continuing maintenance

Reading controls reuse the official DEV-05 system, compact font sizing with 40px control targets,
progressively revealed search/calibration, and measured workspace height. [Actual screenshots and
reference comparison](design/evidence/README.md) separate intentional differences from future polish.
Nonblocking work: further toolbar grouping, complex-column/vertical text semantics and PDF/UA, larger
font/corpus coverage, long memory soaks, real assistive technology and physical Windows/WebView2/ruler
checks. No OCR, installer, updater or DEV-07 implementation is authorized. Any reproducible corruption,
security issue, incorrect saved output or mandatory current regression is a fix gate, not future polish.
Web drag/drop and earlier one-PC download reports are not presumed bugs: users confirmed normal
operation elsewhere; existing real input/download regressions remain required.

## DEV-07 continuing maintenance

DEV-07 is now authorized and supersedes older authorization notes above. Scope is newly added text,
not advanced editing of source text. Refinements after the mandatory gate include broader script/
regional Han/vertical text coverage, richer reading-order semantics, extended memory soaks, and actual
Windows/WebView2/OS IME/manual screen-reader/low-spec verification. These do not excuse any current
PDF/font corruption or regression. Static font padding and independent glyph rendering tests remain
required when refreshing font assets or the subset library. No next milestone or installer is implied.
