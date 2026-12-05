## MODIFIED Requirements

### Requirement: Job detail view
The system SHALL show a detail view for a selected posting next to the list on wide screens and as a full screen on narrow screens. The detail view SHALL show the score breakdown by dimension, matched skills, missing skills, the assessment, the extracted facts, the full description, and links to every source. Below 640px of window width, the description SHALL start collapsed each time a posting opens. From 640px it SHALL start expanded. The user SHALL be able to expand and collapse it.

#### Scenario: User selects a posting
- **WHEN** the user selects a row
- **THEN** the detail view shows that posting and the list keeps its scroll position

#### Scenario: Posting is expired
- **WHEN** the selected posting's link is marked as expired
- **THEN** the detail view states that the posting may no longer be available

#### Scenario: Description starts collapsed
- **WHEN** the window is narrower than 640px and the user opens a posting that has a description
- **THEN** the detail view shows the heading of the description and not its text
- **AND** the heading states that it expands the description

#### Scenario: Description starts expanded on a wider window
- **WHEN** the window is 640px wide or wider and the user opens a posting that has a description
- **THEN** the detail view shows the full description
- **AND** the heading states that it collapses the description

#### Scenario: User expands the description
- **WHEN** the user activates the heading of a collapsed description
- **THEN** the detail view shows the full description
- **AND** activating the heading again collapses it

#### Scenario: Next posting starts collapsed
- **WHEN** the window is narrower than 640px, and the user expanded the description of one posting and opens another posting
- **THEN** the description of the other posting is collapsed

#### Scenario: Next posting starts expanded on a wider window
- **WHEN** the window is 640px wide or wider, and the user collapsed the description of one posting and opens another posting
- **THEN** the description of the other posting shows in full

#### Scenario: Window changes width while a posting is open
- **WHEN** a posting is open and the window crosses 640px of width, as on a resize or a rotation
- **THEN** the description stays collapsed or expanded as it was

#### Scenario: Posting has no description
- **WHEN** the source gave no description for the posting
- **THEN** the detail view states that and offers nothing to expand
