# Production release checklist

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
