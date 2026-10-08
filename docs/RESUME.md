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
