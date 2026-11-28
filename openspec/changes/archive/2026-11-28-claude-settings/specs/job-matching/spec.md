## MODIFIED Requirements

### Requirement: Language model provider selection
The system SHALL let the user select one language model provider: a local endpoint, which is the default, or the Claude Code command line that is installed on the same machine. For the Claude Code provider the system SHALL let the user select the model, one of Haiku 5.5, Sonnet 5.5, Opus 5.5 and Fable 5.2, and the effort, one of low, medium, high and extra high. The default SHALL be Haiku 5.5 at low effort.

#### Scenario: Default provider
- **WHEN** the user has selected no provider
- **THEN** the system uses the local endpoint

#### Scenario: User selects Claude Code
- **WHEN** the user selects the Claude Code provider with Sonnet 5.5 at high effort
- **THEN** later match work uses the Claude Code command line with Sonnet 5.5 at high effort

#### Scenario: Default Claude model
- **WHEN** the user selects the Claude Code provider and selects no model and no effort
- **THEN** later match work uses Haiku 5.5 at low effort

#### Scenario: Claude Code is not installed
- **WHEN** the user selects the Claude Code provider and the command is missing or not logged in
- **THEN** the system reports the cause and keeps the earlier provider

#### Scenario: Provider change keeps scores
- **WHEN** the user changes the provider
- **THEN** existing facts and scores stay valid and only later work uses the new provider

#### Scenario: Model change keeps scores
- **WHEN** the user changes the Claude model or the effort
- **THEN** existing facts and scores stay valid and only later work uses the new model and effort
