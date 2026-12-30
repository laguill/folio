## ADDED Requirements

### Requirement: Preserve untouched source in the visual editing experiment
The harness SHALL compare exact file bytes for Markdown and Quarto with LF and
CRLF, keeping document content inert.

#### Scenario: Round trip and edit
- **WHEN** a user switches modes and then edits one plain paragraph
- **THEN** the first save is identical and the second differs only at the edit

#### Scenario: External write
- **WHEN** another writer changes the file before save
- **THEN** the external file and the unsaved draft both survive

#### Scenario: Unsupported selection
- **WHEN** a selection cannot be mapped to one supported paragraph
- **THEN** visual editing is refused and the source remains available
