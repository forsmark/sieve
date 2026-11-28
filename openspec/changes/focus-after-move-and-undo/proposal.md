# Proposal

## Why

Two keyboard paths lose the user's place.

- On the Board, a card moved with its stage menu re-mounts in its new column, and focus falls to the page. A keyboard or screen reader user then has to tab back from the top. A move with Shift and an arrow key already keeps focus on the card, since commit 6706eef, but no spec says so.
- In the job list, `u` brings back a dismissed posting, but the cursor stays on the posting that took its place. The undo from the detail view already shows the posting again ("Undo returns to the posting"), so the list cursor should go back to it too.

The owner chose both behaviors (pocket questions Q19 and Q20, 2026-11-28).

## What Changes

- Board: after a move with the stage menu, focus goes to that card's stage menu in its new column, and the page scrolls it into view, at every width. On a phone, where the columns stack, the page moves to where the card landed. A move by drag still takes no focus.
- Board: the spec now states that focus stays on a card moved with the keyboard, also when the move fails and the card returns. The code already does this.
- Job list: an undo of a triage action moves the cursor to the posting that came back, from `u`, from the message's Undo, or from the undo control in the job list. When focus was in the list, or on the Undo that the user activated, focus goes to that posting's card, since that Undo disappears with its action. When focus is elsewhere, for example in the detail view, it stays there. A bulk undo puts the cursor on the first returned posting in list order.
- DESIGN.md: the line "The keyboard cursor stays on its posting" gets the undo as its exception.
- e2e: the two undo checks in `e2e/scenario-keyboard-triage.mjs` go back to their expectation before commit e6f0700: the cursor is on the returned posting.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `application-tracking`: *Application board* states where focus goes after a move by keyboard and by the stage menu.
- `job-browsing`: a new requirement, *Undo returns the cursor*.

## Impact

- Client: `src/client/src/features/board/BoardPage.tsx` (the card that follows focus also knows which of its controls to focus), `src/client/src/features/jobs/JobsPage.tsx` (the cursor after an undo), `src/client/src/lib/toast.tsx` and `src/client/src/features/jobs/useTriage.ts` (the undo entry of a triage holds its posting ids).
- Tests: `BoardPage.test.tsx`, `JobsPage.test.tsx`, `e2e/scenario-keyboard-triage.mjs`, and the coverage maps.
- No server, API or data change.

## Claims checked

- job-browsing › Keyboard operation: "When the user closes the detail view, the system SHALL move focus to the card of the posting that the detail view showed." That's a different moment, and focus goes to a card in both, so no conflict.
- job-browsing › Undo returns to the posting: the detail view shows the posting again. The new requirement moves the list cursor to the same posting, so the two agree.
- job-browsing › Undo after the message: the undo control in the job list shows while the latest action can be undone, so it disappears once the user undoes from it. Focus then goes to the card instead of falling to the page. No conflict.
- application-tracking › Stage change feedback: the message that names the new stage and offers Undo shows after a stage menu move as before. Focus goes to the stage menu, not to the message. No conflict.
