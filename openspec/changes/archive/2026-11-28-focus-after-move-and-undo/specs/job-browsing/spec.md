## ADDED Requirements

### Requirement: Undo returns the cursor
When the user undoes a triage action while the job list is open, the system SHALL move the list cursor to the posting that the undo brought back. When focus was in the list, or on the Undo of the message or of the undo control in the job list, the system SHALL move focus to that posting's card.

#### Scenario: User undoes with the keyboard
- **WHEN** the cursor is on a posting, the user dismisses it with the keyboard, the cursor moves to the next posting, and the user presses the undo key
- **THEN** the posting is back in the list with its earlier status
- **AND** the cursor and focus are on that posting

#### Scenario: User undoes from the message
- **WHEN** the user dismisses a posting and activates Undo in the message
- **THEN** the cursor and focus are on that posting

#### Scenario: User undoes from the undo control
- **WHEN** the message of a dismissal has closed and the user activates the undo control in the job list
- **THEN** the cursor and focus are on the posting that came back

#### Scenario: User undoes a bulk action
- **WHEN** the user undoes the dismissal of three selected postings
- **THEN** the cursor is on the first of them in list order

#### Scenario: Returned posting is filtered out
- **WHEN** the posting that the undo brought back does not show under the current filters
- **THEN** the cursor stays where it was

#### Scenario: Undo of an action that kept the posting in the list
- **WHEN** the user saves a posting, which stays in the list, and activates Undo in the message
- **THEN** the cursor stays where it was
- **AND** focus is on the card under the cursor

#### Scenario: Detail view shows another posting
- **WHEN** the detail view shows one posting and the user undoes the dismissal of another posting
- **THEN** the detail view shows the posting that came back
- **AND** the cursor is on it

#### Scenario: Focus is in the detail view
- **WHEN** focus is in the detail view and the user undoes a triage action
- **THEN** the cursor is on the posting that came back
- **AND** focus stays in the detail view
