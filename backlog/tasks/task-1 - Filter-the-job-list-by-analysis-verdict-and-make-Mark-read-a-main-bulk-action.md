---
id: TASK-1
title: Filter the job list by analysis verdict, and make Mark read a main bulk action
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-07T17:25:42Z'
updated_date: '2026-12-07T17:25:48Z'
labels: []
dependencies: []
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
