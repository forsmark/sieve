# Design

## Context

The list query in `src/server/http/postings.ts` already joins `match_analyses` and reads the verdict with `json_extract(an.content_json, '$.verdict')`. The count query joins only `posting_facts` and `matches`. An analysis row keeps its `content_json` while it runs again, and a first run that is pending or failed has no `content_json`.

The filters live in the address: `src/client/src/features/jobs/filters.ts` parses the search, writes it back in a fixed order, and turns it into the API query. The status filter is a comma list of chips. Its pattern fits the verdict.

The bulk actions have two layouts. Below 640px, `BulkBar.tsx` shows three buttons and a "More" select. From 640px, `JobsPage.tsx` shows a toolbar of buttons in the top row.

## Goals / Non-Goals

**Goals:**

- Filter the list by one or more verdicts, and by the lack of a verdict.
- Lead the bulk actions with Save, Dismiss and Mark read.

**Non-Goals:**

- Sorting by verdict.
- A verdict count per chip.
- A keyboard shortcut for Mark read.

## Decisions

### The address and the API take `verdict` as a comma list

Values: `apply`, `consider`, `skip`, `none`. `none` is the choice of postings without a verdict. The parser keeps the known values in that fixed order and drops the rest, as `normalizeStatus` does for the status. With every value on, the filter lets every posting through, so the parser drops it. The API reads the same parameter, so the client sends the address value unchanged.

Alternative: one `verdict` value. It cannot express "apply or consider", which is the likely daily view.

### The server filters on the stored verdict

The clause is `json_extract(an.content_json, '$.verdict') IN (…)`, with `OR an.content_json IS NULL` when `none` is on. A pending or failed analysis with no content has no verdict and counts as `none`. A re-run keeps the content, so it keeps its verdict. The count query gets the same `LEFT JOIN match_analyses an`, so the count and the list agree.

The server ignores unknown values in the parameter. When none is left, the filter is off.

### The chips sit in the filter panel, after the status chips

An "Analysis" fieldset with the chips Apply, Consider, Skip and "No analysis". It uses the `Chip` component of the status filter. Unlike the status, no chip on is a valid state: the filter is off.

### The bulk actions change order, not content

- `BulkBar.tsx`: the buttons become Save, Dismiss, Mark read. `MORE_ACTIONS` becomes Restore, Applied, Rescore, Analyze, Mark unread. `apply` joins `restore` as a triage action that the menu runs through `onTriage`.
- `JobsPage.tsx`, from 640px: Save, Dismiss, Mark read and Restore in the default style. Then Applied, Rescore, Analyze and Mark unread in the ghost style.

## Risks / Trade-offs

- `json_extract` on every row is no index lookup. The list holds thousands of postings at most, and the query already computes the same expression in its select list. No index is added.
- A posting can leave a verdict-filtered list while the user reads it, when its analysis finishes with another verdict. The list already behaves so for a rescore under a minimum score.

## Changed during apply

### 2026-12-07: All four verdict choices stay in the address

The design said that the parser drops the filter when all four choices are on. The review found that this unchecks every chip at once when the user turns on the fourth one, the chip just clicked included. Now the parser keeps all four, so every chip shows on, as the status chips do with "all". The server lets every posting through with all four on, as before. The owner gave standing approval for the change through the deploy, so the work goes on.
