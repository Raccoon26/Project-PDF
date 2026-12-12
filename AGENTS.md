# Repository instructions for coding agents

## Start every task

1. Read `PROJECT_MASTER_SPEC.md`, `PROJECT_STATUS.md`, `DEV_PROGRESS.md`, `ARCHITECTURE.md`.
2. Inspect `git status`, `git diff` (including staged changes), current branch and recent commits.
3. If work was interrupted, audit incomplete files/checks first. Do not immediately write new code,
   discard partial edits, redo everything or assume the previous agent finished.
4. Restore failing build/tests before new features. Repository state is the source of truth.
5. Cloud tasks already have isolated checkouts. Use the existing checkout; do not create a Git
   worktree unless the user explicitly requests one. Prefer a DEV branch (`dev/dev-00-foundation`).

## Product invariants

- Enforce **LOCAL-ONLY PDF PROCESSING**: user file → user device → user result file.
- Never add a PDF processing backend, user-document storage server or PDF-job database. OCR, Office
  conversion and supported signing stay local; no paid external API/server fallback or server GPU.
- Never transmit user documents or derived content/paths/names to an external service.
- All core PDF tools remain free, no signup or usage limits. Do not shrink requirements or delete
  existing features without user direction. Preserve the complete historical feature inventory.
- Prefer architecture improvements for performance issues, not feature removal.
- Desktop local work must remain independent of ads, updates and network availability.
- Never require ad viewing, restrict core tools due to ads, automatically watermark output, or introduce
  rating/review/share/promotion/login-request modals. All exposed settings must actually work.
- Ads/updater belong to `packages/network` and platform adapters, never PDF core. No sponsor ads.
- Official Desktop distribution/update channel is GitHub Releases; updater required from v1.0.
- No mobile implementation until separately requested. Do not introduce a production domain default.
- All user-visible copy belongs in ja/en/ko resources; avoid untranslated errors and new inline strings.

## Windows development storage

- Resolve `PROJECT_ROOT` with `git rev-parse --show-toplevel` before creating files. Stop local
  Windows setup if the checkout is on C: or D:. Keep new controllable development data inside
  that checkout and store generated Windows data under the ignored `.dev` directory.
- Reuse installed tools in place. Use the process-scoped Windows setup script for build caches,
  temporary files, browser profiles and test output. Review installer destinations and prerequisites
  before launching them. A test that would newly install components on C: or D: needs a separate
  compliant environment. Record OS-managed registration and logging separately.
- Reuse verified installers, tool caches and VM media. Keep one verified setup per release,
  architecture and variant. Preserve test evidence and record the reason for retaining large VM disks.
- Measure project size at the start, around substantial downloads or builds, and at the end. Aim
  for 10–15 GB of ordinary development data and report VM storage separately. Investigate growth
  above 20 GB, make a detailed inventory above 25 GB, and prioritize safe cleanup above 30 GB.
  Review cleanup above 50 GB and obtain user approval for operations projected to exceed 100 GB.
- At each DEV close, inventory costly and duplicate outputs, preview cleanup, remove verified
  disposable data where permitted, measure again, record retained evidence and rerun relevant builds
  and checks. Retain caches that the next development task can reuse.
- Remove only verified disposable project output. Before recursive moves or cleanup, validate
  the resolved path, reject reparse points and check that the data is idle. Preserve source,
  user files, commits, recovery checkpoints and unique evidence. Use the documented session
  cleanup and fresh-clone workflow in [Windows development](docs/WINDOWS_DEVELOPMENT.md).

## Implementation and tests

- Keep strict TypeScript, explicit public APIs, minimal `any`, small modules and platform isolation.
- Rust domain forbids unsafe code. Any future justified unsafe adapter needs a documented safety
  invariant and focused review/tests; never relax workspace policy casually.
- Dependency additions need a documented reason, license/security review and lockfile changes.
- New features include meaningful tests, docs and regression consideration. Use
  `docs/TESTING.md` and update `docs/REQUIREMENTS_COVERAGE.md` every DEV.
- Build UI with the shared [component system](docs/design/DEV_12A_COMPONENT_SYSTEM.md)
  and [interaction guidelines](docs/design/DEV_12A_INTERACTION_GUIDELINES.md).
  Preserve common focus, busy-state, keyboard and reduced-motion behavior.
- Review toolbar placement and token states for changed controls. Record stable
  control identifiers, localized accessible names and observable action outcomes
  in the [control coverage](docs/design/DEV_12B_CONTROL_COVERAGE.md). Test keyboard,
  applicable touch, JA/EN/KO, narrow windows, immediate feedback and pending/error
  paths. Retain synthetic visual evidence and compare UI and PDF performance for
  changes to layout or rendering.
- Do not claim fixture scaffolding or a policy microbenchmark as PDF functionality/performance.
- No whole-document copies, unbounded queues, all-page rendering or uncancellable long jobs.
- Production CSP/permissions must remain narrow. Do not disable assertions, signature/checksum/TLS
  verification or security checks merely to get a green result.

## Before completion

Self Review -> Build -> Tests -> Regression -> Git diff review.
Run the README commands relevant to the change; `pnpm check:all` is the full foundation gate.
Distinguish passed, failed, skipped, unrun and environment-blocked checks. Never mark a DEV DONE
while required tests fail. Update status/log/requirements coverage to match actual repository state.
Inspect staged diffs for secrets, generated build outputs, large fixtures and unrelated changes.

Document the owner-approved release scope and the evidence for each supported environment.
Carry untested compatibility cases forward explicitly. Verify the source and checksum of any
reused installer, and verify the actual GitHub rules and checks before merging. Publication
authorization does not count as a GitHub review.

Use conventional commits: feat/fix/perf/refactor/test/docs/build/ci/chore, with useful scopes.
Run relevant tests before each logical checkpoint; avoid both one meaningless giant commit and
unnecessary micro commits. Keep main stable; never force push main. Normal DEV branch pushes
are allowed when requested/authorized and write access works; do not bypass denied credentials.

## Interruption and resume

Before likely interruption, update `PROJECT_STATUS.md` and `DEV_PROGRESS.md` with:
current DEV/state, branch, completed changes, failing/unrun checks, running processes,
concrete next commands, blockers and the last verified checkpoint. Do not write secrets.
On “이어서 해줘”, follow `docs/RESUME.md` in order. Inspect before trusting old summaries.
Partial edits must be reviewed, preserved and continued rather than blindly replaced.

## Continuing maintenance after merge

A merged DEV is a completed milestone, not permanent feature retirement. Reproduce and assess new
issues, record impact in an issue/progress document, and use a normal fix/hotfix branch with regression
checks and a reviewed PR. Prioritize security, document corruption and data loss without waiting for
another DEV. Required current-DEV behavior, save safety, privacy, regressions and CI are pre-merge gates;
never defer them as “future polish”. Track nonblocking UX/performance/compatibility improvements
separately. Completion does not authorize starting the next DEV or publishing a release.
