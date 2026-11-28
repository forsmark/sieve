# Tasks

## 1. Detail view

- [x] 1.1 In `src/client/src/features/jobs/DetailPanel.tsx`, add `@max-3xl:[overflow-anchor:none]` to the Cover letter and Expanded analysis tiles, with the comment design.md describes. Verify in the built client that both tiles compute `overflow-anchor: none` at 1440x900 and `auto` at 2560x1300.

## 2. Checks

- [x] 2.1 Add an e2e check at 1440x900: open a posting, scroll the detail view so the description heading is 200px below its top, activate the heading, and expect the heading within 2px of where it was and the first line of the description in view below it. Activate the heading again and expect the heading within 2px of where it was. Verify that the check fails with 1.1 reverted and passes with it, and that `node e2e/run.mjs` passes all checks.
  The new scenario file `e2e/scenario-description.mjs` runs the check at 1440x900 and at 390x844 with touch. With 1.1 reverted, both opening checks fail (the heading moved from 200px to -56px and to -153px); with it, 53 of 53 checks pass.
- [x] 2.2 Map "Expanding keeps the place" to the e2e check in `e2e/coverage/job-browsing.json`. Verify that `pnpm check` reports only that scenario as in no spec until the archive, and that `spec-checks verify` passes on a synced copy.
  The coverage check reads only vitest, Playwright and node-test tests, so the scenario maps to a unit test in `DetailPanel.test.tsx` that checks the cause, and its `checked` names the e2e checks. The unit test fails with 1.1 reverted.
- [x] 2.3 With a description of several screens, check at 390x844 with touch and at 1440x900: after the panel is scrolled down, opening the description keeps the heading in place and shows the first line. Save a screenshot of each. Headless Chrome stands in for Safari, which uses the same anchoring rules; the owner checks it on an iPhone after the deploy.
  With a description of 14 paragraphs, the panel stayed at 299px (1440x900) and 309px (390x844), and the first line showed 40px and 52px below the heading's top. At 2560x1300 the two tiles keep `overflow-anchor: auto`. Screenshots: `scratchpad/desc/desktop-after.png`, `phone-after.png`, `wide-after.png`.

## 3. Ship

- [x] 3.1 After the owner approves the diff, merge to `main`, push, and run `portal app deploy sieve`. Verify that the deploy reports healthy.
  f43dbe6 deployed healthy on 2026-11-28, under the owner's standing approval to merge and deploy. The shipped stylesheet holds `overflow-anchor:none`.
