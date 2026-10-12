# Interruption / resume protocol

Usage limits may interrupt any command, edit, build or commit. Repository state wins over chat memory.
On “이어서 해줘” (continue), use the existing checkout and this exact order:

1. `git status --short --branch` — identify branch and partial/untracked files.
2. `git diff` and `git diff --cached` — audit both working tree and staged changes.
3. `git log -8 --oneline --decorate` — identify actual checkpoints; do not duplicate commits.
4. Read `PROJECT_STATUS.md`.
5. Read `DEV_PROGRESS.md`.
6. Identify the current DEV and its state; also read master spec, architecture, AGENTS and coverage.
7. Restore tool activation/dependencies as needed, then `pnpm build` and native `cargo check --workspace --all-targets --locked`.
8. `pnpm test`, `pnpm check:rust`, then relevant browser/regression checks (or `pnpm check:all`).
9. Classify failures/incomplete work: code defect, unfinished changes, missing tools, network/credential
   blocker or stale documents. Restore build/test before adding features.
10. Continue the existing implementation at the first unmet requirement. Do not start over because
    files are partial; do not assume completion because a file/commit exists.

Inspect active processes and logs before relaunching; do not kill unrelated services. If a lockfile
was being written, validate it with frozen installation before relying on it. Never reset user work.
Document contradictory findings and correct status after verifying the actual state.

## Checkpoint template

```text
DEV / branch / state:
Last tested commit (git log, not an assumed hash):
Completed changes:
Uncommitted/partial changes:
Commands passed (date, versions, results):
Commands failed / skipped / still running:
Local environment activation / services / logs:
Concrete next command and expected result:
Blocker requiring outside action:
Requirements coverage reviewed:
```

Update both status/progress before interruptions and at logical checkpoints. Store logs outside Git
or in ignored output directories, with sanitized summaries in `docs/VALIDATION.md`. Do not claim
remote CI, publishing, release signing or fresh-machine restoration without evidence.

## Latest DEV-05 handoff — 2026-10-13 JST

DEV-05 implementation/validation DONE. Source checkpoint 452cc1ecb5a0bf862bf81278cf272651bfc61961;
remote 0cb5a77c42aef3187e322204116078cd9e2a9022 was verified and all four hosted push/PR checks passed.
PR #10: https://github.com/Raccoon26/Project-PDF/pull/10. First inspect whether it is already MERGED;
if so do not duplicate the PR or restart DEV-05. Verify merge SHA/main ancestry and preserve DEV branch.
If still open, the final documentation checkpoint follows 0cb5a77: check its exact-head CI, remote SHA
and mergeability before the already-authorized merge commit. No force push/reset/rebase.

Executed: frozen install, format/lint/boundaries/types, 227 TS / 16 Rust / 53 Browser, both frontend
builds, bundled Tauri native build, 69 actual offline Linux GUI checks, dependency/local-only audit,
four same-host baseline and five final benchmarks. Raw reports in docs/benchmarks and docs/validation.
Actual Windows/WebView2/low-spec hardware remains unverified; manual release plan is in TESTING.md.

Activate `. /workspace/.toolchains/activate.sh`. Processes do not survive snapshots. Serialize
Playwright runners; they share ports and clean test-results. Source evidence is preserved; repeat checks
only for changed source or a new concern. Runtime logs are `/workspace/.toolchains/dev05-*.log`.
No DEV-06 without separate instruction. Merged features remain maintained under the new policy;
nonblocking improvements in PDFNEKO_FOLLOWUP.md cannot excuse a mandatory safety/functionality/CI failure.
