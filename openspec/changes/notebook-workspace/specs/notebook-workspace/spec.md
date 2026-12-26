# Spec Delta

## Purpose
Keep handwriting and typed annotations aligned while navigating a notebook page.

## ADDED Requirements

### Requirement: Page navigation
The editor SHALL support zoom, reset and scrolling without modifying page content.

#### Scenario: Write at double size
- **WHEN** a user writes or erases 200 pixels from the sheet origin at 200%
- **THEN** the gesture acts at page coordinate 100 and existing ink stays aligned

### Requirement: Sticky notes
Writers SHALL be able to add, move, edit, recolor and remove notes on the page.

#### Scenario: Resume a diagram
- **WHEN** a user saves a note and strokes, reopens and adds a stroke
- **THEN** the note and earlier strokes remain intact and undo removes only the new stroke

### Requirement: Shape entry
Choosing a diagram symbol SHALL activate the pen and shape recognition.

#### Scenario: Switch from erasing
- **WHEN** a writer selects an arrow while erasing
- **THEN** the next stroke draws an arrow
