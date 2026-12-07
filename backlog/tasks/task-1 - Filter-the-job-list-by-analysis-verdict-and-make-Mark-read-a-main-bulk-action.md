---
id: TASK-1
title: Filter the job list by analysis verdict, and make Mark read a main bulk action
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-07T17:25:42Z'
updated_date: '2026-12-07T17:27:49Z'
labels: []
dependencies: []
references:
  - openspec/changes/analysis-verdict-filter
ordinal: 1000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The owner asked: "I'd like to add filters for the extended analysis as well, so I can find all that the ai thinks I should apply to for example." And: "I'd like to add \"mark read\" to the bulk actions as one of the three primary actions rather than \"applied\" because I don't need to mark stuff as applied in bulk but I do need to mark as read in bulk." The three main bulk actions are the buttons of the bulk bar below 640px; the rest sit in its More menu.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The filters can limit the job list to postings whose expanded analysis has a chosen verdict
- [ ] #2 The verdict filter survives a reload, as the other filters do
- [ ] #3 Below 640px the bulk bar shows Save, Dismiss and Mark read, and Applied moves to the More menu
- [ ] #4 The OpenSpec change analysis-verdict-filter is archived
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 `node scripts/verify.mjs --affected` passes on a clean tree, after `node scripts/verify.mjs --affected --list`
<!-- DOD:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# Tasks

## 1. Server

- [ ] 1.1 In `src/shared/api.ts`, add `verdict?: string` to `PostingQuery`, a comma list of `apply`, `consider`, `skip` and `none`. In `src/server/http/app.ts`, pass `q.verdict || undefined` to `listPostings`. Verify with the tests of 1.3.
- [ ] 1.2 In `src/server/http/postings.ts`, `buildWhere` adds the verdict clause on `json_extract(an.content_json, '$.verdict')`, with `an.content_json IS NULL` for `none`, and ignores unknown values. The count query in `listPostings` joins `match_analyses an`. Verify with the tests of 1.3.
- [ ] 1.3 In `src/server/http/app.test.ts`, add tests: `verdict=apply` returns only the postings with that verdict and a matching `total`; `verdict=apply,consider` returns both and no posting without an analysis; `verdict=none` returns the postings with no analysis and one whose first analysis is pending; a posting whose analysis runs again keeps its earlier verdict under `verdict=apply`; `verdict=bogus` is ignored. Verify that the tests fail with 1.2 reverted and pass with it.

## 2. Client filters

- [ ] 2.1 In `src/client/src/features/jobs/filters.ts`, add `verdict?: string` to `JobSearch`, with a `normalizeVerdict` that keeps the known values in the order apply, consider, skip, none and drops the filter when all four or none are on. Add it to `parseJobSearch`, the address order after `status`, and `toPostingQuery`. Verify with tests in `filters.test.ts`: parse, normalize, round trip through the address, and the API query.
- [ ] 2.2 In `src/client/src/features/jobs/FilterBar.tsx`, add an "Analysis" fieldset after Status, with the chips Apply, Consider, Skip and "No analysis". Verify with tests in `FilterBar.test.tsx`: a chip writes `verdict` to the search, a second chip adds to it, turning the last chip off removes it, and "Filters (N)" counts it.

## 3. Bulk actions

- [ ] 3.1 In `src/client/src/features/jobs/BulkBar.tsx`, show Save, Dismiss and Mark read as buttons, and put Restore, Applied, Rescore, Analyze and Mark unread in the More menu. Applied in the menu runs the triage action `apply`. Verify with tests in `JobsPage.test.tsx` at 390px: the bar shows the three buttons, Mark read marks the selection as read and clears it, Applied in the menu marks the selection applied, and the menu lists the five actions.
- [ ] 3.2 In `src/client/src/features/jobs/JobsPage.tsx`, order the toolbar from 640px: Save, Dismiss, Mark read, Restore in the default style, then Applied, Rescore, Analyze, Mark unread in the ghost style. Verify that the existing toolbar tests pass and that a test at 1440px finds Mark read right after Dismiss.

## 4. Coverage and docs

- [ ] 4.1 In `e2e/coverage/job-browsing.json`, map each new scenario of *Filters and search*, *Bulk actions* and *Bulk actions on a narrow screen* to its test from 1.3 and 3.1. Verify that `spec-checks coverage` reports only these scenarios as in no spec, until the archive.
- [ ] 4.2 In DESIGN.md, update the bulk bar line to Save, Dismiss and Mark read with the new More menu, name the order from 640px, and add the Analysis chips to the filter panel. In README.md, say that the filters can show the postings with a chosen verdict. Verify with `grep -n -i 'applied' DESIGN.md` that no line still names Applied as a bar button.
- [ ] 4.3 Run `pnpm check` and `pnpm test`. Verify that both pass, with the spec checks reporting no fault apart from the new scenarios of 4.1 before the archive.

## Workflow follow-up

- The owner answers the sync question, then the change is archived on this branch.
- The owner reviews the diff and the branch merges into `main`.
<!-- SECTION:PLAN:END -->
