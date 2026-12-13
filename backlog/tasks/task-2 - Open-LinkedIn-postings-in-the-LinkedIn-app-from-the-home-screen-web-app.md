---
id: TASK-2
title: Open LinkedIn postings in the LinkedIn app from the home-screen web app
status: Done
assignee:
  - '@claude'
created_date: '2026-12-11T13:21:48Z'
updated_date: '2026-12-13T09:00:24Z'
labels: []
dependencies: []
references:
  - openspec/changes/archive/2026-12-11-linkedin-app-links
ordinal: 2000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The owner asked: "Can we make it so linkedIn links opens in mobile app when using my phone? I especially encounter this when using Sieve via a bookmark added to my home screen that it opens the inline browser instead of the linkedIn app that is on my phone". Sieve opened from the home screen of an iPhone opens every link in an in-app browser. iOS never hands such a link to the LinkedIn app, so the owner lands on a LinkedIn page without a session.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 In sieve opened from the home screen of an iPhone, Open posting on a LinkedIn posting opens the job in the LinkedIn app
- [x] #2 The LinkedIn link in the Sources tile and Open posting on the board do the same
- [x] #3 In a browser tab, and for postings of other sources, the links open the web page in a new tab as before
- [x] #4 The OpenSpec change linkedin-app-links is archived
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 `node scripts/verify.mjs --affected` passes on a clean tree, after `node scripts/verify.mjs --affected --list`
<!-- DOD:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# Tasks

## 1. The posting link

- [x] 1.1 Write `src/client/src/lib/postingLink.test.ts`: `linkedInJobId` reads `4488881572` from `https://dk.linkedin.com/jobs/view/software-engineer-at-nordea-4488881572`, from `https://www.linkedin.com/jobs/view/4488881572/` and from `https://linkedin.com/jobs/view/4488881572`, and returns null for a Jobindex URL, for `https://evil-linkedin.com/jobs/view/1`, for a LinkedIn profile URL and for text that is no URL. `postingLinkProps` gives `linkedin://job/4488881572` with no target in the home-screen web app, and the web URL with `target="_blank"` in a browser tab and for a Jobindex URL in the home-screen web app. Verify that the tests fail before 1.2.
- [x] 1.2 Write `src/client/src/lib/postingLink.ts` with `linkedInJobId`, `isHomeScreenApp`, `postingLinkProps` and `openPostingPage`, as design.md says. Add a helper in `src/client/src/test/` that sets `navigator.standalone` for one test and restores it after. Verify that the tests of 1.1 pass.

## 2. The links in the interface

- [x] 2.1 In `src/client/src/features/jobs/DetailPanel.test.tsx`, add tests for a LinkedIn posting: in the home-screen web app, Open posting and the LinkedIn link of the Sources tile have the address `linkedin://job/<id>`, no target, and the name "(opens in the LinkedIn app)"; in a browser tab, both links have the web URL and `target="_blank"`; in the home-screen web app, a Jobindex posting keeps its web URL and `target="_blank"`. Verify that the tests fail before 2.2.
  No test checks that sieve keeps its page after a tap: jsdom never navigates on a click, so such a test could not go red. The missing target is what keeps the page, and the tests check it. The phone check in the workflow follow-up shows the rest.
- [x] 2.2 In `src/client/src/features/jobs/DetailPanel.tsx`, render Open posting and each source link with `postingLinkProps`. Verify that the tests of 2.1 and the other tests in `DetailPanel.test.tsx` pass.
- [x] 2.3 In `src/client/src/features/board/BoardPage.test.tsx`, add a test: in the home-screen web app, Open posting in the panel of an application whose posting came from LinkedIn has the address `linkedin://job/<id>` and no target. Verify that it fails before 2.4.
- [x] 2.4 In `src/client/src/features/board/ApplicationPanel.tsx`, render Open posting with `postingLinkProps`. In `src/client/src/features/jobs/JobsPage.tsx`, let the `o` key call `openPostingPage`. Verify that the test of 2.3 and the tests in `BoardPage.test.tsx` and `JobsPage.test.tsx` pass.
  design.md names the function `openPosting`. It is `openPostingPage`, because `JobsPage.tsx` has its own `openPosting`, which opens a posting in the detail view. The import under that name was shadowed, and the `o` key called the detail view's function with the URL. The linter caught the unused import. A test in `JobsPage.test.tsx` now presses `o` in a browser tab and in the home-screen web app, and it goes red on the shadowed call.
- [x] 2.5 Map the five scenarios of *LinkedIn jobs open in the LinkedIn app* in `e2e/coverage/job-browsing.json` to the tests of 2.1 and 2.3. Verify with `node tools/spec-checks/bin/spec-checks coverage`.
  Until the archive syncs the delta, `coverage` reports the five entries as "in no spec", and nothing else. It passes after the sync.

## 3. Words and docs

- [x] 3.1 In DESIGN.md, say in the text-link line that a LinkedIn job link in the home-screen web app goes to the LinkedIn app. Check that GLOSSARY.md, written at the proposal, still says what the code does. Verify with `pnpm check`.

## Workflow follow-up

- Run `node scripts/verify.mjs --affected --list`, then `node scripts/verify.mjs --affected` on a clean tree.
- Ask the owner the sync question, then archive the change and run `node tools/spec-checks/bin/spec-checks verify`.
- After the merge, deploy when the owner asks. The owner opens sieve from the home screen of the iPhone and taps Open posting on a LinkedIn posting, the LinkedIn source link, and Open posting on the board. The LinkedIn app opens on each job, and sieve shows the same page when the owner comes back. No test in the repo can show this, because only iOS hands the address to the app.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
AC #3: postingLink.test.ts gives the web URL with target _blank in a browser tab, for a Jobindex URL in the home-screen web app, and in a Safari web app in the Dock of a Mac (standalone, no touch points). DetailPanel.test.tsx checks the same for Open posting and the source links, and JobsPage.test.tsx presses o in a browser tab. The verifier passed all 12 criteria, and on 2026-12-13 it passed a re-check of the review fixes of af4d861; each break turned its test red.
AC #4: archived as openspec/changes/archive/2026-12-11-linkedin-app-links and synced into openspec/specs/job-browsing/spec.md. spec-checks verify: 6 checks pass, 278 of 278 scenarios mapped.
DoD #1: on 2026-12-13, at b8ab1d3 on a clean tree, node scripts/verify.mjs --affected --list, then node scripts/verify.mjs --affected passed (client project, 419 tests). pnpm check passed, and pnpm test passed 792 tests.
ACs #1 and #2, evidence so far: in the home-screen web app, the tests give Open posting, the LinkedIn source link, Open posting on the board and the o key the LinkedIn app link linkedin://job/<id> with no target. On 2026-12-11 the owner typed linkedin://job/4488435682 into Safari on the iPhone, and the LinkedIn app opened on that job. Not seen yet: a tap in the home-screen web app. They wait for the owner's phone check after the deploy.

ACs #1 and #2: on 2026-12-13, after the deploy of edge-sieve:128211b, the owner opened sieve from the home screen of the iPhone. Open posting on a LinkedIn posting, the LinkedIn link in the Sources tile and Open posting on the board each opened the LinkedIn app on the job.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
In sieve opened from the home screen of an iPhone or iPad, a link to a LinkedIn job now opens the job in the LinkedIn app, not in the in-app browser. The link is the LinkedIn app link `linkedin://job/<id>`, with the job ID read from the posting's URL. It opens in the same window, so sieve keeps its page. This holds for Open posting and the LinkedIn source link in the detail view, Open posting on the board, and the `o` key. In a browser tab, in a Safari web app on a Mac, and for postings of other sources, the links open the web page in a new tab as before.

The code is `src/client/src/lib/postingLink.ts` and `src/client/src/components/PostingLink.tsx`. The OpenSpec change linkedin-app-links is archived and synced into job-browsing. GLOSSARY.md has the terms Home-screen web app and LinkedIn app link.

Verification: unit tests in postingLink, DetailPanel, BoardPage and JobsPage; the verifier passed all criteria, and a re-check of the review fixes; `node scripts/verify.mjs --affected` and `pnpm test` (792 tests) pass; the owner's tap test on the iPhone after the deploy passed.

Risks: LinkedIn documents no app addresses, so a later LinkedIn app could drop the form. The fix is one string in postingLink.ts. Without the LinkedIn app, a tap in the home-screen web app does nothing. No follow-up work.
<!-- SECTION:FINAL_SUMMARY:END -->
