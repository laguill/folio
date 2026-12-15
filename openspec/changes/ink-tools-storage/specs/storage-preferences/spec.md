# Spec Delta

## Purpose

Defines where the desktop page is saved and how the user's default folder survives a restart.

## ADDED Requirements

### Requirement: The writer chooses the current save folder

The app SHALL provide a native folder picker for the current session. Save and open SHALL use that
folder without changing the persisted default.

#### Scenario: Use a session folder

- **WHEN** the writer picks a folder for the current session and saves
- **THEN** `page.folio` is written in that folder and the app reports the full path

#### Scenario: Keep the default unchanged

- **WHEN** the writer picks a session folder
- **THEN** the persisted default folder remains the previous one

### Requirement: A default folder survives restart

The app SHALL let the writer choose a folder as the default, SHALL store it in the app
configuration directory, and SHALL use it as the session folder on the next launch.

#### Scenario: Set the default

- **WHEN** the writer chooses `Dossier par défaut…` and picks a folder
- **THEN** the folder becomes both the current folder and the saved default

#### Scenario: Restart

- **WHEN** the app starts with a saved default folder
- **THEN** save and open use that folder without asking again

#### Scenario: No default

- **WHEN** no default has ever been set
- **THEN** save and open use the existing app-data directory

### Requirement: Preferences are local and safe

The default folder SHALL NOT be stored inside the page file. Invalid or unreadable settings SHALL be
reported and SHALL NOT be silently replaced.

#### Scenario: Settings are missing

- **WHEN** the settings file does not exist
- **THEN** the app starts with no default and does not treat that as an error

#### Scenario: Settings are unreadable

- **WHEN** the settings file cannot be parsed
- **THEN** the app reports the problem and a later default change is refused rather than overwriting
  the unreadable file

### Requirement: Existing pages stay readable

The app SHALL open version 1 pages in the selected folder and SHALL write version 2 on a later save.
It SHALL keep refusing to overwrite an unreadable page.

#### Scenario: Open a version 1 page

- **WHEN** the writer opens a v1 `page.folio`
- **THEN** its strokes render with the original default ink colour

#### Scenario: Refuse an unreadable page

- **WHEN** `page.folio` in the selected folder is not a valid Folio page
- **THEN** save returns an error and leaves the file untouched