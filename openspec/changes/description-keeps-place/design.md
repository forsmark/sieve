# Design

## Context

- The detail view scrolls in its own container (`DetailPanel.tsx`, the `overflow-y-auto` element). The mosaic inside it is a grid with a container query at 48rem (768px).
- Below that width, `@max-3xl:order-1` moves the Cover letter, Expanded analysis and Sources tiles after the others, "so the tab order on wide screens stays". Sources already comes after the description in the page, so only Cover letter and Expanded analysis differ between page order and screen order.
- Chrome, Firefox and Safari anchor scrolling on the first fully visible element in page order, and all three honor `overflow-anchor`. Safari has done both since Safari 27 (September 2026); MDN lists `overflow-anchor` as Baseline 2026. The owner's screen recording from an iPhone shows the same jump.

## Goals / Non-Goals

**Goals:**

- Page order and screen order agree for every element that can be a scroll anchor.

**Non-Goals:**

- Scrolling the description into view when it opens. The heading stays where the user activated it, and the text starts below it, as with any disclosure.
- The tab order. It stays as it is.

## Decisions

### Take the moved tiles out of scroll anchoring

The Cover letter and Expanded analysis tiles get `@max-3xl:[overflow-anchor:none]`, next to the `@max-3xl:order-1` that moves them. `overflow-anchor: none` excludes an element and its content from anchor selection. The browser then anchors on an element whose page order matches its place on screen: the Facts tile, the description itself, or Sources. From 768px up, the tiles are in page order and keep anchoring.

A comment at the two tiles says why the two classes go together.

Measured in headless Chrome with the style injected: the panel stays at 299px at 1440x900 and at 309px at 390x844, and the text starts 40px and 52px below the heading's top.

Rejected: `overflow-anchor: none` on the whole detail view. It also fixes the jump. But from 768px up, Cover letter and Expanded analysis sit above the description, and an analysis that finishes while the user reads the description would then push the text down.

Rejected: putting the tiles in screen order in the page. That changes the tab order on wide screens, which the mosaic keeps on purpose.

## Risks / Trade-offs

- [A later tile moved with CSS order brings the jump back] → The comment at the two tiles names the rule: a tile that `order` moves also gets `overflow-anchor: none` at the same width. The e2e check catches a regression at 1440x900.
