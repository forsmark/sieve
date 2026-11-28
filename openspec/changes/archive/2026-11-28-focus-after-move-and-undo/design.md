# Design

## Context

- Each Board column renders its own list inside its own `AnimatePresence`, so a card that changes column is a new element, and the old one fades out over 150 ms. `BoardPage.tsx` holds `followFocus`, the posting id of the card last moved by keyboard. A present card with that id focuses its own button after each render while `document.activeElement` is the button of a copy of the same card (`data-card`). `moveWithoutFocus`, used by a drop and by the stage menu, clears `followFocus`.
- In `JobsPage.tsx`, the cursor follows its posting while that posting is in the list (`cursorId`), and keeps its index when the posting leaves. `focusRowSoon` asks the cursor row to take focus at a coming render, until a time limit, and only while focus is in the list or on the page.
- An undo runs from three places: the `u` key, the Undo of the message, and `UndoControl`. All three call the same entry, and `onUndone` listeners run after the action is reverted. A triage entry holds `returnTo` but not its posting ids. The restored postings come back into `items` after the triage mutation updates the cache, which can be a render or a refetch later.

## Goals / Non-Goals

**Goals:**

- One mechanism on the Board for both kinds of move, so the rules for a copy of a card, a failed move and a quick second move stay in one place.

**Non-Goals:**

- Focus after a drop. A pointer user does not need it.
- Moving the cursor after the undo of a stage change on the Board. The board has no cursor.

## Decisions

### Board: the followed card knows which control to focus

`followFocus` becomes `{ postingId, target: 'card' | 'menu' } | null`. A keyboard move sets `target: 'card'`, and the stage menu sets `target: 'menu'`. A drop still clears it. The card focuses its button or its stage menu with the same check as today: only while it is present, and only while focus is on the button or the menu of a copy of that card, or on the page because the copy that held focus has gone. Each control carries `data-card` so the check finds copies of either.

When the stage menu's copy leaves, the menu in the new column takes focus with `focus()`, which scrolls it into view as the owner chose. On a phone, where the columns stack, the page then moves to the new column. `scrollIntoView({ block: 'nearest' })` follows the focus so the whole card is in view, not only the edge of the menu.

A failed menu move keeps the target. The card returns to its earlier column, and its menu there takes focus, as for a keyboard move.

Rejected: focusing the menu in the `onMove` handler. The new element does not exist yet when the handler runs, and a timer would race the exit animation.

### Job list: the undo sets a pending cursor

The triage entry gains `postingIds`, set by `useTriage` when it registers the undo. A new `onUndone` listener in `JobsPage` sets a pending request `cursorSoon = { ids, focus, until }`:

- `ids`: the entry's posting ids.
- `focus`: true when, at the moment of the undo, focus was in the list, on the page, or on the Undo that ran. The listener reads `document.activeElement` before the message or the control unmounts, through a hook that `undoLast` and the two buttons run first.
- `until`: now plus `FOCUS_WAIT_MS`.

An effect over `items` takes the first of `ids` in list order once one is present, sets the cursor to it, sets `cursorId` to its id, and hands the focus to the existing `focusRowSoon` when `focus` is true. It ends at `until`. A posting that never shows, because the filters hide it, leaves the cursor where it was.

The detail view case needs no new code. Focus is in the detail view, so `focus` is false and only the cursor moves. "Undo returns to the posting" still shows the posting again there.

Rejected: moving the cursor in the triage mutation's `onSuccess` of the undo. The undo of a triage runs through the toast module, not through `JobsPage`, and `onUndone` is the one place all three undo paths meet.

### DESIGN.md

The line "The keyboard cursor stays on its posting." becomes "The keyboard cursor stays on its posting, except after an undo, which puts it on the posting that came back."

## Risks / Trade-offs

- [On a phone, the page moves away from where the user was after every stage menu move] → The owner chose it at every width (Q19). The message with Undo still shows, and the page shows the card where it landed.
- [A slow refetch after an undo takes longer than `FOCUS_WAIT_MS`] → The cursor stays where it was, as today. One second covers the cache update, which needs no refetch.

## Changed during apply

### 2026-11-28: Focus after an undo that changes the posting of the detail view

The decision "The detail view case needs no new code" does not hold beside the list. When an undo changes the posting that the detail view shows, the detail view renders anew for the returned posting, so the element that had focus is gone and focus falls to the page. On a phone the detail view already focuses its heading when the posting arrives; at 1440px it does not. So when focus was in the detail view at the moment of the undo, the heading of the returned posting takes focus, at every width. The owner chose this (decision A, 2026-11-28).

### 2026-11-28: A moved Board card stays in view, and its focus stays where the user puts it

A verifier found that on a phone a card moved into a column that holds newer cards ended out of view. The move kept the card's place in the cached list, so it mounted at the bottom of its new column, took focus there, and then the read of the list moved it to the top, where the server lists the latest change. Two changes follow:

- The move puts the card at the front of the cached list, where the server will list it.
- The card that keeps the focus scrolls into view again with `block: 'nearest'` after its layout settles: when a read of the list moves it within its column, for example after a rollback, and when its layout animation ends. The second covers a copy that comes back while it fades out, as when the answer to an earlier of two quick moves puts the card back for a moment: that copy takes the focus where it was still in view and then slides to its place. The card keeps a small scroll margin, so it does not end flush with the edge.

A review found that the card that follows the focus pulled the focus back from its own other control: a click on the title after a menu move went back to the menu. The card now takes the focus only from a copy that is leaving, which is marked with `data-leaving`, and no longer from a control of its present copy.


### 2026-11-28: A failed move puts the card back at its place, and the scroll to a moved card ends

A second review found two more issues on the Board:

- A failed move put the card back in its earlier column at the top, where the move had put it in the cached list, and the read of the list then moved it to its old place. The move now keeps the card's earlier place, and a failure puts the card back there. When a later move of the same card is still on its way, the failure leaves the card where that move put it, so the rollback does not undo the later move for a moment.
- The page scrolled to the moved card each time it settled, also long after the move, when a read of the list reordered its column. That scroll now happens only within 2 s of the move. The focus handling stays as it was.

### 2026-11-28: The rollback of a failed move follows the latest move and the card's own column

A third review and the verifier found two gaps in the rollback above:

- The rollback checked for a later move of the same card only while that move was on its way. When the later move was stored before the earlier one failed, the card went back to its old column until the next read of the list. Each card now keeps the number of its latest move, and only a failure of that move rolls the card back.
- The rollback put the card at its index in the whole list, which moves of other cards shift. It now puts the card back before the card that came right after it in its column, or at its place among that column's cards when that card has left.
