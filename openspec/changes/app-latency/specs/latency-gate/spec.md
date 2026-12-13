# Spec Delta

## Purpose

Keeps a performance gate enforceable while no camera exists, and states plainly what the number covers.

## ADDED Requirements

### Requirement: App-side latency is measured per stroke

In watch mode, the canvas SHALL record for each pointer sample the wait from `event.timeStamp` to the
`requestAnimationFrame` callback of the frame that presents the ink it produced, and SHALL print
`n`, `p50`, `p95` and `max` in milliseconds on the stroke watch line. Outside watch mode SHALL no frame
callback be scheduled for this purpose.

#### Scenario: Watched stroke

- **WHEN** a stroke ends while `FOLIO_WATCH=1`
- **THEN** the stroke line carries the four latency fields for the pointer samples of that stroke

#### Scenario: Normal session

- **WHEN** `FOLIO_WATCH` is unset
- **THEN** no latency is measured and drawing is unchanged

### Requirement: The gate and its exclusions are written down

`docs/constitution.md`, `docs/adr/0004-app-side-latency-gate.md` and `docs/perf.md` SHALL set the
engineering gate at app-side p95 `<= 30 ms`, SHALL name the owner's felt verdict as the product gate,
SHALL keep the 40 ms promise marked unmeasured, and SHALL state that app-side latency excludes input
ingress, compositor and panel and is never quoted as perceived latency.

#### Scenario: Someone quotes a number

- **WHEN** a latency figure is reported from a run
- **THEN** it is labelled app-side with its exclusions, and the perceived promise is not claimed verified
