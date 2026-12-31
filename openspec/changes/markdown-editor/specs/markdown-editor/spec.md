# Markdown editor

## ADDED Requirements

### Requirement: Edit a detached note
The page menu SHALL open an editor for UTF-8 Markdown and Quarto files without
executing embedded content or replacing the current notebook.

#### Scenario: Visual edit
- **WHEN** a user edits a supported paragraph and returns to source
- **THEN** the change appears in place and unrelated bytes remain intact

#### Scenario: Unsupported syntax
- **WHEN** no paragraphs are eligible
- **THEN** source editing remains available

#### Scenario: Export a copy
- **WHEN** an existing destination is chosen in the desktop dialog
- **THEN** the original is untouched and the draft stays available

#### Scenario: Discard protection
- **WHEN** a user closes the editor with changes
- **THEN** the user can retain the draft or explicitly discard it
