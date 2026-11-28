## MODIFIED Requirements

### Requirement: Application board
The system SHALL show applications on a board with one column for each stage. The system SHALL let the user move a card between columns by drag and by keyboard. After a move by keyboard, the system SHALL keep focus on the moved card in its new column. After a move with the stage menu of a card, the system SHALL move focus to that card's stage menu in its new column and scroll it into view.

#### Scenario: User drags a card
- **WHEN** the user drags a card to another column
- **THEN** the application takes the stage of that column
- **AND** the change persists after a reload

#### Scenario: Move fails
- **WHEN** the system cannot store a stage change
- **THEN** the card returns to its earlier column and the system reports the error

#### Scenario: User moves a card with the keyboard
- **WHEN** the user focuses a card and presses Shift with the right arrow twice
- **THEN** the card is two columns to the right
- **AND** focus is on the card

#### Scenario: Keyboard move fails
- **WHEN** a move by keyboard cannot be stored and the card returns to its earlier column
- **THEN** focus is on the card in its earlier column

#### Scenario: User moves a card with the stage menu
- **WHEN** the user selects another stage in the stage menu of a card
- **THEN** the card is in the column of that stage
- **AND** focus is on the stage menu of the card in that column, and the menu is in view
