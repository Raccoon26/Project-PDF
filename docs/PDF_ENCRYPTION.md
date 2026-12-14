# PDF encryption

Open **PDF security** and choose a local PDF. To protect a document, enter an
opening password and a distinct owner password, confirm them, and save a copy.
The opening password allows document viewing. The owner password authorizes
changing protection and editing document metadata. Both credentials allow PDF
viewing. Choose **Allow opening without a password** to make opening optional
while keeping owner protection. Choose **Remove encryption** and confirm to
save an unrestricted copy. The app asks for the current owner password on
every protected save.

| PDF security format                                       | PDF security workspace                                                                                                 |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Unencrypted PDF 1.x                                       | Inspect, edit metadata and save with AES-256                                                                           |
| Standard RC4, revisions 2–3                               | Authenticate, inspect, explicitly remove protection or migrate to AES-256. Metadata saves copy the original protection |
| Standard AES-128, revision 4                              | Same owner-authorized workflow for uniform AES crypt filters                                                           |
| Standard AES-256, revisions 5–6                           | Inspect, rotate or remove passwords, change restrictions and save metadata while preserving protection                 |
| Mixed or unknown filters, certificate encryption, PDF 2.0 | Protected rewrite outside this workspace's support                                                                     |

New encryption uses AES-256 with Standard Security Handler revision 6. The
application accepts well-formed UTF-8 passwords up to 127 bytes. Each external
reader's password entry and Unicode behavior can differ. Use long, distinct
passwords and keep the owner password available for future changes.

Existing encrypted documents remain available through the PDF.js viewer for
supported reading and search. Authenticated metadata edits are applied in the
security workspace. Page changes, merge/split, form filling, annotations and
compression use their existing protected-document gates. Known or ambiguous
digital signatures, certification, locks, XFA, foreign streams and unsafe
actions restrict rewriting. Encrypted inputs with multiple detected revisions
are restricted because historical signature preservation is unverified.

Web uses a browser download and Desktop uses native Save As. This work uses
locally bundled assets, including in a packaged Desktop session. See the
[limits and threat model](DEV_16_SECURITY.md) and [validation record](DEV_16_VALIDATION.md).
