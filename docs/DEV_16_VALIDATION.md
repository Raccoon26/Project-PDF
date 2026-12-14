# DEV-16 validation

Base Main is `056d8ebb89f9e245e3807d4150f9f66c42992bd3`. Work is on
`dev/dev-16-encryption-permissions-metadata`.

| Check                             | Current evidence                                                                                                                                                                                                                        |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frozen install                    | Passed on scoped Windows Node 24.19.0 and pnpm 11.19.0                                                                                                                                                                                  |
| Focused TypeScript PDF-byte tests | Five passed, including DTD rejection, UTF-8 bounds, reference alias protection and QPDF/Poppler metadata removal                                                                                                                        |
| Focused browser E2E               | Eight passed on Chromium, including AES-256, wrong password, rotation, removal, legacy RC4 migration, empty user opt-in, metadata removal, signing restrictions and JA/EN/KO                                                            |
| Windows native build              | Packaged-assets debug build succeeded                                                                                                                                                                                                   |
| Windows workflow                  | Windows 10 Pro x64 build 19045 passed offline open, encryption, owner reauthentication, encrypted metadata Save As, metadata removal, rotation, explicit decryption, reopen and signature protection. Zero external URLs or page errors |
| npm and Rust auditing             | High-severity npm gate passed with the existing six moderate and one low advisory. Cargo audit passed with seven warnings and an unchanged Rust lockfile                                                                                |
| Full local gate                   | pnpm check:all passed 348 TypeScript, 18 Rust and 152 Browser E2E tests. Format, lint, type checks and both production builds passed                                                                                                    |
| Hosted delivery                   | The delivery PR records the exact branch and PR checks, allowed merge and final Main results                                                                                                                                            |

QPDF 12.4.2 checked synthetic output structure, revision 6, access roles, actual
permission bits and cleartext XMP. Poppler compared both rendered page hashes
and verified unchanged text through
encryption and decryption. PDF.js accepted the Unicode opening password and
reopened the interactive field with its value and appearance. Chrome PDFium
158 accepted the initial and rotated user passwords and loaded the decrypted
copy. Edge 159 accepted these same copies and displayed two pages. Both
external viewers kept an invalid password at the credential prompt. Acrobat
Reader was unavailable. The native workflow uses a local-only proxy.

Separate compatibility samples produced by native QPDF exercised AES-128
revision 4 and AES-256 revision 5. The browser authenticated them, edited
metadata and saved copies with the original encryption and user credentials.
The RC4 round trip and migration are automated in the Browser E2E suite.

The browser checks cover 390×844, 683×384, 1024×768, 1280×720, 1366×768 and
1920×1080, keyboard activation, 2× device scaling, forced colors and reduced
motion. Keyboard checks include composing Enter, Escape and focus on retry.
Physical touch, manual screen reader testing and low-memory hardware
remain environment coverage gaps. The first native automation run exposed a
race after picker closure. Waiting for the new file name and readiness fixed
the runner, and the successful rerun completed the same native operations.

On Windows, apply the [scoped setup](WINDOWS_DEVELOPMENT.md), then run:

```powershell
pnpm exec vitest run tests/integration/document-security.test.ts
pnpm build
pnpm exec playwright test document-security.spec.ts
pnpm check:all
pnpm audit:deps
```

For the native smoke test, use a Tauri debug build without bundling or a
development URL. Set `PDFNEKO_NATIVE_EXE` to the result inside the checkout
and run `node tests/native/windows_security.mjs`. The offline runner keeps
fixtures and proof in `.dev/test-output/windows-security/`.
