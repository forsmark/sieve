# Tasks

## 1. Board

- [x] 1.1 Change `followFocus` in `src/client/src/features/board/BoardPage.tsx` to hold the target control, as design.md describes: the stage menu sets `target: 'menu'`, a keyboard move `target: 'card'`, and a drop clears it. Put `data-card` on the stage menu. Verify with tests in `BoardPage.test.tsx`: a stage menu move puts focus on the menu in the new column and calls `scrollIntoView` on it ("User moves a card with the stage menu"); a failed menu move puts focus on the menu in the earlier column; a drop takes no focus. Rewrite the test "leaves the focus behind when a card moved by keyboard then moves by a drop or by the stage menu" for the new rule. Check that the existing tests "keeps the focus on the card through a sequence of keyboard moves" and "keeps the focus on the card when a keyboard move fails and the card returns to its column" still pass, for "User moves a card with the keyboard" and "Keyboard move fails".

## 2. Job list

- [x] 2.1 Add `postingIds` to the triage undo entry (`src/client/src/lib/toast.tsx`, `src/client/src/features/jobs/useTriage.ts`), and the focus check that runs before an Undo control unmounts. Verify with a test in the toast tests that the entry of a triage holds its ids and that `onUndone` reports whether focus was on the Undo that ran.
- [x] 2.2 Add the pending cursor after an undo to `src/client/src/features/jobs/JobsPage.tsx`, as design.md describes. Verify with tests in `JobsPage.test.tsx` for each scenario of *Undo returns the cursor*: the undo key, the Undo of the message, the undo control in the job list, a bulk undo of three postings, a returned posting that the filters hide, and focus in the detail view.
- [x] 2.3 Set the two undo checks in `e2e/scenario-keyboard-triage.mjs` back to their expectation at commit 4cb7214: after `u`, the cursor is on card 1, and in "u: undoes applied" the cursor is on the returned posting. Remove the `k` steps that commit e6f0700 added there. Verify with `node e2e/run.mjs`: 47 of 47 checks pass.
- [x] 2.4 Update the cursor line in `DESIGN.md` as design.md says. Verify that the line names the undo as its exception.

## 3. Coverage and checks

- [x] 3.1 Add the new scenarios of both delta specs to `e2e/coverage/application-tracking.json` and `e2e/coverage/job-browsing.json` with the tests from groups 1 and 2. Verify that `pnpm check` and `pnpm test` pass, twice for the tests.
  pnpm check reports the new scenarios as in no spec until the archive; spec-checks verify passes on a synced copy.
- [x] 3.2 In a built client, check a stage menu move with the keyboard at 1440x900 and with touch emulation at 390x844. Verify in screenshots that focus is on the stage menu in the new column and that the menu is in view.

## 4. Ship

- [x] 4.1 After the owner approves the diff, merge to `main`, push, and run `portal app deploy sieve`. Verify that the deploy reports healthy.
  96f79a7 deployed healthy on 2026-11-28, under the owner's standing approval to merge and deploy. Known and left as they are, after four verifier passes and four code reviews:
  - A scroll of the job list by scrollbar drag, or by PageDown while focus is on the page body, does not end an undo's wait, so the list can scroll back when the list loads again.
  - When both of two quick moves of a Board card fail, the card shows in the middle column for one round trip before the list read puts it back. `main` did the same before this change.
  - After two quick keyboard moves on a phone, the bottom 8px of the card can end under the scroller's bottom edge (2 of 17 runs).
  - A drop of a card whose own control has focus leaves focus on the page, and so does Dismiss in the detail view at 1440px.
  - A stale `writeApplication` on two quick moves can make a card bounce between columns, and a triage's cancelQueries stops the refetch an undo started. Both are older than this change.

## Workflow follow-up

- At the sync gate, the owner answers the sync question. Then archive the change and run `pnpm check`.
