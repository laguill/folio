# Spec Delta

## Purpose

Defines the v1 desktop page: one blank page, stylus ink with pressure and tilt, and persistence through
Tauri commands that call the core.

## ADDED Requirements

### Requirement: A blank page accepts stylus ink

The desktop app SHALL show one blank page and SHALL draw a stroke from pointer samples, using each
sample's pressure and tilt. The stroke in progress SHALL be held outside React state.

#### Scenario: Draw with pressure

- **WHEN** the stylus moves while pressed on the page
- **THEN** a stroke appears and its width follows the reported pressure

#### Scenario: Pen-up commits

- **WHEN** the stylus lifts
- **THEN** the stroke is kept on the page and the next contact starts a new stroke

#### Scenario: No React render per sample

- **WHEN** pointer samples arrive during a stroke
- **THEN** the live stroke is painted without a React state update per sample

### Requirement: Save and reopen go through the core

The app SHALL expose Tauri commands that serialize and parse a page with `folio-core`, and SHALL show the
result of a save or a failed load.

#### Scenario: Save a page

- **WHEN** the user saves a page with strokes
- **THEN** the core writes a `folio.page/1` file and the app reports its path

#### Scenario: Reopen a page

- **WHEN** a previously saved page is loaded
- **THEN** every stroke, point, pressure, tilt and timestamp is drawn again unchanged

#### Scenario: Refused file

- **WHEN** the stored file cannot be parsed or has an unknown version
- **THEN** loading fails with a message and the file is not overwritten

### Requirement: The app builds on both targets

CI SHALL build the desktop app on Ubuntu and Windows with the required system libraries.

#### Scenario: Desktop build

- **WHEN** a pull request runs CI
- **THEN** the desktop job formats, lints and builds the Tauri crate on Ubuntu and Windows
