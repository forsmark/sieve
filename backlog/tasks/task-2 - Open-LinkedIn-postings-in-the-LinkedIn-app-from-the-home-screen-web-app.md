---
id: TASK-2
title: Open LinkedIn postings in the LinkedIn app from the home-screen web app
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-11T13:21:48Z'
updated_date: '2026-12-11T13:21:52Z'
labels: []
dependencies: []
ordinal: 2000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The owner asked: "Can we make it so linkedIn links opens in mobile app when using my phone? I especially encounter this when using Sieve via a bookmark added to my home screen that it opens the inline browser instead of the linkedIn app that is on my phone". Sieve opened from the home screen of an iPhone opens every link in an in-app browser. iOS never hands such a link to the LinkedIn app, so the owner lands on a LinkedIn page without a session.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 In sieve opened from the home screen of an iPhone, Open posting on a LinkedIn posting opens the job in the LinkedIn app
- [ ] #2 The LinkedIn link in the Sources tile and Open posting on the board do the same
- [ ] #3 In a browser tab, and for postings of other sources, the links open the web page in a new tab as before
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 `node scripts/verify.mjs --affected` passes on a clean tree, after `node scripts/verify.mjs --affected --list`
<!-- DOD:END -->
