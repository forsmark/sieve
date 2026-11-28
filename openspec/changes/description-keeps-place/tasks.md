# Tasks

## 1. Detail view

- [ ] 1.1 In `src/client/src/features/jobs/DetailPanel.tsx`, add `@max-3xl:[overflow-anchor:none]` to the Cover letter and Expanded analysis tiles, with the comment design.md describes. Verify in the built client that both tiles compute `overflow-anchor: none` at 1440x900 and `auto` at 2560x1300.

## 2. Checks

- [ ] 2.1 Add an e2e check at 1440x900: open a posting, scroll the detail view so the description heading is 200px below its top, activate the heading, and expect the heading within 2px of where it was and the first line of the description in view below it. Activate the heading again and expect the heading within 2px of where it was. Verify that the check fails with 1.1 reverted and passes with it, and that `node e2e/run.mjs` passes all checks.
- [ ] 2.2 Map "Expanding keeps the place" to the e2e check in `e2e/coverage/job-browsing.json`. Verify that `pnpm check` reports only that scenario as in no spec until the archive, and that `spec-checks verify` passes on a synced copy.
- [ ] 2.3 With a description of several screens, check at 390x844 with touch and at 1440x900: after the panel is scrolled down, opening the description keeps the heading in place and shows the first line. Save a screenshot of each. Headless Chrome stands in for Safari, which uses the same anchoring rules; the owner checks it on an iPhone after the deploy.

## 3. Ship

- [ ] 3.1 After the owner approves the diff, merge to `main`, push, and run `portal app deploy sieve`. Verify that the deploy reports healthy.
