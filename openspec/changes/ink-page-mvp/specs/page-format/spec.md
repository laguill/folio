# Spec Delta

## Purpose

Defines the versioned page file: what a page contains, how a reader refuses what it cannot read, and
what "reopen identical" means for pressure, tilt and time.

## ADDED Requirements

### Requirement: A page is one gzip-compressed, versioned file

A page SHALL be stored as one `.folio` file: a gzip stream whose payload is one UTF-8 JSON document.
The JSON document SHALL carry `format` set to `folio.page/1`, an integer `version`, the page size in
CSS pixels, and strokes in drawing order. Every point SHALL carry `x`, `y`, `pressure`, `tilt_x`,
`tilt_y` and an integer `time_us`.

#### Scenario: Complete page

- **WHEN** a page with two strokes is serialized
- **THEN** the file is a gzip stream whose JSON payload states `format`, `version`, `width`, `height`
  and every stroke with every point

#### Scenario: Inspectable without Folio

- **WHEN** the file is inspected with `gunzip -c` and a JSON parser outside Folio
- **THEN** the coordinates, pressure, tilt and time of each point are readable without Folio code

### Requirement: Unknown or unreadable files are refused

A reader SHALL refuse a file that is not a valid gzip stream, SHALL decompress the payload, SHALL read
the header first, SHALL refuse an unknown `format` or `version`, SHALL refuse malformed JSON, a missing
required field, a non-finite coordinate, a pressure outside `[0, 1]`, or a `time_us` that decreases
anywhere in the page, including between two strokes, and SHALL leave the file untouched.

#### Scenario: Not a gzip stream

- **WHEN** a file is empty, is plain JSON, or its gzip stream is corrupt
- **THEN** loading fails with a not-gzip error and the file is not rewritten

#### Scenario: Unknown version

- **WHEN** a file declares a version other than `1`
- **THEN** loading fails with an unsupported-version error, even if the body does not parse as version 1

#### Scenario: Malformed file

- **WHEN** the gzip payload is truncated JSON or lacks a required field
- **THEN** loading fails with a malformed-file error and the file is not rewritten

#### Scenario: Time goes backwards between strokes

- **WHEN** the first point of a stroke carries an earlier `time_us` than the last point of the
  previous stroke
- **THEN** loading fails with an invalid-page error

### Requirement: Save and reload lose nothing

Serializing a page and parsing it back SHALL return an equal page: coordinates, pressure, tilt, integer
microseconds and stroke order all survive. A reader SHALL ignore fields it does not know.

#### Scenario: Round trip

- **WHEN** a page with non-trivial pressure, tilt and timestamps is saved and loaded
- **THEN** the loaded page equals the saved page exactly

#### Scenario: Stroke order

- **WHEN** a page with two strokes is saved and loaded
- **THEN** the first stroke is still first and the second stroke is still second

#### Scenario: Blank page

- **WHEN** a page with no strokes is saved and loaded
- **THEN** it reloads with the same dimensions and no strokes

#### Scenario: Unknown field from a later build

- **WHEN** the JSON payload carries a field this build does not know
- **THEN** loading succeeds and the known fields are preserved
