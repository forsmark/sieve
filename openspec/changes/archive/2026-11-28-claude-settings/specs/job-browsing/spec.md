## MODIFIED Requirements

### Requirement: Job detail view
The system SHALL show a detail view for a selected posting next to the list on wide screens and as a full screen on narrow screens. The detail view SHALL show the score breakdown by dimension, matched skills, missing skills, the assessment, the extracted facts, the full description, and links to every source. The description SHALL start collapsed each time a posting opens. The user SHALL be able to expand and collapse it.

#### Scenario: User selects a posting
- **WHEN** the user selects a row
- **THEN** the detail view shows that posting and the list keeps its scroll position

#### Scenario: Posting is expired
- **WHEN** the selected posting's link is marked as expired
- **THEN** the detail view states that the posting may no longer be available

#### Scenario: Description starts collapsed
- **WHEN** the user opens a posting that has a description
- **THEN** the detail view shows the heading of the description and not its text
- **AND** the heading states that it expands the description

#### Scenario: User expands the description
- **WHEN** the user activates the heading of a collapsed description
- **THEN** the detail view shows the full description
- **AND** activating the heading again collapses it

#### Scenario: Next posting starts collapsed
- **WHEN** the user expanded the description of one posting and opens another posting
- **THEN** the description of the other posting is collapsed

#### Scenario: Posting has no description
- **WHEN** the source gave no description for the posting
- **THEN** the detail view states that and offers nothing to expand

### Requirement: Settings screens
The system SHALL provide screens to manage the CV and profile, the preferences and weights, the sources and search terms, the schedule, the language model provider, the expanded analysis, and the notifications.

#### Scenario: User tests the language model provider
- **WHEN** the user selects a provider, enters its settings, and requests a test
- **THEN** the system reports whether the provider responds and whether the selected model is available

#### Scenario: Provider sends data off the machine
- **WHEN** the user selects the Claude Code provider
- **THEN** the settings screen states that posting text and profile data leave the machine
