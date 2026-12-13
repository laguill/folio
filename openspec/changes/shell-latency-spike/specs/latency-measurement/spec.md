# Spec Delta

## Purpose

Defines how Folio measures perceived pointer-to-paint so that two runs are comparable, and applies the
budgets of the constitution (ADR 0003): perceived p95 at or under 40 ms, draw p95 strictly under 30 ms,
at most 1% dropped frames.

## ADDED Requirements

### Requirement: A run uses the reference conditions

A measurement run SHALL use the reference machine, display mode, power profile and capture setup fixed in
`docs/perf.md`, and SHALL record those conditions with the result.

#### Scenario: Conditions are recorded

- **WHEN** a run is reported
- **THEN** the result states the machine, resolution, refresh rate, scaling, power profile, shell and capture rate

#### Scenario: Wrong display is invalid

- **WHEN** the resolution, refresh rate or scaling differs from the reference
- **THEN** the run is invalid and is repeated

### Requirement: The scenario is fixed and filmed

A run SHALL use the fixed drawing scenario: one blank page, a 4 px pen, 30 diagonal scribbles, drawn with
the XP-Pen stylus and captured with the screen and the tip in one frame at 240 fps or more.

#### Scenario: Scenario is reproducible

- **WHEN** two runs follow the scenario
- **THEN** both use the same page, tool, stroke and stroke count, at a natural writing speed

#### Scenario: Uncountable capture is invalid

- **WHEN** the contact frame or the first ink frame is ambiguous on a stroke
- **THEN** the run is invalid and is repeated

### Requirement: Perceived latency is counted in captured frames

Perceived pointer-to-paint SHALL be the time from the stylus contacting the glass to the first captured
frame showing ink, counted in frames and divided by the capture rate.

#### Scenario: Contact to ink

- **WHEN** a stroke is counted
- **THEN** its latency is the number of frames between contact and first ink divided by the capture rate,
  including display latency because both events share one frame

#### Scenario: Nearest-rank percentiles

- **WHEN** the samples of a run are summarized
- **THEN** p50 and p95 are the nearest-rank values of the sorted samples, and the report states the method
  and the sample count

### Requirement: Both budgets are mandatory

A run SHALL be judged against the perceived budget (p95 at or under 40 ms), the draw budget (p95 strictly
under 30 ms, read from the ink page frame log) and the dropped-frame limit (at most 1%).

#### Scenario: Passing run

- **WHEN** a valid run meets all three limits
- **THEN** the run passes and both percentiles appear in the results table

#### Scenario: Any limit missed fails the run

- **WHEN** perceived p95 is above 40 ms, or draw p95 is 30 ms or more, or more than 1% of frames were
  dropped, or the draw log is missing
- **THEN** the run fails and names the limit it missed

#### Scenario: A failed budget is still a result

- **WHEN** a valid run misses a budget
- **THEN** the run is reported rather than discarded, and only an uncountable run is invalid
