# Desktop updates and release design

Official distribution and update channel: **GitHub Releases for this repository**.
No third-party download backend, alternate mirror channel or document-processing service.
From v1.0, ship Tauri Updater even if Playwire approval is pending. A later signed release may
add approved isolated ads; approval failure must never gate PDF operation.

## Future lifecycle

1. Show local UI and restore local work without awaiting network.
2. Check GitHub-hosted latest metadata asynchronously with bounded timeout/cancellation.
3. Parse/validate version, supported platform/architecture and optional/mandatory policy.
4. Notify through localized UI. Offline, missing metadata or failures leave installed work usable.
5. Download to owned temporary storage with size/disk limits and an allowed GitHub asset destination.
6. Tauri verifies the artifact's signature against the trusted bundled public key. Bad/missing
   signatures fail closed; never offer install for an unverified file.
7. Reach a safe job/document checkpoint; obtain user consent where required, install and restart.
8. Reopen safely, handle failed installs, and document rollback/recovery procedures.

Online mandatory policy must not destroy unsaved work or prevent core offline use. Decide exact
UI/restart policy before implementation. Update metadata/asset hosts (including GitHub release
asset redirects) require an explicit least-privilege allowlist and bounded downloads.

## DEV-00 boundary

`UpdateProvider` declares check and downloadAndVerify; `VerifiedUpdate` exposes installation only
after the future native verifier succeeds. No actual updater plugin, endpoint, signing key, private
key placeholder or runtime network call is configured. `bundle.active=false` intentionally avoids
claiming a production installer. Application identifier/brand/icons are provisional development identity;
choose the final reverse-DNS identifier and platform upgrade continuity before first public release.

## Separate future release workflow

- Tag/version validation, full CI, licenses, SBOM and dependency security review.
- Windows and macOS artifacts, architecture matrix and native smoke tests; Linux support decision.
- OS signing/notarization plus **separate Tauri updater signatures**. Neither replaces the other.
- Signing private keys in protected GitHub secrets, never repository/files/logs; rotation/recovery plan.
- Emit GitHub Releases assets and `latest.json` mapping supported platform artifacts, versions,
  signatures and notes; test metadata and artifact consistency before publication.
- Protected release environment/manual review before publishing; least-privilege `contents: write`
  limited to the publishing job. PR CI stays `contents: read` with no signing secrets.
- Verify install -> update -> restart, offline startup and tamper rejection on real target systems.

`RELEASE_CHECKLIST.md` is the release gate. DEV-00 CI deliberately does not publish releases.
