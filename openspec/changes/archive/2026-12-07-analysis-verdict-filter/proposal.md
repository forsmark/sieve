# Proposal

## Why

The owner asked on 2026-12-07, as TASK-1:

- "I'd like to add filters for the extended analysis as well, so I can find all that the ai thinks I should apply to for example."
- "I'd like to add "mark read" to the bulk actions as one of the three primary actions rather than "applied" because I don't need to mark stuff as applied in bulk but I do need to mark as read in bulk."

Today the list shows the verdict of an expanded analysis on each card, but no filter reads it. To find every posting the analysis says to apply to, the owner scrolls the whole list. And on a phone the bulk bar gives a button to Applied, which the owner never uses in bulk, while Mark read hides in the More menu.

## What Changes

- The filters get an "Analysis" group with four chips: Apply, Consider, Skip, and No analysis. Each chip that is on adds its postings to the list, as the status chips do. With no chip on, the filter is off.
- A posting counts by the verdict of its stored analysis. While an analysis runs again, the earlier verdict still counts, because the earlier analysis stays readable until the new one is ready. "No analysis" means no stored verdict: no analysis, or a first analysis that runs or failed.
- The verdict filter goes into the address as `verdict=apply,consider`, like the other filters, and counts in "Filters (N)" and in Clear filters.
- Below 640px, the bulk bar shows Save, Dismiss and Mark read as buttons. Applied moves into the More menu, after Restore.
- From 640px, the bulk toolbar shows Mark read right after Dismiss, in the style of Save and Dismiss. Applied moves among the quieter actions. Every action stays in the row.
- The spec for bulk actions names marking as read or unread and the analysis request, which the app already offers in bulk.
- DESIGN.md and README.md say the same.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `job-browsing`:
  - *Filters and search* adds the analysis verdict to the filters, with scenarios for a verdict and for postings without an analysis.
  - *Bulk actions* names every bulk action the app offers, with a scenario for marking a selection as read.
  - *Bulk actions on a narrow screen* is new. It sets the three buttons of the bulk bar below 640px.

## Impact

- Server: `src/server/http/postings.ts` filters on the stored verdict, also in the count query. `src/server/http/app.ts` reads the `verdict` query parameter. `src/shared/api.ts` adds `verdict` to `PostingQuery`.
- Client: `src/client/src/features/jobs/filters.ts` (parse, address order, API query), `FilterBar.tsx` (the chips), `BulkBar.tsx` and `JobsPage.tsx` (the order of the bulk actions).
- Tests: server filter tests in `src/server/http/app.test.ts`, `filters.test.ts`, `FilterBar.test.tsx`, `JobsPage.test.tsx`. The coverage map `e2e/coverage/job-browsing.json`.
- Docs: DESIGN.md (the bulk bar line and the filter panel), README.md (the analysis paragraph).
- No data change. No migration.

## Decisions for the owner

- **Chips, not a select.** The verdict filter takes several values at once, as the status filter does, so "Apply or Consider" is one view. A select would allow one verdict only.
- **"No analysis" is a chip.** It finds the postings to send to Analyze in bulk. It also catches a first analysis that runs or failed.
- **An earlier verdict counts while the analysis runs again.** The card shows that verdict too, so the list and the card agree.
- **From 640px the toolbar changes too.** Mark read moves next to Save and Dismiss there, and Applied gets the quiet style, so both layouts lead with the same three actions. The owner can keep the wide toolbar as it is.
- **Applied goes first in the More menu**, after Restore, since the More menu holds the triage actions first.

## Claims checked

`spec-checks claims` needs a glossary, and `glossary` is `null` in `openspec/checks.json`. So the SHALL sentences with an absolute word or a list that name filters, bulk actions, reading or the analysis were read by hand.

- job-browsing › Filters and search: "The system SHALL let the user filter the list by triage status, source, work arrangement, minimum score, tag, and age". The list grows by the verdict, in this change. No other spec lists the filters.
- job-browsing › Bulk actions: "apply one triage action or one rescore request to all of them". The app already offers Analyze, Mark read and Mark unread in bulk, and match-analysis › Expanded match analysis has the scenario *User analyzes selected postings*. The sentence gives way and names every bulk action, in this change.
- job-browsing › Unread tracking: "A posting that the detail view opens by itself after a triage action SHALL count as opened only after it stays open for 1.5 seconds". Marking read in bulk is no opening. No conflict.
- job-browsing › Keyboard operation: "The system SHALL let the user move through the list and apply every triage action with the keyboard". The change adds no triage action. No conflict.
- job-browsing › Shareable view state: "The system SHALL keep … the active filters … in the address". The verdict filter goes into the address. No conflict.
- match-analysis › Analysis content: "The analysis SHALL hold a verdict of "apply", "consider", or "skip"". The filter names this list by reference and does not copy it. No conflict.
- match-analysis › Analysis storage: "The system SHALL store one expanded analysis for each posting". The filter reads that one analysis. No conflict.
