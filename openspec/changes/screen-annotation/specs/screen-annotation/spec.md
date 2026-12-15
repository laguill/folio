# Spec Delta

## Purpose

Lets a user draw temporary or saved sketchnotes above any other application without changing the
underlying window, while keeping the Folio notebook and its ink path independent.

## ADDED Requirements

### Requirement: The overlay floats above other applications

The system SHALL provide a separate transparent, always-on-top overlay window for annotations. The
overlay SHALL start hidden, SHALL leave the notebook window usable, and SHALL NOT replace or embed
the page canvas.

#### Scenario: Show the overlay from the notebook

- **WHEN** the user activates the annotate-screen action in the desktop app
- **THEN** a transparent overlay appears above other applications and the notebook window remains
  available

#### Scenario: Start the application

- **WHEN** Folio starts
- **THEN** the overlay is hidden until the user requests it

#### Scenario: Draw on the page

- **WHEN** the overlay is visible and the user draws on the notebook page
- **THEN** the page keeps its existing rendering and persistence behaviour

### Requirement: Drawing and click-through modes are explicit

The overlay SHALL have a drawing mode that receives pointer input and a click-through mode that
passes pointer input to the application below. The active mode SHALL be visible in the overlay and
SHALL be switchable without closing the overlay.

#### Scenario: Toggle the mode with the global shortcut

- **WHEN** the overlay is visible and the user presses the configured mode shortcut
- **THEN** the overlay switches between drawing and click-through mode

#### Scenario: Interact with the application below

- **WHEN** click-through mode is active and the user clicks the overlay area
- **THEN** the click reaches the application below and no stroke is added

#### Scenario: Return to drawing

- **WHEN** click-through mode is active and the user presses the mode shortcut again
- **THEN** the overlay accepts pointer input and draws new strokes

### Requirement: Global shortcuts work without overlay focus

The system SHALL register a global shortcut that toggles drawing and click-through mode and a
global shortcut that shows or hides the overlay. A registration failure SHALL be reported without
preventing Folio from starting.

#### Scenario: Shortcut pressed in another application

- **WHEN** another application has focus and the user presses the mode shortcut
- **THEN** the visible overlay changes mode

#### Scenario: Shortcut conflict

- **WHEN** another application already owns one of the shortcuts
- **THEN** Folio starts normally and reports that the shortcut is unavailable

### Requirement: Annotations are ephemeral by default

The system SHALL keep new annotations in memory only. Closing the overlay or restarting Folio SHALL
leave no annotation file unless persistence was explicitly enabled.

#### Scenario: Default session

- **WHEN** the user draws annotations and hides the overlay without enabling persistence
- **THEN** the annotations are gone from the next overlay session and no annotation file is created

#### Scenario: Explicit export does not imply persistence

- **WHEN** the user exports a PNG or JSON file
- **THEN** the overlay does not start persisting future annotations automatically

### Requirement: Undo and redo cover annotation actions

The system SHALL provide undo and redo for stroke creation and for destructive actions such as
clear. A new action after an undo SHALL clear the redo history.

#### Scenario: Undo a stroke

- **WHEN** the user draws a stroke and activates undo
- **THEN** the stroke disappears from the overlay

#### Scenario: Undo a clear

- **WHEN** the user clears several strokes and activates undo
- **THEN** the cleared strokes are restored in their original order

#### Scenario: Redo after undo

- **WHEN** the user undoes an action and activates redo
- **THEN** the action is applied again

#### Scenario: New stroke after undo

- **WHEN** the user undoes an action and draws a new stroke
- **THEN** the redo history no longer offers the undone action

### Requirement: Persistence is opt-in and restorable

The system SHALL persist the overlay session across application restarts only when the user enables
persistence. Disabling persistence SHALL remove the stored session. An unreadable stored session
SHALL be reported and SHALL NOT be overwritten.

#### Scenario: Enable persistence

- **WHEN** the user enables persistence with annotations on the overlay
- **THEN** the current session is stored and restored after a restart

#### Scenario: Disable persistence

- **WHEN** the user disables persistence
- **THEN** the stored session is removed and the next launch starts empty

#### Scenario: Corrupt stored session

- **WHEN** the stored session cannot be parsed
- **THEN** Folio reports the error, leaves the file untouched, and does not replace it with a new
  session

### Requirement: Export produces a transparent image and a documented session

The system SHALL export the annotation layer as a PNG with a transparent background and SHALL write
a JSON session containing its format, version, dimensions, and strokes. Export SHALL NOT enable
persistence.

#### Scenario: Export annotations

- **WHEN** the user exports annotations to a chosen path
- **THEN** Folio writes a transparent PNG at that path and a sibling JSON session

#### Scenario: Empty overlay export

- **WHEN** the overlay has no strokes
- **THEN** the export action is unavailable

#### Scenario: Reload the JSON session

- **WHEN** the exported JSON is parsed by another tool
- **THEN** it identifies `folio.annotations/1`, its dimensions, and every stroke in drawing order

### Requirement: Capture behaviour is explicit per platform

The overlay SHALL be recordable by default. Where the operating system supports it, the system
SHALL offer a capture-exclusion toggle and SHALL report when exclusion is unsupported.

#### Scenario: Default capture

- **WHEN** the user records the screen with default settings
- **THEN** the annotations are visible in the recording

#### Scenario: Unsupported capture exclusion

- **WHEN** the user views capture settings on Linux
- **THEN** the exclusion control is unavailable and the documentation states the limitation

#### Scenario: Windows capture exclusion

- **WHEN** the user enables capture exclusion on a supported Windows version
- **THEN** the overlay asks Windows to omit it from capture and reports any failure

### Requirement: Platform support is stated honestly

The system SHALL target Linux and Windows for this capability and SHALL NOT claim macOS support.
Platform limitations for global shortcuts, always-on-top windows, transparency, multi-monitor
placement, and capture SHALL be documented.

#### Scenario: Read the documentation

- **WHEN** a user checks the screen-annotation documentation
- **THEN** it identifies the supported operating systems and the limits of Wayland, X11, Windows,
  global shortcuts, and screen capture

#### Scenario: macOS

- **WHEN** a user looks for a macOS build of the overlay
- **THEN** the documentation states that macOS is not supported by this change