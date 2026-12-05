# AGENTS.md

## OpenSpec

This repo uses OpenSpec 2.1 with project-scope skills in `.agents/skills/`. Use the skills `openspec-propose`, `openspec-apply-change` and `openspec-archive-change` for changes.

The specs in `openspec/specs/` say what the system does. A change to what a spec says, or new behavior no spec describes, goes through an OpenSpec change: propose, apply, archive. A fix that makes the code do what a spec already says needs no change.

This repo follows the spec-checks practice. Load the skill `spec-checks:practice` before you propose, apply or archive a change.

- Base branch: `main`.
- Proposal gate: the repo owner approves the proposal before apply starts.
- Sync gate: the repo owner answers the sync question before archive.
- One session may propose and apply the same change.
- One change goes on one branch, from proposal to archive.

## Verify

Run `pnpm check`. It runs the typecheck, the linter, the Prettier check and `spec-checks verify`. Run `pnpm format` to fix what the Prettier check reports. Run `pnpm test` for the unit tests.

- `node scripts/verify.mjs --affected --list` prints each file changed since `main`, the rule it matched, and the commands that the affected verify starts. It runs nothing. Run it at the end of your work, and put its list in your report. The affected verify refuses to run until this command printed the same list.
- `node scripts/verify.mjs --affected` runs the typecheck, the linter and the Prettier check, then the Vitest projects that the changes since `main` can reach, and the script tests when `scripts/` changed. Run it once, at the end of your work, on a clean tree.
- `node scripts/verify.mjs` runs everything. It runs once per batch, before a release.
- The spec checks run on their own, not in `scripts/verify.mjs`: `node tools/spec-checks/bin/spec-checks verify`. Run it before you archive a change. Before a branch merges into `main`, merge `main` into the branch, and run it there when either side touched `openspec/`.
- Heavy jobs wait for one machine-wide lock. Start other heavy commands with `node scripts/heavy-lock.mjs <command>`, such as `node scripts/heavy-lock.mjs pnpm e2e`.

## Issues

The issues are Backlog.md tasks in `backlog/`. Load the skill `backlog:practice` before you file, take, hand out, finish or archive a task.

- The owner reviews a plan that holds a product, architecture or workflow decision.

## Branches and merges

- Each piece of work gets its own branch, in its own worktree.
- Worktrees go in `.claude/worktrees/`, one for each branch. Git ignores that folder, and Claude Code makes its own worktrees there too.
- A tool that scans the tree from the project root, such as a test runner, a linter or a formatter, skips `.claude/worktrees/`. Then it does not run the worktrees' copies of the code.
- Branches merge locally into `main`, in the main checkout: `git merge --no-ff <branch>`. Then remove the worktree and delete the branch.
- Push `main` only when the owner asks. This project opens no pull requests.

A project opens pull requests only for a reason, such as a CI pipeline that must pass before a merge. When this project gets one, replace the two lines on the local merge and on push with the rule that branches merge through pull requests. Then set the base to `origin/main` in `CONFIG.base` of `scripts/verify.mjs` and in `baseRefs` of `openspec/checks.json`, and in the commands above.

## Characters in code

Write an invisible or look-alike character in code as a braced escape, such as `'\u{2028}'`, and in a regex with the `u` flag. The tool call that writes a file can turn a four-digit escape such as `\u2028` into the raw character. After such an edit, `grep -nP '[^\x00-\x7F]' <file>` lists every line that holds a non-ASCII character. Check each one is meant.

## Words

`GLOSSARY.md` holds the domain words, and they are binding. Use its term, never a synonym. A change that brings a new concept adds its term to the glossary in the same change.

Write specs, docs and commit messages in plain English: one idea per sentence, active voice, one name per thing.
