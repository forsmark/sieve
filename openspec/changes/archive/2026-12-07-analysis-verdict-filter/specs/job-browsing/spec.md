## MODIFIED Requirements

### Requirement: Filters and search
The system SHALL let the user filter the list by triage status, source, work arrangement, minimum score, tag, age, and analysis verdict, and search by text in title, company, and description. The system SHALL show how many postings match. The verdict filter SHALL take one or more of the verdicts that `match-analysis` defines in *Analysis content*, and the choice of postings without a verdict. A posting SHALL count by the verdict of its stored analysis, also while that analysis runs again.

#### Scenario: User combines filters
- **WHEN** the user selects remote work and a minimum score of 70
- **THEN** the list shows only postings that meet both conditions

#### Scenario: No posting matches
- **WHEN** no posting matches the filters
- **THEN** the system shows an empty state with an action that clears the filters

#### Scenario: User filters by verdict
- **WHEN** the user selects the verdict "apply" in the filters
- **THEN** the list shows only postings whose analysis has the verdict "apply"
- **AND** the count states how many they are

#### Scenario: User selects two verdicts
- **WHEN** the user selects the verdicts "apply" and "consider"
- **THEN** the list shows the postings with either verdict, and no posting without an analysis

#### Scenario: User filters for postings without a verdict
- **WHEN** the user selects the choice of postings without a verdict
- **THEN** the list shows the postings that have no analysis, and those whose first analysis runs or failed

#### Scenario: Analysis runs again
- **WHEN** a posting has the verdict "apply", the user runs its analysis again, and the verdict "apply" is selected in the filters
- **THEN** the posting stays in the list while the new analysis runs

### Requirement: Bulk actions
The system SHALL let the user select several postings and apply one bulk action to all of them: a triage action, a rescore request, an analysis request, or marking them as read or as unread. When part of the list is selected, the select-all control SHALL show a mixed state. Using the select-all control in the mixed state SHALL clear the selection.

#### Scenario: User dismisses a selection
- **WHEN** the user selects five postings and chooses dismiss
- **THEN** the system dismisses all five and offers one undo action for the group

#### Scenario: User marks a selection as read
- **WHEN** the user selects three unread postings and chooses mark read
- **THEN** the three postings are no longer marked as unread
- **AND** no posting is selected

#### Scenario: Part of the list is selected
- **WHEN** the user selects some but not all of the postings in the list
- **THEN** the select-all control shows a mixed state, distinct from both checked and unchecked

#### Scenario: User clears a partial selection
- **WHEN** part of the list is selected and the user uses the select-all control
- **THEN** no posting is selected

## ADDED Requirements

### Requirement: Bulk actions on a narrow screen
Below 640px of window width, the system SHALL show the bulk actions in a bar at the bottom of the list. The bar SHALL show save, dismiss, and mark read as buttons, and SHALL offer every other bulk action in a menu.

#### Scenario: User selects postings on a phone
- **WHEN** the window is 390px wide and the user selects two postings
- **THEN** a bar at the bottom of the list shows the buttons Save, Dismiss, and Mark read

#### Scenario: User marks applied from the menu
- **WHEN** the window is 390px wide, two postings are selected, and the user chooses Applied in the menu of the bar
- **THEN** the system marks both postings as applied

#### Scenario: Menu holds the other bulk actions
- **WHEN** the window is 390px wide and the user opens the menu of the bar
- **THEN** the menu offers Restore, Applied, Rescore, Analyze, and Mark unread
