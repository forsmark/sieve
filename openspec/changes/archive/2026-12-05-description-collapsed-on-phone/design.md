# Design

## Context

- `DescriptionTile` in `src/client/src/features/jobs/DetailPanel.tsx` keeps `open` in `useState(false)`. `DetailPanel` renders it with `key={d.id}`, so each posting mounts a new tile and starts from that state.
- `useMediaQuery` (`src/client/src/lib/useMediaQuery.ts`) reads a query with `useSyncExternalStore`. Its first render already returns the current answer, and it follows later changes.
- `src/client/src/features/jobs/media.ts` exports `PHONE = '(max-width: 639.98px)'`, the phone layout of the job pages. `src/client/src/app/media.ts` has the same value as `PHONE_QUERY`.
- The unit tests answer `false` to every media query unless a test calls `mockMedia` (`src/client/src/test-setup.ts`). `mockMedia` returns a control whose `set` changes the device and tells the listeners, as a resize does.

## Goals / Non-Goals

**Goals:**

- The tile reads the phone query once, when it mounts, and starts collapsed or expanded from it.

**Non-Goals:**

- No memory of the user's choice between postings or across visits.
- No change to the tile's heading, its button, or the scroll anchoring that *Description keeps its place* relies on.

## Decisions

- **Start from the query, and do not follow it.** `const phone = useMediaQuery(PHONE)` and `useState(!phone)`. `useState` uses its argument only on the first render, so a later resize changes `phone` but not `open`. That gives the scenario *Window changes width while a posting is open*.
  - Rejected: an effect that sets `open` whenever `phone` changes. A rotation would then close text that the user is reading.
  - Rejected: `window.matchMedia(PHONE).matches` in a `useState` initializer. It gives the same result, but `useMediaQuery` is how the client reads media everywhere else, and it falls back safely when `matchMedia` is missing.
- **Use `PHONE` from `features/jobs/media.ts`.** The detail panel already imports `DETAIL_FULL_SCREEN` from that file, and its `PHONE` is the breakpoint of the other phone-only behavior on the job pages.
- **The e2e check states the starting state per size.** `e2e/scenario-description.mjs` runs at 1440x900 and at 390x844 with touch. Its setup checks that the description is open at 1440x900 and collapsed at 390x844. At 1440x900 it then closes the description before it scrolls, so the checks of *Description keeps its place* start from a collapsed description at both sizes, as they do today.

## Risks / Trade-offs

- [Unit tests that relied on a collapsed description without setting a width now render the text, and a `getByText` can find two matches] → The full client suite runs in apply. A test that fails this way gets `mockMedia({ width: 390 })` when it is about the phone, or a narrower query when it is not about the description.
- [A tablet in portrait, 640px to 1023px wide, shows the detail view full screen with the description open, so the tiles after it start further down] → That follows the owner's word "mobile layout". It is a decision at the proposal gate. 1024px is the alternative.
