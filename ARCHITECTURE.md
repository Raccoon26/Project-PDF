# Architecture

Status: DEV-00 foundation. Design obligations for later DEVs are explicitly distinguished
from implemented contracts. See `PROJECT_MASTER_SPEC.md` for the complete feature inventory.

## Repository and dependency direction

```text
apps/web                 Astro static pages + React island (no server adapter)
apps/desktop             Vite React assets + Tauri 2 native shell
packages/ui              shared shell, design tokens, locale switch (no engine)
packages/i18n            typed ja/en/ko resources and preference resolution
packages/core            local job/cancellation/resource contracts
packages/pdf-core        library-neutral engine/source/sink contracts -> core
packages/network         optional ads/update contracts and failure isolation
packages/seo             pure localized routes/metadata -> i18n
packages/config          shared strict TypeScript configuration
packages/testing         small reusable test contexts -> core
crates/pdf-domain        dependency-free Rust budget/cancellation/I/O contracts
scripts                  boundary enforcement and static build/validation utilities
```

Apps compose adapters. UI may call typed domain use cases in later DEVs; it must never import
engine internals. Engine adapters implement contracts and are selected by explicit capabilities.
PDF.js is a planned renderer, not an installed DEV-00 engine. Business logic should stay shared;
platform-specific I/O, workers, caches, Tauri commands and native kernels belong in adapters.
Rust and TypeScript contracts are currently parallel design boundaries, not a claimed generated
IPC protocol. When IPC arrives, version/validate schemas and add cross-language compatibility tests.

## Document boundary (non-negotiable)

```mermaid
flowchart LR
  Input[User-selected local source] --> Core[Local domain and job orchestration]
  Core --> Engine[Worker/WASM or native Rust adapter]
  Engine --> View[Local rendering/edit state]
  Engine --> Output[Local Save As sink]
  Shell[Application shell] --> UI[Shared UI]
  Shell --> Optional[Optional service supervisor]
  Optional --> Network[Ads / GitHub update metadata and assets]
```

There is deliberately no edge from documents/core to network. No upload, cloud OCR, server GPU,
remote storage or conversion fallback. Network APIs accept placement/version metadata only,
never document buffers, handles, filenames, paths, text, thumbnails or annotations. No telemetry
is shipped; future opt-in telemetry must exclude all document-derived data and be independently reviewed.

`pnpm lint` parses core source to reject network/platform entry points and unwanted dependencies;
security tests verify that guard detects forbidden changes. This is a development guard, not a
sandbox proof. Do not bypass it via aliases, computed properties, transitive dependencies or FFI.
Native domain crate has no dependencies and forbids unsafe code. Future adapters require explicit
security review, narrow permissions and negative tests against exfiltration.

## Offline and optional-service lifecycle

Desktop frontend assets are bundled; startup does not await a network request. DEV-00 ships no
ad or updater SDK, and the UI uses only packaged assets/fonts. `NullAdProvider` is request-free.
`runOptionalService` bounds asynchronous failures/timeouts and aborts its signal; callers must
start it after local UI readiness, never inside a PDF job or on the UI thread with synchronous
CPU work. An SDK that ignores abort may continue internally: its future adapter must clean up
or be terminated in a separate view/worker. No shared job queue or semaphore with PDF work.

Future offline features include open/edit/save/merge/split/compress/convert/OCR/batch. Package
required WASM, codecs, fonts and models or provide an explicit verified local model installation
flow before offline operation. Missing models must never silently trigger a network request.
Web IndexedDB/Cache API and service-worker caching require later retention/quota/version/eviction
policies. DEV-00 Web is static but not an offline-installed PWA.

## Memory, concurrency and cancellation

`LocalDocumentSource.readRange` reads bounded ranges; `LocalOutputSink` writes chunks and
supports commit/abort. Sources do not expose an entire-document read. Native reads fill a
caller-owned bounded buffer. Future source adapters must validate offsets, integer overflows,
short reads, source lifetime and resource budgets. Handles close deterministically.

Every long operation receives cancellation and memory/concurrency/queue limits. Current
validation rejects nonpositive, noninteger, unsafe or infinite budgets. This does not yet enforce
allocations or implement a scheduler. Later schedulers must enforce limits at admission and
inside workers, implement backpressure, cancel pending/running jobs and report progress without
leaking document data. Rust cancellation clones share an atomic flag tested across threads.

Web: Workers offload compute; WASM/SIMD with feature detection; WebGPU is optional. Transfer
ownership of buffers rather than copying; stream/chunk data; lazy pages with viewport virtualization
and bounded decoded/render caches. Never render thousands of pages simultaneously.
Desktop: Rust workers, bounded multicore parallelism, streaming, suitable memory mapping after
review, CPU detection and optional GPU with a CPU fallback. Benchmark representative large inputs;
protect UI responsiveness, time to first page, peak memory and cancellation latency.

## Advertising isolation

Providers are Google AdSense (Web) and Playwire (Desktop), never direct sponsorships. The shared
shell includes a hidden, empty footer slot; future visible ads reserve their own bottom row so
no content is covered. No ad is loaded or promised by the current placeholder.

Before SDK integration, confirm provider policy and ability to isolate third-party scripts.
Third-party code must run in a separate restricted origin/view with no access to document DOM,
local files, worker channels or Tauri capabilities. Desktop ad view gets zero file/IPC permissions;
only explicitly typed placement messages cross to shell. Web ads cannot be placed as unrestricted
scripts beside document memory. If a provider cannot support the isolation, integration is blocked
pending design/provider review. Approval delays do not block core release; later signed updates can add it.

## Updates and distribution

See `docs/UPDATES_AND_RELEASES.md`. Official channel is GitHub Releases; from v1.0 use the
Tauri updater with trusted public key and verified signatures. DEV-00 declares channel/policy and
check/downloadAndVerify/installAndRestart contracts only. No endpoint/public key placeholder is
passed to an active plugin. Unsigned packages must never become `VerifiedUpdate` in a real adapter.
The TypeScript interface is not a cryptographic guarantee: verify in native code and test tampering.
Offline startup is unconditional. Online mandatory updates do not destroy unsaved state or
permanently gate offline work. Ads and updater do not import local domain packages.

## Security and storage

- DEV-00 main capability grants no privileged IPC; no shell/filesystem/network/updater plugin.
- Production Tauri CSP uses self assets, native IPC only, no frames/eval/inline scripting. Vite dev
  CSP permits local HMR and inline dev styles only; never copy it to production.
- Web build hashes exact Astro inline bootstrap/style content into Cloudflare `_headers`.
  No `unsafe-inline`/`unsafe-eval`. Build changes regenerate hashes. Host must serve these headers;
  another host must implement equivalent response headers. Smoke tests exercise the built CSP.
- No external navigation feature exists yet. Future links require an HTTPS hostname allowlist
  and the system browser through a restricted native adapter; block arbitrary/custom schemes,
  credentials, redirects to unapproved origins and in-app remote navigation.
- Future Save As uses a user-selected destination, owned unique private temp files, bounded disk
  usage, flush/atomic rename where supported, cleanup on failure, recovery on crash. Never overwrite
  original files by default; never delete temp paths the application did not create.
- Treat parsers, embedded scripts, links, fonts and compressed content as hostile. Disable PDF
  JavaScript/actions; constrain decompression, pixels, object counts, recursion, CPU and memory;
  validate malformed/encrypted files and use recoverable typed errors mapped to i18n messages.
- `pnpm audit` and Cargo audit instructions are available; lockfiles are committed. Dependency
  upgrades require vulnerability/license review, tests and immutable fixtures; no unchecked WASM download.

## i18n, static SEO and configuration

Japanese/English/Korean resources are the source of all visible copy. Web locale URL wins;
entry route chooses saved preference then browser languages, with English fallback and visible
language links without JavaScript. Desktop initially uses stored preference then WebView's OS/browser
language list; manual selection persists where storage is allowed. Storage denial is nonfatal.
Future plural/interpolation additions must remain typed and tested. Fonts use system fallbacks,
so scripts/fonts are not remotely fetched. Native brand/window title is product identity metadata.

`SITE_URL` -> `CF_PAGES_URL` -> localhost determines origin. Reject non-HTTPS nonlocal origins,
credentials and paths/query/fragments. Static landing pages include title, description, canonical,
reciprocal hreflang and x-default; sitemap uses the same helper. Tool slug helper supports
`/{locale}/pdf/{tool}/`; `ToolSeoContent` reserves guide/FAQ/privacy/related-tools content.
JSON-LD serialization escapes script breakouts, but no fictitious tool/FAQ schema is published.
DEV-00 remains noindex. No API server or runtime secret is required.

## Mobile boundary

No mobile code or targets exist. Shared UI uses web primitives; local domain contracts use
capabilities and bounded data, not desktop paths. Future Tauri mobile/native adapters can reuse
appropriate viewer, scan, signature, annotation, small processing and OCR flows. Huge file/folder
workloads may stay Desktop-only. Mobile permission, camera, lifecycle and battery policies remain
future design work; no browser or Desktop guarantee implies mobile readiness.

## Validation boundaries

Unit/integration/component/security tests verify current contracts and shell. Browser tests use
built static assets (including CSP) and Desktop shared frontend in offline mode. Native Cargo
checks compile real Tauri, not a mock crate. Native GUI interaction and signed Windows/macOS
packaging remain distinct release checks; frontend browser tests do not claim native PDF functionality.
