# DEV-16 security and dependencies

QPDF 12.4.3 supplies standard authentication and AES-256 encryption. The pinned
`@wasm-zoo/qpdf` 0.1.2 package supplies the single-threaded WebAssembly build
with QPDF native cryptography, zlib and libjpeg. `BUILDINFO.txt` identifies
upstream commit `ef1d5e746fff340928cbc8ee4dffe82074abbbc7`. Its upstream license
is Apache-2.0. The package includes its MIT wrapper license and the bundled
libraries' redistribution notices. The product uses the bare core through
its own same-origin Worker. Saxes 6.0.0 (ISC) and `xmlchars` (MIT) parse locally
without XML DTDs, external entities, remote retrieval or executable instructions.

Credentials live in password fields and the short-lived local job. The Worker
uses fixed MEMFS paths and a fixed argument list containing the job file path.
The job JSON carries credentials in memory without native process arguments,
environment variables, logs or real temporary files. Crypto requires the
platform secure random generator. QPDF diagnostics and the key or recovered
password fields are excluded from the Worker response. Byte buffers are
cleared when owned by application code. JavaScript strings, garbage-collected
copies, WebAssembly/pagefile behavior and OS-level RAM erasure are outside
application guarantees.

Input is capped at the lesser of 32 MiB and one seventh of the device budget,
approximately 13.7 MiB on the conservative tier. Writes are capped at 40 MiB.
The pinned Wasm bundle has a finite 512 MiB linear-memory maximum and jobs
expire after 90 seconds. XMP packets are capped at 1 MiB, depth 32 and 16,384
elements and attributes. Limits protect the current session along with an
isolated Worker, which the UI can terminate. The 512 MiB maximum describes the
module limit and does not predict browser process RAM on a particular device.

The 12.4.3 upstream fixes include a malicious PNG predictor issue and an object
stream use-after-free. The upstream 12.4.4 notes track parser availability fixes
for deep dependencies, an empty RC4 key, form-parent traversal and name trees.
QPDF jobs avoid disabling recovery, raw-key options, in-place replacements,
linearization checks and arbitrary user-specified commands. Recovered or
warning-bearing output is rejected. A crafted input can still cause the
isolated parser to trap or time out. Recheck the residual advisories when a
fixed build is available. [Stable QPDF notes](https://qpdf.readthedocs.io/en/stable/release-notes.html) · [Upstream 12.4.4 notes](https://qpdf.readthedocs.io/en/latest/release-notes.html) · [WASM package](https://www.npmjs.com/package/@wasm-zoo/qpdf/v/0.1.2)

The regular viewer and existing mutation workers retain their own protection
checks. This feature uses the established CSP and Tauri permissions. The
network boundary covers document content, metadata, local filenames, paths,
authentication roles, plaintext bytes and credentials.
