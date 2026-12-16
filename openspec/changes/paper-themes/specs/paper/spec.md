# Spec Delta

## Purpose

Gives the page the sheet it is written on, chosen in the app.

## ADDED Requirements

### Requirement: Five sheets, one function

The app SHALL offer plain, wide ruled, squares, small squares and bullet journal sheets. Each theme
SHALL define its spacing, and the marks SHALL be computed by a pure function that never places a mark
on the page's last row.

#### Scenario: Ruled sheet
- **WHEN** the ruled theme is selected on a 100 px page
- **THEN** horizontal lines fall at 34 and 68 px, and no vertical line is drawn

#### Scenario: Bullet journal
- **WHEN** the bullet theme is selected
- **THEN** one dot is drawn at every intersection of the 20 px grid, inside the page

### Requirement: The sheet is remembered and separate from the page

The chosen theme and tone SHALL survive a restart, and SHALL NOT be written into the `.folio` file,
which keeps strokes only.

#### Scenario: Reopen a page
- **WHEN** a page saved on ruled paper is opened after switching to squares
- **THEN** the same strokes appear on the squared sheet
