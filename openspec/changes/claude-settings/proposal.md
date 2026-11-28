# Proposal

## Why

The description is the longest tile in the detail view, and it pushes the cover letter, the analysis and the sources far down, mostly on a phone. The user reads the score, the skills and the facts first and opens the description only when a posting looks worth it.

The models behind Claude Code are fixed today: Haiku 5.5 for matching, at low or medium effort, and Fable 5.2 at medium effort for the expanded analysis. The user wants to trade cost against care for each of the two. The user also wants the analysis to start on its own for a posting that scores high, so it is ready when the user opens the posting.

## What Changes

- The "Description" tile in the detail view starts collapsed each time a posting opens. Its heading is a button that expands and collapses the text. The stored posting copy in the application panel does not change.
- With the Claude Code provider, the Language model section of Settings gets a model choice: Haiku 5.5, Sonnet 5.5, Opus 5.5 or Fable 5.2. The effort choice grows from low and medium to low, medium, high and extra high. Extra high is the top level; max is not offered. The default stays Haiku 5.5 at low effort.
- A new Settings section, "Expanded analysis", has its own model and effort choice from the same lists, with Fable 5.2 at medium effort as the default. The CV digest and the cover letters keep Fable 5.2 at medium effort.
- The same section has an automatic analysis, off by default, with a threshold of 75. When it is on, a posting that receives its first score at or above the threshold gets an analysis queued, unless it already has one or is dismissed. A rescore that moves a posting above the threshold queues nothing, and turning the option on queues nothing for postings scored earlier. This follows the rule of the score notification in `notifications`.
- At most 20 automatic analyses are queued in any 24 hours. A posting that scores above the threshold while the limit is reached gets none, and the user can still start one by hand. The section shows how many of the 20 were used in the last 24 hours.
- Automatic analyses wait behind writing work the user asked for, such as a cover letter or an analysis started by hand.
- The section states that each analysis sends the CV text and the posting text to Anthropic and counts against the Claude usage.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `job-browsing`: *Job detail view* gets the collapsed description. *Settings screens* lists the expanded analysis screen.
- `job-matching`: *Language model provider selection* lets the user select the Claude model and a wider effort range.
- `match-analysis`: *Expanded match analysis* uses the model and effort the user selects. Two new requirements, *Automatic analysis* and *Automatic analysis limit*.

## Impact

- Server:
  - `src/server/kernel/settings.ts`: `llm.claudeModel`, a wider `llm.claudeEffort`, and a new `analysis` setting with the model, the effort, the switch and the threshold.
  - `src/server/llm/`: the matching client takes the model from the setting. A new analysis client takes the model and effort from the `analysis` setting. The writing client for the CV digest and cover letters stays fixed. Timeouts grow with the effort.
  - `src/server/matching/handlers.ts`: `storeScore` queues the automatic analysis.
  - `src/server/analysis/service.ts`: uses the analysis client, and a request by hand raises the priority of an automatic analysis that waits.
  - `src/server/http/app.ts`: `PUT /api/llm` takes the model and the new effort levels. New routes `GET` and `PUT /api/analysis/settings`.
- Client: `DetailPanel.tsx` (the collapsible tile), `SettingsPage.tsx` (the model choice and the new section), `src/client/src/api/`, and the DTOs in `src/shared/api.ts`.
- Docs: `PRODUCT.md` (which models run what) and `DESIGN.md` (the detail mosaic).
- Data: a new table `auto_analysis_log` with one row for each automatic analysis queued, and its migration. A stored analysis already holds the model that wrote it.
- Cost: a larger model or a higher effort costs more Claude usage per call, and the automatic analysis makes one Fable 5.2 call by default for each posting above the threshold, at most 20 in any 24 hours. The option is off by default, and the section states the cost.

## Claims checked

- cover-letters › Cover letter generation: "SHALL use the Claude Code command line with Fable 5.2 at medium effort". The letters keep their own fixed client. No conflict.
- candidate-profile › Structured profile: "Fable 5.2 at medium effort, whatever provider the user selected for matching". The CV digest keeps the fixed client. No conflict.
- notifications › High score notification: "SHALL notify at most once for each posting", on the first score at or above the threshold. The automatic analysis uses the same trigger and its own threshold. A posting that comes back after *Clear postings* is a new record and can get a second automatic analysis, as it can get a second notification. Accepted.
- job-browsing › Job detail view: "SHALL show … the full description". The description is still shown in full, after one tap. The requirement says so in this change.
- match-analysis › Expanded match analysis: "SHALL write an expanded match analysis for a posting when the user asks for one". The automatic analysis is a second trigger. This change adds it as its own requirement and keeps the first sentence, since a request by hand still works the same.
- match-analysis › Expanded match analysis, scenario "Matching is paused": an analysis still runs at once. Automatic analyses run in the same writing lane, so they also run while matching is paused. No conflict.
- job-matching › Language model provider selection, scenario "Provider change keeps scores": a change of the model or the effort keeps the scores the same way. No conflict.
