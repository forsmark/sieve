# Proposal

## Why

The owner reported on 2026-11-28 that expanding the description in the detail view jumps to the end of the text, so the reader starts at the bottom.

The cause is the browser's scroll anchoring together with the CSS order of the mosaic:

- Below 768px of mosaic width, CSS `order` puts the Cover letter and Expanded analysis tiles after the description. In the page they come before it. This width covers every phone, and the detail pane at 1440px, which is 517px wide.
- When content changes size, the browser keeps one element still: the first fully visible element in page order. Chrome and Firefox do this, and so does Safari since Safari 27. When the detail view is scrolled down, that element is the Cover letter tile under the description.
- The owner's screen recording from an iPhone shows it: after the tap on Show, the Cover letter tile stays where it was and the end of the description sits above it.
- So when the description opens, the browser keeps that tile in place and scrolls the panel by the whole height of the text. Measured with a long description: the panel jumped from 299px to 3114px at 1440x900, and from 309px to 4148px at 390x844 with touch.
- Closing the description does the reverse: the panel scrolls up by the height of the text, and the heading can move out of view.

## What Changes

- While CSS order moves the Cover letter and Expanded analysis tiles below the description, they take no part in scroll anchoring (`overflow-anchor: none`). The other tiles keep it, so a tile that grows above what the user reads still does not push the text away.
- Opening or closing the description keeps its heading where it was, and the text starts below the heading.
- A new e2e check scrolls the detail view down, opens and closes the description, and checks where the heading and the first line are.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `job-browsing`: a new requirement, *Description keeps its place*, after *Job detail view*.

## Impact

- Client: `src/client/src/features/jobs/DetailPanel.tsx`, the class names of two tiles.
- Tests: a new e2e check and its coverage entry. Unit tests run in jsdom, which has no layout and no scroll anchoring, so only the browser can check this.
- No server, API or data change.

## Claims checked

- job-browsing › Job detail view, "User expands the description": the description still shows in full and collapses on the next activation. The new requirement adds where it shows. No conflict.
- job-browsing › Job detail view, "User selects a posting": the list keeps its scroll position. The change touches only the scrolling of the detail view. No conflict.
- DESIGN.md, on the mosaic order below 768px: the facts and the description still come first by CSS order, and the tab order on wide screens stays. No conflict.
