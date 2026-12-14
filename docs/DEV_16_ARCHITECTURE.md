# DEV-16 architecture

Both platforms mount the same security workspace and instantiate a dedicated
module Worker via `WorkerDocumentSecurityEngine`. The existing local file
adapter supplies bounded ranges. The Worker receives the bytes once via a
transfer, and cancellation terminates it. The trusted result passes to the
existing Browser or native Save As adapter.

Build-time asset preparation verifies the QPDF JavaScript and WebAssembly
checksums and copies the upstream license notices. The raw module and binary
are fetched only from the application's own security asset directory. PDF
inputs, passwords, XMP and QPDF diagnostics stay out of requests. The static
site and packaged WebView run the same Worker and keep their existing policy.

QPDF handles the Standard Security Handler and in-memory rewrite. The Worker
reads the non-secret parts of its authentication report, authenticates before
mutating, and rejects warnings and unknown handlers. Document metadata uses
the bounded PDF graph and XMP parser. The existing signature graph and action
scan gate saving. The Worker reparses the result and compares the reachable
catalog and Info graphs, object sharing, page order and stream bytes. The
metadata path also checks the intended values and output revision count. The
encryption path verifies both credentials, exact restrictions and revision 6.

The same graph and policy apply to Desktop. The platform-specific native
write is streamed through the existing output handle. Cancellation or an
unsuccessful validation keeps the original and the draft metadata.
