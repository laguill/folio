# Spec Delta

## Purpose

Defines the versioned page file: what a page contains, how a reader refuses what it cannot read, and
what "reopen identical" means for pressure, tilt and time.

## ADDED Requirements

### Requirement: A page is one versioned JSON file

A page SHALL be stored as one UTF-8 JSON file with `format` set to `folio.page/1`, an integer
`version`, the page size in CSS pixels, and strokes in drawing order. Every point SHALL carry `x`, `y`,
`pressure`, `tilt_x`, `tilt_y` and an integer `time_us`.

#### Scenario: Complete page

- **WHEN** a page with two strokes is serialized
- **THEN** the file states `format`, `version`, `width`, `height` and every stroke with every point

#### Scenario: Readable without Folio

- **WHEN** the file is opened by a JSON parser outside Folio
- **THEN** the coordinates, pressure, tilt and time of each point are readable without Folio code

### Requirement: Unknown or unreadable files are refused

A reader SHALL read the header first, SHALL refuse an unknown `format` or `version`, SHALL refuse
malformed JSON, a missing required field, a non-finite coordinate or a pressure outside `[0, 1]`, and
SHALL leave the file untouched.

#### Scenario: Unknown version

- **WHEN** a file declares a version other than `1`
- **THEN** loading fails with an unsupported-version error, even if the body does not parse as version 1

#### Scenario: Malformed file

- **WHEN** a file is truncated, is not JSON, or lacks a required field
- **THEN** loading fails with a malformed-file error and the file is not rewritten

### Requirement: Save and reload lose nothing

Serializing a page and parsing it back SHALL return an equal page: coordinates, pressure, tilt, integer
microseconds and stroke order all survive.

#### Scenario: Round trip

- **WHEN** a page with non-trivial pressure, tilt and timestamps is saved and loaded
- **THEN** the loaded page equals the saved page exactly

#### Scenario: Blank page

- **WHEN** a page with no strokes is saved and loaded
- **THEN** it reloads with the same dimensions and no strokes
