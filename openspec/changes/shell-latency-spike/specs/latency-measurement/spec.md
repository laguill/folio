# Spec Delta

## Purpose

Produces pointer-to-paint measurements that are comparable between runs and machines, and turns
them into an explicit pass or fail against the two latency budgets written in the constitution
(ADR 0003): perceived p95 at or under 40 ms, and draw p95 strictly under 30 ms.

## ADDED Requirements

### Requirement: Runs follow a fixed, recorded scenario

A measurement run SHALL use the scenario fixed by the project: a deterministic input stream at
3840x2160, and it SHALL record the host, display and scenario parameters in the trace so that two
runs can be compared later.

#### Scenario: Trace carries its conditions

- **WHEN** a recorder finishes a run
- **THEN** the trace contains the operating system, machine, CPU, shell, app version, display size, device pixel ratio, refresh rate, scenario seed and sample count

#### Scenario: Scenario is deterministic

- **WHEN** two runs use the same seed and sample count
- **THEN** both input sequences are identical point for point

### Requirement: Latency sampling and accounting are defined once

The measurement SHALL define pointer-to-paint as perceived: the input timestamp to the pixels displayed
on screen. It SHALL report the perceived latency as the draw latency plus one refresh interval at the
recorded refresh rate, SHALL report the draw latency separately as a diagnostic and as the internal
budget, and SHALL report p50, p95 and the dropped-frame percentage for both.

#### Scenario: Statistics use nearest-rank percentiles

- **WHEN** the analyzer summarizes a set of latencies
- **THEN** p50 and p95 are the nearest-rank values of the sorted set, and the report states the method

#### Scenario: Perceived is derived from draw and the refresh rate

- **WHEN** a trace records a refresh rate and per-sample draw timestamps
- **THEN** the perceived value of each sample is its draw latency plus `1000 / refresh_hz` milliseconds, and the printed report states the applied offset

#### Scenario: Dropped frames come from frame counters

- **WHEN** a trace carries the number of painted frames and the number of expected frames
- **THEN** the dropped-frame percentage is `100 * (expected - painted) / expected`

### Requirement: A trace is rejected when it cannot be compared

The analyzer SHALL reject a trace that does not match the scenario conditions, and SHALL name the
first failing condition, instead of reporting statistics that look comparable but are not.

#### Scenario: Wrong resolution is rejected

- **WHEN** a trace records a display other than 3840x2160
- **THEN** the analyzer exits with a failure status and reports the resolution mismatch

#### Scenario: Too few samples are rejected

- **WHEN** a trace holds fewer samples than the protocol minimum
- **THEN** the analyzer exits with a failure status and reports the sample count

#### Scenario: Impossible timings are rejected

- **WHEN** a sample is drawn before its input timestamp
- **THEN** the analyzer exits with a failure status and names the sample index

### Requirement: Both latency budgets are mandatory

The analyzer SHALL apply the product budget (perceived p95 at or under 40 ms) and the internal budget
(draw p95 strictly under 30 ms) to every measured run, alongside the dropped-frame limit, and SHALL
provide no option that disables either budget or substitutes one for the other.

#### Scenario: Passing run

- **WHEN** a valid trace has a perceived p95 at or under 40 ms, a draw p95 strictly under 30 ms, and at most 1% dropped frames
- **THEN** the analyzer reports the run as passing and exits with a success status

#### Scenario: Product budget missed

- **WHEN** a valid trace has a perceived p95 above 40 ms
- **THEN** the analyzer reports the run as failing, names the perceived product budget, and exits with a failure status

#### Scenario: Internal budget missed

- **WHEN** a valid trace has a draw p95 of 30 ms or more
- **THEN** the analyzer reports the run as failing, names the draw internal budget, and exits with a failure status

#### Scenario: Both values are stated

- **WHEN** the analyzer prints a verdict
- **THEN** it states the perceived p95, the draw p95, the dropped-frame percentage, the limit applied to each, and whether each budget passed

#### Scenario: Synthetic trace is not a measurement

- **WHEN** the analyzed trace is marked as synthetic
- **THEN** the analyzer prints the statistics, refuses to issue a gate verdict, and says the trace is not a measurement
