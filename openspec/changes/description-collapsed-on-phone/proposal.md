# Proposal

## Why

The owner asked on 2026-12-04: "The description box for a job details page should only be default collapsed on mobile layout".

Today the description starts collapsed on every screen. The collapse exists so the tiles after the description stay near the top on a phone, as DESIGN.md says under *Collapsed description*. On a wide screen the detail view has room, and the closed description costs a click on every posting the owner reads.

## What Changes

- In the phone layout, below 640px of window width, the description starts collapsed each time a posting opens, as today.
- From 640px, the description starts expanded each time a posting opens. The heading stays a button, so the user can still collapse it.
- The default is read when a posting opens. Resizing or rotating the screen while a posting is open leaves the description as it is.
- DESIGN.md's *Collapsed description* says the same.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `job-browsing`: *Job detail view* sets the starting state of the description by the window width. Two scenarios are added for the wider window and one for a resize while a posting is open. The two scenarios that say the description starts collapsed name the narrow window.

## Impact

- Client: `src/client/src/features/jobs/DetailPanel.tsx`, the starting state of the description tile.
- Tests: the description tests in `DetailPanel.test.tsx` set the width. The e2e check `e2e/scenario-description.mjs` expects the description open at 1440x900 and collapsed at 390x844, and closes it at 1440x900 before it tests *Description keeps its place*.
- DESIGN.md, *Collapsed description*.
- No server, API or data change.

## Decisions for the owner

- **The breakpoint is 640px.** The app calls the layout below 640px its phone layout: the filters open as a sheet there, and the bulk actions sit in a bar at the bottom. The other candidate is 1024px, below which the detail view covers the screen. With 640px, a tablet in portrait shows the description open.
- **Each posting opens with the default of the layout.** A user who collapsed the description on a wide screen sees the next posting's description open again. Nothing is remembered between postings, as today.

## Claims checked

`spec-checks claims` needs a glossary, and `glossary` is `null` in `openspec/checks.json`. So the SHALL sentences with an absolute word that name the description or the detail view were read by hand.

- job-browsing › Job detail view: "The detail view SHALL show … the full description". The description still shows in full once expanded, and from 640px it shows at once. No conflict.
- job-browsing › Description keeps its place: "When the user expands or collapses the description … the system SHALL leave the heading … where it was". Both still happen on every layout. No conflict. The e2e check for it collapses the description first at 1440x900.
- job-browsing › Unread tracking: "A posting that the detail view opens by itself after a triage action SHALL count as opened only after it stays open for 1.5 seconds". The change does not touch when a posting counts as opened. No conflict.
- job-browsing › Keyboard operation: "When the user closes the detail view, the system SHALL move focus to the card …". The change does not touch focus. No conflict.
- job-ingestion › Posting normalization: "The system SHALL store every accepted posting in one common shape … description …". Storage is unchanged. No conflict.
