# Synthetic digital signature fixtures

The approval and certification PDFs were signed with .NET `SignedCms` using a
disposable, self-issued RSA-2048 certificate named PDFNeko Synthetic
Certificate. The signing key existed only in process memory. The fixtures
contain synthetic page text, public certificates and detached CMS signatures.
`SignedCms.CheckSignature(true)` independently verified each signed byte range.
The certification fixture includes DocMDP level 2 and a FieldMDP reference.
`empty.pdf` contains an unsigned signature widget. None of the files contains
real identity material or private keys.

`multiple.pdf` keeps every byte of `approval.pdf` and appends an incremental
revision containing a second, independently verified detached RSA/SHA-384
signature. Both signatures use disposable self-issued certificates.
