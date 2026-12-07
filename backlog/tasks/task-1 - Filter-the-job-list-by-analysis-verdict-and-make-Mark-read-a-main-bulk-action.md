---
id: TASK-1
title: Filter the job list by analysis verdict, and make Mark read a main bulk action
status: Done
assignee:
  - '@claude'
created_date: '2026-12-07T17:25:42Z'
updated_date: '2026-12-07T17:42:18Z'
labels: []
dependencies: []
references:
  - openspec/changes/archive/2026-12-07-analysis-verdict-filter
ordinal: 1000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The owner asked: "I'd like to add filters for the extended analysis as well, so I can find all that the ai thinks I should apply to for example." And: "I'd like to add \"mark read\" to the bulk actions as one of the three primary actions rather than \"applied\" because I don't need to mark stuff as applied in bulk but I do need to mark as read in bulk." The three main bulk actions are the buttons of the bulk bar below 640px; the rest sit in its More menu.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The filters can limit the job list to postings whose expanded analysis has a chosen verdict
- [x] #2 The verdict filter survives a reload, as the other filters do
- [x] #3 Below 640px the bulk bar shows Save, Dismiss and Mark read, and Applied moves to the More menu
- [x] #4 The OpenSpec change analysis-verdict-filter is archived
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 `node scripts/verify.mjs --affected` passes on a clean tree, after `node scripts/verify.mjs --affected --list`
<!-- DOD:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# Tasks

## 1. Server

- [x] 1.1 In `src/shared/api.ts`, add `verdict?: string` to `PostingQuery`, a comma list of `apply`, `consider`, `skip` and `none`. In `src/server/http/app.ts`, pass `q.verdict || undefined` to `listPostings`. Verify with the tests of 1.3.
  `PostingQuery.verdict` is a comma list. The route passes `q.verdict || undefined` to `listPostings`.
- [x] 1.2 In `src/server/http/postings.ts`, `buildWhere` adds the verdict clause on `json_extract(an.content_json, '$.verdict')`, with `an.content_json IS NULL` for `none`, and ignores unknown values. The count query in `listPostings` joins `match_analyses an`. Verify with the tests of 1.3.
  `verdictClause` in `postings.ts` filters on `json_extract(an.content_json, '$.verdict')`, with `an.content_json IS NULL` for `none`, and drops unknown values. The count query joins `match_analyses an`.
- [x] 1.3 In `src/server/http/app.test.ts`, add tests: `verdict=apply` returns only the postings with that verdict and a matching `total`; `verdict=apply,consider` returns both and no posting without an analysis; `verdict=none` returns the postings with no analysis and one whose first analysis is pending; a posting whose analysis runs again keeps its earlier verdict under `verdict=apply`; `verdict=bogus` is ignored. Verify that the tests fail with 1.2 reverted and pass with it.
  Five tests under `verdict filter` in `app.test.ts`. With 1.2 reverted, all five fail. With it, all five pass.

## 2. Client filters

- [x] 2.1 In `src/client/src/features/jobs/filters.ts`, add `verdict?: string` to `JobSearch`, with a `normalizeVerdict` that keeps the known values in the order apply, consider, skip, none and drops the filter when all four or none are on. Add it to `parseJobSearch`, the address order after `status`, and `toPostingQuery`. Verify with tests in `filters.test.ts`: parse, normalize, round trip through the address, and the API query.
  `normalizeVerdict` and `verdictsOf` in `filters.ts`; `verdict` sits after `unread` in the address. Changed during apply, see design.md: with all four choices on, the list stays in the address, so the chips stay on. The test checks it. `filters.test.ts` covers parse, normalize, the round trip, the API query and `hasActiveFilters`: 10 tests pass.
- [x] 2.2 In `src/client/src/features/jobs/FilterBar.tsx`, add an "Analysis" fieldset after Status, with the chips Apply, Consider, Skip and "No analysis". Verify with tests in `FilterBar.test.tsx`: a chip writes `verdict` to the search, a second chip adds to it, turning the last chip off removes it, and "Filters (N)" counts it.
  An "Analysis" fieldset after Status with the four chips. Two tests in `FilterBar.test.tsx` under `verdict filter`: chips write and remove `verdict`, the list and the count follow, "Filters (1)" counts it, and `?verdict=none` on load checks "No analysis".

## 3. Bulk actions

- [x] 3.1 In `src/client/src/features/jobs/BulkBar.tsx`, show Save, Dismiss and Mark read as buttons, and put Restore, Applied, Rescore, Analyze and Mark unread in the More menu. Applied in the menu runs the triage action `apply`. Verify with tests in `JobsPage.test.tsx` at 390px: the bar shows the three buttons, Mark read marks the selection as read and clears it, Applied in the menu marks the selection applied, and the menu lists the five actions.
  The bar shows Save, Dismiss and Mark read; the menu holds Restore, Applied, Rescore, Analyze, Mark unread, and runs Restore and Applied as triage actions. Tests at 390px and 430px: the three buttons, the menu list, Mark read marks three postings read and clears the selection, and Applied from the menu posts `apply`.
- [x] 3.2 In `src/client/src/features/jobs/JobsPage.tsx`, order the toolbar from 640px: Save, Dismiss, Mark read, Restore in the default style, then Applied, Rescore, Analyze, Mark unread in the ghost style. Verify that the existing toolbar tests pass and that a test at 1440px finds Mark read right after Dismiss.
  From 640px: Save, Dismiss, Mark read, Restore as secondary buttons, then Applied, Rescore, Analyze, Mark unread as ghost buttons. The 1440px test checks the order and the border class of each.

## 4. Coverage and docs

- [x] 4.1 In `e2e/coverage/job-browsing.json`, map each new scenario of *Filters and search*, *Bulk actions* and *Bulk actions on a narrow screen* to its test from 1.3 and 3.1. Verify that `spec-checks coverage` reports only these scenarios as in no spec, until the archive.
  Eight new scenarios mapped. `spec-checks coverage` reports exactly these eight as in no spec, until the archive.
- [x] 4.2 In DESIGN.md, update the bulk bar line to Save, Dismiss and Mark read with the new More menu, name the order from 640px, and add the Analysis chips to the filter panel. In README.md, say that the filters can show the postings with a chosen verdict. Verify with `grep -n -i 'applied' DESIGN.md` that no line still names Applied as a bar button.
  DESIGN.md: the bulk bar line names Mark read and the new menu and the order from 640px; the filter chip line names the Analysis group. README.md: the analysis paragraph names the Analysis chips. `grep -n -i applied DESIGN.md` finds no line that names Applied as a bar button.
- [x] 4.3 Run `pnpm check` and `pnpm test`. Verify that both pass, with the spec checks reporting no fault apart from the new scenarios of 4.1 before the archive.
  Typecheck, ESLint and Prettier pass. `pnpm test`: 48 files, 777 tests pass. `spec-checks verify` reports only the eight new scenarios of 4.1 before the archive.

## Workflow follow-up

- The owner answers the sync question, then the change is archived on this branch.
- The owner reviews the diff and the branch merges into `main`.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
AC1: server tests under 'verdict filter' in app.test.ts and FilterBar.test.tsx 'limits the list to the chosen verdicts' pass. AC2: FilterBar.test.tsx 'keeps the filter on a reload' and filters.test.ts round trip pass. AC3: JobsPage.test.tsx narrow bar tests at 390px pass. AC4: change archived as openspec/changes/archive/2026-12-07-analysis-verdict-filter; spec-checks verify: 6 checks pass. DoD: node scripts/verify.mjs --affected passed on a clean tree after --list: 48 files, 778 tests.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
The filters get an Analysis group with the chips Apply, Consider, Skip and No analysis. The server filters on the verdict of the stored analysis, so a re-run keeps its earlier verdict, and the count query joins the analyses too. The filter lives in the address. Below 640px the bulk bar shows Save, Dismiss and Mark read, and Applied moves into the More menu. From 640px Mark read follows Dismiss and Applied joins the quiet actions. The review found that the fourth chip cleared all four; fixed and recorded under Changed during apply. Follow-up left open: with a verdict filter on, a live analysis result does not refetch the list, so a newly analyzed posting appears only on the next refetch, and a re-running card shows 'Analyzing' rather than its earlier verdict.
<!-- SECTION:FINAL_SUMMARY:END -->
