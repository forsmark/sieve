## ADDED Requirements

### Requirement: Description keeps its place
When the user expands or collapses the description in the detail view, the system SHALL leave the heading of the description where it was in the detail view.

#### Scenario: Expanding keeps the place
- **WHEN** the user has scrolled the detail view down and activates the heading of a collapsed description
- **THEN** the heading stays where it was, and the first line of the description shows below it
- **AND** activating the heading again leaves the heading where it was
