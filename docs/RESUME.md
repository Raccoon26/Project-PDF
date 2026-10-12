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

## Active DEV-05 checkpoint — 2026-10-13 JST

Branch `dev/dev-05-image-conversion-design`, pushed checkpoint 56f40f5, main 15ff40d. Use actual Git
HEAD/remote/status and latest DEV_PROGRESS before acting. Corrections and documents are preserved;
DO NOT restart conversion/design work. Last local full gate: 227 TS / 16 Rust / 53 Browser PASS;
both production builds/native bundled build PASS. Five benchmarks passed with matching baseline data.
Final rebuilt 69 native checks passed in `/workspace/.toolchains/dev05-native-final.log`; preserve
`test-results/native-*.json` before any Playwright invocation. Then commit/push reviewed corrections,
verify remote SHA, create/find PR and require final-head CI before merge. First-head failed Actions
38286310182 is diagnosed in DEV_05_VALIDATION.md, not evidence against a later corrective SHA.

Activate `. /workspace/.toolchains/activate.sh`. Processes do not survive snapshots. Serialize
Playwright runners (ports 4321/1420 and test-results cleanup). Logs live outside Git under
`/workspace/.toolchains/dev05-*.log`; raw matched benchmark reports are also committed in docs/benchmarks.
Windows hardware/GUI remains an explicit release gate. Nonblocking continuing improvements are tracked
in PDFNEKO_FOLLOWUP.md; safety regressions merit immediate fix/hotfix, no DEV-06 without instruction.

## Verified DEV-05 source checkpoint

`452cc1ecb5a0bf862bf81278cf272651bfc61961` contains the final source/test corrections. Full local gate, native build,
69 offline native checks and matched benchmarks passed against this source. Later documentation-only
commits do not change that source evidence. The current remote may still be the earlier 56f40f5 until
the following normal push; verify Git/PR exact-head CI before merging.
