# match-analysis Specification

## Purpose
Gives the user a deeper comparison of selected postings with the CV than the score gives, so that the user can decide whether to apply.

## Requirements

### Requirement: Expanded match analysis
The system SHALL write an expanded match analysis for a posting when the user asks for one. The system SHALL use the Claude Code command line, whatever provider the user selected for matching. The user SHALL select its model and effort, separately from those of matching, from the lists that `job-matching` gives in *Language model provider selection*. The default SHALL be Fable 5.2 at medium effort. The analysis SHALL NOT change the score of the posting.

#### Scenario: User analyzes one posting
- **WHEN** the user asks for an expanded analysis of a posting and a CV exists
- **THEN** the system writes the analysis from the posting, the CV, the profile, the preferences, and the earlier score, and shows it with the posting

#### Scenario: User analyzes selected postings
- **WHEN** the user selects postings in the list and starts the analysis
- **THEN** the system queues one analysis for each selected posting
- **AND** each card shows that the analysis runs, and then its verdict

#### Scenario: Too many postings are selected
- **WHEN** the user starts the analysis for more than 20 postings in one request
- **THEN** the system refuses and states the limit

#### Scenario: No CV and no profile exist
- **WHEN** the user asks for an analysis and the system holds neither a CV text nor a profile
- **THEN** the system refuses and tells the user to import a CV

#### Scenario: Matching is paused
- **WHEN** matching is paused or the match queue holds work
- **THEN** an analysis request still runs at once

#### Scenario: Analysis fails
- **WHEN** the model call fails
- **THEN** the system reports the cause and keeps an earlier analysis for that posting

#### Scenario: User selects the analysis model
- **WHEN** the user selects Opus 5.5 at high effort for the analysis
- **THEN** later analyses use the Claude Code command line with Opus 5.5 at high effort
- **AND** match work keeps the model and effort selected for matching

#### Scenario: Default analysis model
- **WHEN** the user has selected no model and no effort for the analysis
- **THEN** the analysis uses Fable 5.2 at medium effort

#### Scenario: Analysis leaves the score alone
- **WHEN** an analysis of a scored posting is ready
- **THEN** the posting keeps the total score and the part scores it had before

### Requirement: Analysis content
The analysis SHALL hold a verdict of "apply", "consider", or "skip", a summary, strengths, gaps, questions to ask the employer, and points to emphasize in an application. The analysis SHALL use only facts from the posting, the CV, the profile, and the preferences.

#### Scenario: Analysis is ready
- **WHEN** the model returns the analysis
- **THEN** the posting shows the verdict and the summary
- **AND** each strength shows its evidence from the CV, and each gap shows a severity and a mitigation

#### Scenario: Model returns another form
- **WHEN** the answer of the model does not hold the required parts
- **THEN** the system stores no analysis from that answer and reports a failure

### Requirement: Analysis storage
The system SHALL store one expanded analysis for each posting, with the model and the date. The user SHALL be able to run the analysis again and remove it. The interface SHALL state that the CV text and the posting text go to Anthropic.

#### Scenario: User runs the analysis again
- **WHEN** the user runs the analysis again for a posting that has one
- **THEN** the earlier analysis stays readable until the new one is ready

#### Scenario: User removes the analysis
- **WHEN** the user removes the analysis of a posting
- **THEN** the posting and its card show no analysis

#### Scenario: Analysis is stored with model and date
- **WHEN** the analysis of a posting is ready
- **THEN** the system stores it with the model and the date it was written
- **AND** a new analysis of the same posting replaces it, so the posting holds one analysis

#### Scenario: Data notice
- **WHEN** the user views the analysis section of a posting
- **THEN** the interface states that the CV text and the posting text are sent to Anthropic

### Requirement: Automatic analysis
The system SHALL let the user turn on an automatic analysis of postings with a high score. It SHALL be off by default, with a threshold of 75 that the user can change. When it is on, the system SHALL queue an analysis for a posting that receives its first score at or above the threshold, unless the posting already has an analysis or is dismissed. Automatic analyses SHALL wait behind writing work that the user asked for.

#### Scenario: Automatic analysis is off by default
- **WHEN** the user has not turned on the automatic analysis and a new posting receives a first score of 90
- **THEN** the system queues no analysis for it

#### Scenario: New posting scores at the threshold
- **WHEN** the automatic analysis is on with the threshold 75 and a new posting receives a first score of 75
- **THEN** the system queues an analysis for the posting
- **AND** its card shows that the analysis runs, and then its verdict

#### Scenario: New posting scores below the threshold
- **WHEN** the automatic analysis is on with the threshold 75 and a new posting receives a first score of 74
- **THEN** the system queues no analysis for it

#### Scenario: User changes the threshold
- **WHEN** the user sets the threshold to 85 and a new posting then receives a first score of 80
- **THEN** the system queues no analysis for it

#### Scenario: Rescore moves a posting above the threshold
- **WHEN** the automatic analysis is on and a rescore moves an already scored posting above the threshold
- **THEN** the system queues no analysis for it

#### Scenario: Turning it on leaves earlier postings alone
- **WHEN** the user turns on the automatic analysis while scored postings above the threshold exist
- **THEN** the system queues no analysis for those postings

#### Scenario: Posting already has an analysis
- **WHEN** the user started an analysis of a posting before its first score, and the posting then receives a first score above the threshold
- **THEN** the system queues no second analysis for it

#### Scenario: Dismissed posting
- **WHEN** a posting is dismissed before or at its first score, and that score is above the threshold
- **THEN** the system queues no analysis for it

#### Scenario: Requested work goes first
- **WHEN** automatic analyses wait in the queue and the user asks for a cover letter or an analysis of another posting
- **THEN** the requested work runs before the automatic analyses that wait

#### Scenario: User asks for a waiting automatic analysis
- **WHEN** an automatic analysis of a posting waits in the queue and the user asks for an analysis of that posting
- **THEN** that analysis runs before the other automatic analyses that wait

#### Scenario: Settings state the cost
- **WHEN** the user views the automatic analysis setting
- **THEN** the screen states that each analysis sends the CV text and the posting text to Anthropic and counts against the Claude usage

### Requirement: Automatic analysis limit
The system SHALL queue at most 20 automatic analyses in any 24 hours. A posting that receives its first score above the threshold while the limit is reached SHALL get no automatic analysis. The settings screen SHALL state how many automatic analyses the system queued in the last 24 hours.

#### Scenario: Limit is reached
- **WHEN** the system queued 20 automatic analyses in the last 24 hours and a new posting receives a first score above the threshold
- **THEN** the system queues no analysis for it
- **AND** the user can still start an analysis of that posting by hand

#### Scenario: Limit frees up
- **WHEN** the oldest of the last 20 automatic analyses was queued more than 24 hours ago and a new posting receives a first score above the threshold
- **THEN** the system queues an analysis for it

#### Scenario: Analysis by hand does not count
- **WHEN** the user starts analyses by hand
- **THEN** they do not count toward the limit of automatic analyses

#### Scenario: Removed analyses still count
- **WHEN** the user removes an automatic analysis, or clears the postings, within 24 hours of its queueing
- **THEN** that analysis still counts toward the limit until 24 hours have passed

#### Scenario: Settings show the count
- **WHEN** the system queued 12 automatic analyses in the last 24 hours and the user views the automatic analysis setting
- **THEN** the screen states that 12 of 20 were queued in the last 24 hours

#### Scenario: Claude Code is not available
- **WHEN** an automatic analysis fails because the claude command is missing or not logged in, or the Claude service refuses the call as unavailable or rate limited
- **THEN** the posting shows no analysis
- **AND** that analysis does not count toward the limit

#### Scenario: Automatic analysis times out
- **WHEN** an automatic analysis runs longer than its time limit and is stopped
- **THEN** the posting shows the failed analysis with the cause
- **AND** that analysis counts toward the limit
