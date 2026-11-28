# Tasks

## 1. Models and efforts

- [x] 1.1 Add `CLAUDE_MODELS`, `CLAUDE_EFFORTS` and `timeoutFor(effort, base)` to `src/server/llm/claude-code.ts`, widen `ClaudeCodeConfig.effort` to the four levels, and add `llm.claudeModel` (default `claude-haiku-5-5`) and the wider `llm.claudeEffort` to `src/server/kernel/settings.ts`. `createClient` passes the model, the effort and the timeout. Verify with tests in `src/server/llm/llm.test.ts`: a fake `claude` command receives `--model claude-sonnet-5-5 --effort high` for "User selects Claude Code", `claude-haiku-5-5` and `low` with no stored model for "Default Claude model", and the timeout steps.
- [x] 1.2 `PUT /api/llm` takes `claudeModel` and the four efforts through enums built from the lists, and `GET /api/llm` returns the stored model and both lists. Update `LlmSettingsDto` in `src/shared/api.ts`. Verify with tests in `src/server/http/app.test.ts`: a save with Sonnet 5.5 at `xhigh`, a refused unknown model, a refused `max` effort, and stored scores unchanged after a model change for "Model change keeps scores".
- [x] 1.3 In the Claude Code branch of the language model form in `SettingsPage.tsx`, replace the effort segment and the model line with the selects "Model" and "Effort", fed by the lists from the DTO. Drop the expanded analysis from the note about what always uses Fable 5.2. Verify with tests in `SettingsPage.test.tsx` that the selects save the chosen model and effort, and that the note names only the CV digest and the cover letters.

## 2. Analysis model

- [x] 2.1 Add the `analysis` setting, `getAnalysisClient()`, `generateAnalysisObject()` and `setAnalysisClientForTests()` to `src/server/llm/index.ts`, and switch `analysis/service.ts` to them. `getWritingClient()` stays for the CV digest and the cover letters. Verify with tests in `llm.test.ts`: the analysis client follows the setting (Opus 5.5 at high), defaults to Fable 5.2 at medium, and the writing client stays Fable 5.2 at medium whatever the analysis setting says. Add a test in the analysis tests that a ready analysis leaves the total and part scores as they were, for "Analysis leaves the score alone".
- [x] 2.2 Add `GET` and `PUT /api/analysis/settings` with the DTO in `src/shared/api.ts`, enum checks, and the threshold rounded and clamped to 0..100. Verify with tests in `app.test.ts` for the defaults, a save, a refused unknown model, a refused `max` effort and a clamped threshold.

## 3. Automatic analysis

- [x] 3.1 Add `src/server/analysis/auto.ts` with `queueAutomaticAnalysis(postingId, total)` as design.md describes, and call it from `storeScore` on the first score, after the automatic dismissal. Verify with tests for every scenario of *Automatic analysis* that the server decides: off by default, a first score of 75 at threshold 75, 74 below it, threshold 85 with a score of 80, a rescore above the threshold, turning it on with scored postings present, an analysis that exists before the first score, and a dismissed posting (dismissed by the user and dismissed automatically).
- [x] 3.2 Add the `auto_analysis_log` table to `src/server/kernel/schema.ts` with a drizzle migration, the limit check and the log row in `queueAutomaticAnalysis`, and the pruning of rows older than 7 days next to the pruning of finished tasks. Verify with tests for every scenario of *Automatic analysis limit* that the server decides: at the limit, the limit freeing up after 24 hours (with a fake clock), analyses by hand not counted, and a removed analysis and a clear of the postings still counted. Generate the migration with `pnpm db:generate`, and verify that a fresh test database migrates.
- [x] 3.3 Queue automatic analyses at priority −1, and make `requestMatchAnalyses` raise the pending task of a posting it skips to priority 0. Verify with tests in `src/server/kernel/kernel.test.ts` or the analysis tests: with two automatic analyses waiting, a requested cover letter and a requested analysis of a third posting are claimed first ("Requested work goes first"), and a request for a waiting automatic analysis is claimed before the other one ("User asks for a waiting automatic analysis").

## 4. Settings section

- [x] 4.1 Add the section "Expanded analysis" to `SettingsPage.tsx` after "Language model", with its link in the section navigation, the endpoints in `src/client/src/api/`, and a query key: model and effort selects, the automatic analysis checkbox, the threshold field while it is on, the count of the last 24 hours against the limit, the cost note and a save button. Verify with tests in `SettingsPage.test.tsx`: the defaults show Fable 5.2, Medium, off and 75; a save sends the chosen values; the note states that each analysis sends the CV text and the posting text to Anthropic and counts against the Claude usage ("Settings state the cost"); with a count of 12 from the server the section states 12 of 20 ("Settings show the count").
- [x] 4.2 Check that a card shows the running analysis and then its verdict when the server queues an automatic analysis, through the existing `posting.updated` event. Verify with a test that a posting with a pending analysis from the server shows the running state on its card and the verdict after the next event, for "New posting scores at the threshold".

## 5. Collapsible description

- [x] 5.1 Add the collapsible mode to `Tile` in `DetailPanel.tsx` and use it for "Description", as design.md describes. Verify with tests in `DetailPanel.test.tsx` for "Description starts collapsed" (heading button with `aria-expanded="false"`, no description text), "User expands the description" (text shown, a second activation hides it), "Next posting starts collapsed", and "Posting has no description" (the sentence and no button).
- [x] 5.2 Update the detail mosaic paragraph in `DESIGN.md` for the collapsed description, and the models line in `PRODUCT.md`. Verify that both name the models and the defaults this change sets.

## 6. Coverage and checks

- [x] 6.1 Add every new and changed scenario of the three delta specs to `e2e/coverage/job-browsing.json`, `job-matching.json` and `match-analysis.json`, with the tests from groups 1 to 5. Mark a scenario whose text changed and whose existing test already covers it as `checked`, with the reason. Verify that `pnpm test` passes, that `pnpm check` fails only on the new scenarios as "in no spec" until the archive syncs the deltas, and that `spec-checks verify` passes on a synced copy.
  - Done: `pnpm check` reports 25 entries as in no spec and passes otherwise. In a throwaway worktree after `openspec archive claude-settings --yes`, `spec-checks verify` passed all 6 checks (248 of 248 scenarios mapped).
- [x] 6.2 Check all new interface copy with the `fstack:humanize` skill: the two selects, the section "Expanded analysis", its note and the count, the disclosure heading. Verify that no finding is left.
- [x] 6.3 Run `node e2e/run.mjs`. Update any check that reads the description text so that it expands the description first. Verify that no check fails that passes on `main`.
- [x] 6.4 In a built client, check the detail view and the two Settings sections at 390x844 with touch emulation and at 1440x900. Verify in screenshots that the description is collapsed and expands, the selects fit at 390 px, and focusing a select or the threshold field does not zoom the page.

## 7. Ship

- [x] 7.1 After the owner approves the diff, merge to `main`, push, and run `portal app deploy sieve`. Verify that the deploy reports healthy and that `https://olympus.tailf4d52f.ts.net/sieve/settings` shows the section "Expanded analysis".
  95c6b3d deployed healthy on 2026-11-28. The page is behind portal sign-in, so the check is on the shipped bundle: `/app/dist/client/assets/SettingsPage-*.js` holds "Expanded analysis".

## Workflow follow-up

- At the sync gate, the owner answers the sync question. Then archive the change and run `pnpm check`.
