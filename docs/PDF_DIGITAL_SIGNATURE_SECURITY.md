# Digital signature inspection and protection

The mutation Worker distinguishes unfilled signature fields, existing signature
dictionaries, declared certification and inconclusive inspection. Its report
remains separate from rendering. The current pipeline performs full PDF
serialization. Signed documents, documents with signature fields and ambiguous
historical signature markers remain readable with editing restricted. DocMDP and
FieldMDP details are informational. The app does not implement signature-preserving
incremental updates. Merge, Split and Save As obey the same restriction.

The local verifier accepts whole-revision detached CMS in `adbe.pkcs7.detached`
and `ETSI.CAdES.detached` with a single signer and SHA-256/384/512 under its
supported RSA PKCS#1 v1.5 and ECDSA algorithms. It checks the exact original bytes
outside the hexadecimal signature value. The byte range must start at byte zero,
leave one gap for the signature value and cover through the revision's EOF.
Later bytes are reported separately. An earlier matching revision provides no
decision on which changes its policy permits.

Certificate identity is displayed from the embedded signer certificate. The
signature match covers the bytes and public key. Certification trust, chain
construction, revocation and trusted timestamps remain unverified. The app
shows the certificate's validity interval and a CMS signer's recorded time
separately. Unsupported formats, malformed data and verification failures have
distinct results. For encrypted or unparseable inputs the viewer reports an
inconclusive state. No certificate, OCSP or CRL retrieval occurs.

The verifier uses bounded ASN.1 parsing with PKIjs and Web Crypto. Byte ranges
use safe integers and supported complete regions. The Worker permits one
contiguous verification buffer per checked signature, caps combined coverage
and terminates on source replacement or cancellation. Synthetic fixtures
exercise real detached CMS, a changed covered byte, an invalid range, malformed
CMS and multiple incremental signatures.

New certificate-based signatures and full PAdES validation require a separate
implementation. It would need safe PFX/PKCS#12 and private-key handling, CMS
construction, precise incremental writes, trust stores and policies, hardware
key support and trusted timestamps. Key material and passwords belong outside
the visual-signature library, logs and repository.

[PDF signature format and policies](https://opensource.adobe.com/dc-acrobat-sdk-docs/standards/pdfstandards/pdf/PDF32000_2008.pdf#page=475) ·
[PKIjs](https://pkijs.org/)
