# Spec Delta

## Purpose

Produces pointer-to-paint measurements that are comparable between runs and machines, and turns
them into an explicit pass or fail against the latency gate written in the constitution.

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

The measurement SHALL define pointer-to-paint as the input timestamp to the animation frame that
draws the sample, SHALL report the presented value as that latency plus one refresh interval, and
SHALL report p50, p95 and the dropped-frame percentage.

#### Scenario: Statistics use nearest-rank percentiles

- **WHEN** the analyzer summarizes a set of latencies
- **THEN** p50 and p95 are the nearest-rank values of the sorted set, and the report states the method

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

### Requirement: The gate verdict is explicit

The analyzer SHALL compare the measurement with the latency gate and SHALL state pass or fail with
the observed values, and a synthetic trace SHALL never be reported as a measurement.

#### Scenario: Passing run

- **WHEN** a valid trace has a gated p95 below 30 ms and at most 1% dropped frames
- **THEN** the analyzer reports the run as passing and exits with a success status

#### Scenario: Failing run

- **WHEN** a valid trace has a gated p95 of 30 ms or more, or more than 1% dropped frames
- **THEN** the analyzer reports the run as failing, names the violated threshold, and exits with a failure status

#### Scenario: The gated value is stated

- **WHEN** the analyzer prints a verdict
- **THEN** it states which p95 was gated, the draw value or the presented value

#### Scenario: Synthetic trace is not a measurement

- **WHEN** the analyzed trace is marked as synthetic
- **THEN** the analyzer prints the statistics, refuses to issue a gate verdict, and says the trace is not a measurement
