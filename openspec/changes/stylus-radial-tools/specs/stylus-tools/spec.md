# Spec Delta

## Purpose
Use tablet controls to choose a writing tool and ink without leaving the page.

## ADDED Requirements

### Requirement: Radial shortcuts
The editor SHALL open a radial menu at the pointer, adjusted for screen edges, and dismiss it without marking the page.

#### Scenario: Choose a tool
- **WHEN** the user presses the menu button and taps Pencil
- **THEN** the menu closes and the next stroke uses pencil

### Requirement: Repeatable cycles
Each press SHALL advance one step through the palette or highlighter, eraser, pen and pencil, wrapping at the end.

#### Scenario: Tool wrap
- **WHEN** the pencil is active and the tool button is pressed
- **THEN** the highlighter becomes active

### Requirement: Brush persistence
Folio SHALL preserve brush identity on save, reload, erasing and undo.

#### Scenario: Open a highlighted page
- **WHEN** a page containing pencil and highlighter is reopened
- **THEN** the pencil remains fine and the highlighter remains translucent
