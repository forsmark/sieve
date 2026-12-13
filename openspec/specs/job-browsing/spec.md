# job-browsing Specification

## Purpose
Gives the user one interface to read the ranked postings, understand each score, and decide quickly which jobs to keep.

## Requirements

### Requirement: Ranked job list
The system SHALL show primary postings as a list in ranking order. Each row SHALL show the posting's title, company, and location as *Posting normalization* in `job-ingestion` stores them, and the source, work arrangement, total score, age, and match state.

#### Scenario: User opens the application
- **WHEN** the user opens the job list
- **THEN** the new and saved postings appear in the order that *Ranking order* in `job-matching` defines, highest score first

#### Scenario: Long list
- **WHEN** the list has more postings than fit on the screen
- **THEN** the system loads further postings as the user scrolls and the interface stays responsive

### Requirement: Score presentation
The system SHALL show the total score as a number with a color band for high, medium, and low. The system SHALL NOT use color as the only signal. A stale score SHALL carry a visible marker.

#### Scenario: Stale score
- **WHEN** a posting's score comes from an older profile version
- **THEN** the row shows the score with a stale marker

#### Scenario: Score in its color band
- **WHEN** a row shows a total score
- **THEN** the score appears as a number in the color of its band: high, medium, or low

#### Scenario: Band named in text
- **WHEN** a row shows a total score
- **THEN** the row also names the band in text, so the band reads without its color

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

### Requirement: Shareable view state
The system SHALL keep the selected posting, the active filters, and the sort order in the address of the page.

#### Scenario: User reloads the page
- **WHEN** the user reloads the page with filters and a selected posting
- **THEN** the same filters and the same posting are shown

### Requirement: Triage actions
The system SHALL let the user save, dismiss, or mark a posting as applied, and undo each action. A posting's triage status SHALL be one of new, saved, dismissed, or applied.

#### Scenario: User dismisses a posting
- **WHEN** the user dismisses a posting
- **THEN** the posting leaves the default list
- **AND** the system offers an undo action

#### Scenario: User marks a posting as applied
- **WHEN** the user marks a posting as applied
- **THEN** the system creates an application for it in the first stage of the application board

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

### Requirement: Default visibility
By default the list SHALL hide dismissed postings, excluded postings, and duplicates. The system SHALL let the user show each hidden group. An excluded posting SHALL show its exclusion reason.

#### Scenario: User shows excluded postings
- **WHEN** the user enables the excluded group
- **THEN** excluded postings appear with the reason for each

#### Scenario: Default list
- **WHEN** the user opens the job list without filters
- **THEN** dismissed postings, excluded postings, and duplicates do not appear

#### Scenario: User shows a hidden group
- **WHEN** the user enables the dismissed status, the excluded group, or the duplicate group
- **THEN** the postings of that group appear in the list

### Requirement: Unread tracking
The system SHALL mark a posting as unread until the user opens it. A posting that the detail view opens by itself after a triage action SHALL count as opened only after it stays open for 1.5 seconds. The system SHALL let the user filter by unread.

#### Scenario: New postings since the last visit
- **WHEN** a fetch run adds postings
- **THEN** the new postings appear as unread

#### Scenario: User opens an unread posting
- **WHEN** the user opens a posting that is marked as unread
- **THEN** the posting is no longer marked as unread

#### Scenario: User filters by unread
- **WHEN** the user enables the unread filter
- **THEN** the list shows only unread postings

#### Scenario: Next posting opens after a triage action
- **WHEN** the user triages the posting in the detail view, the detail view opens the next posting by itself, and that posting is unread
- **THEN** the next posting stays unread while it is open for less than 1.5 seconds
- **AND** it is no longer marked as unread once it has been open for 1.5 seconds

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

### Requirement: Keyboard operation
The system SHALL let the user move through the list and apply every triage action with the keyboard. The system SHALL list the shortcuts in the interface. When the user closes the detail view, the system SHALL move focus to the card of the posting that the detail view showed.

#### Scenario: User triages with the keyboard
- **WHEN** the user moves to the next posting and presses the save shortcut
- **THEN** the system saves that posting and keeps focus in the list

#### Scenario: Every triage action has a key
- **WHEN** the user presses the dismiss, applied, restore, or undo shortcut on a posting
- **THEN** the system applies that action to the posting

#### Scenario: User reads the shortcut list
- **WHEN** the user opens the shortcut list from the job list
- **THEN** the interface lists the keys that move through the list and the key of each triage action

#### Scenario: User closes the detail view
- **WHEN** the user opens a posting, moves focus into the detail view, and closes it
- **THEN** focus is on the card of that posting in the list

### Requirement: Swipe triage
On touch input, the system SHALL let the user move a posting one step along the statuses dismissed, new, saved, and applied by swiping its card in the list: to the right toward applied, to the left toward dismissed. A swipe from applied to saved SHALL remove the application only after the user confirms. Every other swipe SHALL offer the same undo as the other triage actions. A mouse drag SHALL NOT triage a posting.

#### Scenario: User swipes a new posting to the left
- **WHEN** the user swipes the card of a new posting far enough to the left on a touch screen and lifts the finger
- **THEN** the system dismisses the posting and the card leaves the default list
- **AND** the system offers an undo action
- **AND** the posting does not open

#### Scenario: User swipes a new posting to the right
- **WHEN** the user swipes the card of a new posting far enough to the right and lifts the finger
- **THEN** the system saves the posting
- **AND** the system offers an undo action

#### Scenario: User swipes a saved posting to the right
- **WHEN** the user swipes the card of a saved posting far enough to the right and lifts the finger
- **THEN** the system marks the posting as applied and creates its application in the first stage of the application board
- **AND** the system offers an undo action

#### Scenario: User swipes a saved posting to the left
- **WHEN** the user swipes the card of a saved posting far enough to the left and lifts the finger
- **THEN** the posting is new again and stays in the default list
- **AND** the system offers an undo action

#### Scenario: User swipes a dismissed posting to the right
- **WHEN** the list shows dismissed postings and the user swipes the card of a dismissed posting far enough to the right
- **THEN** the posting is new again
- **AND** the system offers an undo action

#### Scenario: Swipe past the end of the line
- **WHEN** the user swipes a dismissed posting to the left, or an applied posting to the right
- **THEN** the card does not move in that direction and the posting keeps its status

#### Scenario: User swipes an applied posting to the left
- **WHEN** the user swipes the card of an applied posting far enough to the left and lifts the finger
- **THEN** the card returns to its place and the system asks the user to confirm the removal of the application
- **AND** the question states that the notes and the history of the application are deleted and cannot be restored
- **AND** the posting stays applied until the user confirms

#### Scenario: User confirms the removal by swipe
- **WHEN** the user confirms the removal that a swipe asked for
- **THEN** the system removes the application as *Remove an application* in `application-tracking` defines, and the posting is saved
- **AND** the system offers no undo action

#### Scenario: User cancels the removal by swipe
- **WHEN** the user cancels the removal that a swipe asked for
- **THEN** the posting stays applied and keeps its application

#### Scenario: Mouse drag
- **WHEN** the user drags a card sideways with a mouse
- **THEN** the card stays in its place and the posting keeps its status

#### Scenario: Swipe while cards are selected
- **WHEN** other cards are selected for a bulk action and the user swipes one card
- **THEN** only the swiped posting changes its status
- **AND** the other cards stay selected

### Requirement: Swipe feedback
While a card moves under the finger, the system SHALL name the action that a release takes and show when the swipe is far enough to take it. A swipe that ends short of that point SHALL change nothing.

#### Scenario: Swipe in progress
- **WHEN** the user moves a card sideways with a finger
- **THEN** the space that the card uncovers names the action that a release takes
- **AND** that space changes its look when the swipe is far enough to take the action

#### Scenario: Short swipe
- **WHEN** the user lifts the finger before the swipe is far enough
- **THEN** the card returns to its place and the posting keeps its status
- **AND** the posting does not open

#### Scenario: Vertical drag
- **WHEN** the user drags a card mostly up or down with a finger
- **THEN** the list scrolls and no posting changes its status

### Requirement: Undo after the message
The system SHALL keep the latest triage action undoable after its undo message closes, until the user takes another triage action. While that action can be undone and its message is closed, the job list SHALL show an undo control.

#### Scenario: Message has closed
- **WHEN** the undo message of a triage action has closed and the user uses the undo control in the job list
- **THEN** the system undoes that triage action

#### Scenario: Undo control in the job list
- **WHEN** the undo message of a triage action closes
- **THEN** the job list shows an undo control that names the action it undoes

### Requirement: Undo returns to the posting
When the user undoes a triage action after which the detail view moved on to another posting, and the job list is still open, the system SHALL show the posting of that action in the detail view again.

#### Scenario: User undoes a triage action from the detail view
- **WHEN** the user dismisses the posting in the detail view, the detail view moves on to the next posting, and the user undoes the dismissal
- **THEN** the detail view shows the dismissed posting again, with its earlier status

### Requirement: Live progress
The system SHALL update the list and the status display without a page reload when a fetch run changes state, when a score arrives, or when the language model endpoint changes availability.

#### Scenario: Score arrives
- **WHEN** the system scores a posting that is visible in the list
- **THEN** the row shows the score without a reload
- **AND** the row moves to its new place in the ranking order with a visible motion
- **AND** the keyboard cursor stays on the same posting

#### Scenario: Fetch run is active
- **WHEN** a fetch run is active
- **THEN** the interface shows the run and the progress of each source

### Requirement: Offline state
When the device has no network connection, the system SHALL say so in the status display. An action that the user takes while the device is offline SHALL fail with a message instead of waiting.

#### Scenario: Connection is lost
- **WHEN** the device loses its network connection
- **THEN** the status display states that the system is offline

#### Scenario: Action while offline
- **WHEN** the user takes an action that changes data while the device is offline
- **THEN** the system reports that the action failed
- **AND** the interface shows the state from before the action

### Requirement: Settings screens
The system SHALL provide screens to manage the CV and profile, the preferences and weights, the sources and search terms, the schedule, the language model provider, the expanded analysis, and the notifications.

#### Scenario: User tests the language model provider
- **WHEN** the user selects a provider, enters its settings, and requests a test
- **THEN** the system reports whether the provider responds and whether the selected model is available

#### Scenario: Provider sends data off the machine
- **WHEN** the user selects the Claude Code provider
- **THEN** the settings screen states that posting text and profile data leave the machine

### Requirement: Activity view
The system SHALL provide a view that shows the fetch run history, the background work that failed with its error, and the system log. The system SHALL let the user retry failed work.

#### Scenario: User inspects a failure
- **WHEN** background work for a posting failed
- **THEN** the activity view shows the posting, the kind of work, and the error

#### Scenario: User retries failed work
- **WHEN** the user retries a failed item
- **THEN** the system queues that work again

### Requirement: Database backups
The system SHALL create a backup of all data on a schedule and SHALL keep a configured number of recent backups. The system SHALL let the user create a backup on request and download any stored backup.

#### Scenario: Scheduled backup
- **WHEN** the backup interval passes
- **THEN** the system stores a new backup and deletes the oldest one beyond the retention count

#### Scenario: User downloads a backup
- **WHEN** the user requests a stored backup
- **THEN** the system delivers a file that holds a complete copy of the data

### Requirement: Access control
When the user configures a password, the system SHALL require it before it shows any data or accepts any change. A session SHALL survive a restart of the system.

#### Scenario: Password is configured
- **WHEN** a visitor without a valid session opens any page
- **THEN** the system shows only the login screen

#### Scenario: Restart
- **WHEN** the system restarts while the user has a valid session
- **THEN** the user stays logged in

### Requirement: Clear postings
The system SHALL let the user delete the stored postings from the settings screen, after a confirmation that states how many postings go and how many stay. A posting that has an application SHALL stay, with its score and its application. The system SHALL create a backup of all data before it deletes a posting. The system SHALL NOT clear while a fetch run is active.

#### Scenario: User clears postings
- **WHEN** the user chooses to clear the postings and confirms
- **THEN** the job list holds no posting without an application
- **AND** the scores, cover letters, match analyses, and queued and failed work of the deleted postings are gone
- **AND** the profile, the preferences, and the settings stay

#### Scenario: Confirmation states the counts
- **WHEN** the user chooses to clear the postings
- **THEN** the system states how many postings it deletes and how many stay, before it deletes any

#### Scenario: Posting with an application stays
- **WHEN** the user clears the postings and a posting has an application
- **THEN** the posting stays with its score
- **AND** the application stays in its stage

#### Scenario: Backup before the clear
- **WHEN** the user confirms the clear
- **THEN** the system stores a backup of all data before it deletes any posting
- **AND** when the backup fails, the system deletes nothing and reports the failure

#### Scenario: Fetch run is active
- **WHEN** a fetch run is active and the user tries to clear the postings
- **THEN** the system deletes nothing and states that the run must end first

#### Scenario: Deleted posting comes back
- **WHEN** a fetch run after a clear returns a posting that the clear deleted
- **THEN** the system stores it as a new, unread posting and scores it again, as for any posting it has not stored before

### Requirement: Description keeps its place
When the user expands or collapses the description in the detail view, the system SHALL leave the heading of the description where it was in the detail view.

#### Scenario: Expanding keeps the place
- **WHEN** the user has scrolled the detail view down and activates the heading of a collapsed description
- **THEN** the heading stays where it was, and the first line of the description shows below it
- **AND** activating the heading again leaves the heading where it was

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

### Requirement: LinkedIn jobs open in the LinkedIn app
When sieve runs as the home-screen web app, a link to the web page of a LinkedIn job SHALL open that job in the LinkedIn app. Sieve SHALL keep the page it showed. Every other link to the web page of a posting SHALL open that page in a new tab.

#### Scenario: Open posting in the home-screen web app
- **WHEN** sieve runs as the home-screen web app and the user activates Open posting in the detail view of a LinkedIn posting
- **THEN** the LinkedIn app opens on that job
- **AND** sieve still shows the detail view of that posting

#### Scenario: Source link in the home-screen web app
- **WHEN** sieve runs as the home-screen web app and the user activates the LinkedIn link in the Sources tile of a posting
- **THEN** the LinkedIn app opens on that job

#### Scenario: Application on the board in the home-screen web app
- **WHEN** sieve runs as the home-screen web app and the user activates Open posting in the panel of an application whose posting came from LinkedIn
- **THEN** the LinkedIn app opens on that job

#### Scenario: LinkedIn posting in a browser tab
- **WHEN** sieve runs in a browser tab and the user activates Open posting of a LinkedIn posting
- **THEN** the posting's web page opens in a new tab

#### Scenario: Posting of another source in the home-screen web app
- **WHEN** sieve runs as the home-screen web app and the user activates Open posting of a posting from another source
- **THEN** the posting's web page opens in a new tab
