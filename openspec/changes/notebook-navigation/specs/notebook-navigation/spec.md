## Purpose
Find a page by title or turn pages in order without losing handwriting.
## ADDED Requirements
### Requirement: Notebook navigation
Folio SHALL allow creating and renaming notebooks and pages, searching titles and navigating in order with buttons or mapped tablet keys.

#### Scenario: Return to a page
- **WHEN** a writer changes pages after editing a note
- **THEN** returning restores the original page and its notes

#### Scenario: Failed save
- **WHEN** a page cannot be saved before switching
- **THEN** Folio keeps the current page and reports the error

### Requirement: Compact writing controls
Folio SHALL provide a movable palette, contextual controls and a collapsible notebook list.

#### Scenario: Focus
- **WHEN** paper-only mode is activated
- **THEN** navigation and tools disappear until the writer exits focus mode
