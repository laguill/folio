# Spec Delta

## Purpose

Makes a `.folio` page observable without a window: a deterministic SVG render and a statistics report
in the core, four commands in `folio-cli`, and a CI round trip that proves them.

## ADDED Requirements

### Requirement: The core renders a page to SVG geometry

`folio_core` SHALL expose `render_svg(&Page) -> String` with no filesystem, clock or randomness. The
document SHALL be valid SVG whose `viewBox` is `0 0 width height` at the page dimensions. Every
non-empty stroke SHALL become exactly one `<path>` with `fill="none"`, and its `stroke-width` SHALL be
derived from that stroke's mean pressure. The function documentation SHALL state that the width does
not vary along a stroke.

#### Scenario: Known stroke

- **WHEN** a 1280 by 900 page holds one stroke from `(10, 20)` to `(14.75, 24)` at pressure `0.5`
- **THEN** the SVG contains `viewBox="0 0 1280.00 900.00"`, one `<path>`, `fill="none"`, and a `d`
  that starts with `M 10.00 20.00 L 14.75 24.00`

#### Scenario: Empty stroke

- **WHEN** a page holds a stroke with no points
- **THEN** the SVG contains no `<path>` for it

### Requirement: SVG output is deterministic

Numeric output SHALL use a fixed decimal precision, and negative zero SHALL print as `0.00`, so the
same page always produces the same bytes.

#### Scenario: Same page, same bytes

- **WHEN** the same page is rendered twice
- **THEN** the two strings are equal

### Requirement: The core measures a page

`folio_core` SHALL expose `stats(&Page) -> Stats` with no side effect. `Stats` SHALL carry the page
width and height, the stroke count, the point count, the duration in microseconds, the effective
cadence in points per second over that duration, the minimum, maximum, mean and distinct count of
pressure, and the minimum and maximum of `tilt_x` and `tilt_y`. A page with no points SHALL report
zero in every numeric field, and a page with no time span SHALL report a cadence of `0`.

#### Scenario: Known page

- **WHEN** two strokes span 300 ms with pressures `0.2, 0.4, 0.6, 0.6` and tilts from `-10` to `20`
- **THEN** the report states 2 strokes, 4 points, a 300000 us duration, about 13.33 points per second,
  pressure range `0.2..0.6`, mean `0.45`, 3 distinct pressures, and tilt-x range `-10..20`

#### Scenario: Empty page

- **WHEN** the page has no strokes
- **THEN** the cadence, duration and distinct pressure count are all `0`

### Requirement: The CLI inspects, renders, validates and synthesizes

`folio-cli` SHALL provide four commands. `inspect <file>` SHALL print the statistics in readable text,
and `--json` SHALL print the same object as JSON. `render <file> --out <svg>` SHALL write the SVG.
`validate <file>` SHALL exit `0` when the file parses and SHALL print a clear reason and exit non-zero
when it does not. `synth --out <file>` SHALL write a deterministic two-stroke page. The core SHALL
remain free of disk access and the CLI SHALL add no heavyweight dependency.

#### Scenario: Round trip

- **WHEN** `synth`, then `inspect`, then `render` run on the same path
- **THEN** the page parses, the report says 2 strokes and 7 points, and the SVG holds 2 `<path>`

#### Scenario: Refused file

- **WHEN** `validate` reads a file that is not a gzip page
- **THEN** it exits non-zero, names the file and the reason on stderr, and writes nothing

#### Scenario: CI proof

- **WHEN** CI runs `synth`, `inspect` and `render`
- **THEN** the SVG exists and contains `<path>`, otherwise the job fails
