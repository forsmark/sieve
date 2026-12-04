# Tasks

## 1. Detail view

- [ ] 1.1 In `src/client/src/features/jobs/DetailPanel.tsx`, let `DescriptionTile` read `useMediaQuery(PHONE)` from `./media` and start with `useState(!phone)`, and reword its comment to say the description starts collapsed below 640px and expanded from 640px. Verify with the tests of 1.2.
- [ ] 1.2 In `src/client/src/features/jobs/DetailPanel.test.tsx`, under `description`: set `mockMedia({ width: 390 })` in "starts collapsed" and in "opens the next posting with its description collapsed"; add a test that a posting opens with its description expanded at 1440px, its heading saying it hides the text; add a test that at 1440px the next posting opens expanded after the user collapsed the one before; add a test that a posting opened at 1440px stays expanded after `set({ width: 390 })`, and one opened at 390px stays collapsed after `set({ width: 1440 })`. Verify that the new tests fail with 1.1 reverted and pass with it.
- [ ] 1.3 In `e2e/coverage/job-browsing.json`, map "Description starts expanded on a wider window", "Next posting starts expanded on a wider window" and "Window changes width while a posting is open" to the tests of 1.2. Verify that `spec-checks coverage` reports only these three scenarios as in no spec, until the archive.
- [ ] 1.4 Run the whole client suite, `pnpm test`. A test that relied on a collapsed description without setting a width gets `mockMedia({ width: 390 })` when it is about the phone, or stops reading text that the description now shows. Verify that `pnpm test` passes.
- [ ] 1.5 In DESIGN.md, *Collapsed description*: say that the description starts collapsed below 640px and expanded from 640px, each time a posting opens, and that a resize keeps its state. Verify that no other line of DESIGN.md says the description always starts collapsed.

## 2. End to end

- [ ] 2.1 In `e2e/scenario-description.mjs`, let the setup check that the description is open at 1440x900 and collapsed at 390x844, and at 1440x900 close it before it scrolls the heading to 200px. Verify that `node e2e/run.mjs` passes every check, and that with 1.1 reverted the setup check at 1440x900 fails.

## 3. Checks

- [ ] 3.1 Run `pnpm check`. Verify that it passes, with the spec checks reporting no fault apart from the three new scenarios of 1.3 before the archive.

## Workflow follow-up

- The owner answers the sync question, then the change is archived on this branch.
- The owner reviews the diff and merges the branch into `main`. A deploy follows only when the owner asks.
