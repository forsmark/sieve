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
