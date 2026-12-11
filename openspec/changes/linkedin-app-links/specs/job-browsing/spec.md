## ADDED Requirements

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
