# Design

## Context

- `src/server/llm/claude-code.ts` fixes the matching model (`CLAUDE_CODE_MODEL`, Haiku 5.5) and the writing model (`WRITING_MODEL`, Fable 5.2 at medium). `getWritingClient()` in `src/server/llm/index.ts` serves three tasks: the CV digest (`profile/derive.ts`), cover letters (`letters/service.ts`) and the expanded analysis (`analysis/service.ts`).
- The `llm` setting holds `claudeEffort: 'low' | 'medium'`. `getSetting` merges a stored object over the defaults, so a new field with a default needs no migration.
- All four models take every effort level from low to max, and the `claude` command takes `--effort low|medium|high|xhigh|max`. The owner set extra high as the top level, so max is not offered.
- Writing tasks share one lane with a concurrency of 1. `claim()` orders by `priority DESC, id ASC`, and `enqueue` takes a priority, default 0.
- `storeScore` in `matching/handlers.ts` knows when a posting gets its first score. It already runs the automatic dismissal and the notification there.
- `analysis/service.ts` imports `previewTotal` and `storeScore` from `matching/handlers.ts`.

## Goals / Non-Goals

**Goals:**

- One model list and one effort list, used by both choices.
- The CV digest and cover letters keep exactly today's model and effort.

**Non-Goals:**

- A model choice for the local endpoint, which already has its free-text model field.
- A test call that checks the selected Claude model. The save keeps running `claude --version` only, which costs nothing.
- Storing the effort with an analysis. The analysis keeps storing its model.
- Collapsing the posting copy in the application panel.

## Decisions

### Models and efforts as fixed lists of full model ids

`claude-code.ts` exports `CLAUDE_MODELS` (`claude-haiku-5-5`, `claude-sonnet-5-5`, `claude-opus-5-5`, `claude-fable-5-2`, each with a label) and `CLAUDE_EFFORTS` (`low`, `medium`, `high`, `xhigh`, labelled Low, Medium, High, Extra high). The server checks both with zod enums built from these lists. The client gets the lists from the DTOs, so it never holds its own copy.

Full ids rather than aliases such as `opus`: an alias moves to a new model when one ships, and the user's choice would change without the user knowing. A free-text model field was rejected because a typo fails only at the next call, as a match failure.

### Settings

- `llm` gains `claudeModel` (default `claude-haiku-5-5`). `claudeEffort` takes the four levels (default stays `low`). `createClient` passes both to `createClaudeCodeClient`. `LlmSettingsDto.claudeModel` comes from the setting, not from the constant, and the DTO gains the two lists.
- A new key `analysis`: `{ model: 'claude-fable-5-2', effort: 'medium', autoEnabled: false, autoThreshold: 75 }`. `GET /api/analysis/settings` returns it with the two lists. `PUT /api/analysis/settings` takes it whole, checks the enums, and rounds and clamps the threshold to 0..100, as the notification threshold does.

A separate key, rather than more fields on `llm`, because `saveLlmSettings` runs a health test of the matching provider and refuses a provider that does not answer. The analysis settings have nothing to test and must not be refused with it.

### Three clients

- The matching client: `createClient(getSetting('llm'))` as today, now with the model.
- A new `getAnalysisClient()` and `generateAnalysisObject()` in `llm/index.ts`, built from the `analysis` setting each call, with a test override like `setWritingClientForTests`. Like the writing client, a failure does not pause a lane.
- `getWritingClient()` keeps `WRITING_MODEL` and `WRITING_EFFORT` and now serves only the CV digest and the cover letters.

Timeouts grow with the effort, because a high effort on a large model can run for minutes. Matching: 120 s at low and medium, 300 s at high, 600 s at extra high. Analysis: 300 s at low and medium, 600 s at high, 900 s at extra high. One helper, `timeoutFor(effort, base)`, holds the steps.

### Automatic analysis

A new module `src/server/analysis/auto.ts` exports `queueAutomaticAnalysis(postingId, total)`. It imports only kernel modules (`db`, `settings`, `tasks`, `events`, `clock`), so `matching/handlers.ts` can import it without a cycle through `analysis/service.ts`.

`storeScore` calls it on the first score, after the automatic dismissal, next to `queueNotification`. It does nothing unless all of these hold:

- `analysis.autoEnabled` is true and `total >= analysis.autoThreshold`,
- the posting's `triage_status` is not `dismissed`, read again after the dismissal step,
- the posting has no row in `match_analyses`, in any state.

- fewer than 20 rows in `auto_analysis_log` have a `queued_at` in the last 24 hours.

Then, in one transaction, it inserts the `pending` row and a log row, enqueues `match_analysis` with priority −1, and publishes `posting.updated`, the same as a request by hand. It needs no CV check: a posting with a score has a profile.

`requestMatchAnalyses` skips a posting whose analysis is already pending, as today, and now also raises the pending task of that posting to priority 0. So a request by hand never waits behind the automatic queue, which covers the scenario "User asks for a waiting automatic analysis".

### The daily limit

`auto_analysis_log` (`id`, `posting_id`, `queued_at`, an index on `queued_at`) is its own table, with a drizzle migration. A column on `match_analyses` was rejected: removing an analysis or clearing the postings deletes that row, so the count would drop and a clear followed by a fetch could queue another 20 at once. Rows older than 7 days are pruned with the finished tasks. The limit of 20 is a constant, `AUTO_ANALYSES_PER_DAY`, not a setting. `GET /api/analysis/settings` returns the count of the last 24 hours and the limit, and the section shows them.

The first-score trigger was chosen over "any score at or above the threshold" for the same reason the notification uses it: a change of weights rescores every posting, and the user would get a burst of analyses for postings already read.

### Collapsible description

`Tile` gets an optional `collapsible` mode. The title becomes a `<button>` inside the `<h3>`, with `aria-expanded` and `aria-controls` pointing at the body, a chevron, and a visible word that says what a tap does. The body is not rendered while collapsed. The open state lives in the description tile, keyed by the posting id, so each posting opens collapsed. The tile without a description keeps its plain heading and its sentence.

The button is the whole heading row, at least 44 px high on touch screens, as the other touch targets in the detail view are.

### Settings screen

- In the Claude Code branch of the language model form, two selects replace the effort segment and the model line: "Model" and "Effort". Selects give both choices one shape, and four efforts with their labels do not fit a segmented control at 390 px.
- A new section "Expanded analysis" after "Language model", with its link in the section navigation: the model and effort selects, a checkbox for the automatic analysis, the threshold field (shown while the checkbox is on), the cost note, and a save button. The selects and the field use the existing form controls, which render at 16 px so iOS does not zoom.
- The note in the language model form that says what always uses Fable 5.2 drops the analysis and names only the CV digest and the cover letters.

## Risks / Trade-offs

- [A first fetch from a new source can score many postings above the threshold at once, and each costs a Fable 5.2 call by default] → The option is off by default, the section states the cost, the limit stops at 20 in any 24 hours, and the queue runs one analysis at a time behind all requested work.
- [The limit can skip the best postings of a large fetch, since the first 20 to score win, not the 20 highest] → Accepted. The section shows when the limit is used up, and the user can start an analysis by hand.
- [A high effort on a large model makes matching slow, and the match queue grows] → The user picks it. The timeouts stop a call that hangs.
- [Automatic analyses at priority −1 can wait a long time while the user keeps asking for letters] → Accepted. Requested work matters more to the user.
- [The posting of a running automatic analysis is dismissed] → The analysis finishes and is kept, as it is for an analysis by hand.

## Migration Plan

One drizzle migration adds `auto_analysis_log`. Stored `llm` values without `claudeModel` read the default. After a rollback, the older code ignores `claudeModel` and passes a stored effort of `high` or above to the `claude` command, which accepts it, so matching keeps working. The older Settings form then shows no effort selected until the user picks low or medium.
