# Design

## Context

`folio-pen` scanned `/dev/input/event*` and matched the reference stylus only by vendor `28bd`,
product `0935`, name and the three axes. Over Bluetooth the kernel creates a uhid device whose
`EVIOCGID` returns bus `BUS_BLUETOOTH` with vendor and product zero, so the node was opened, then
discarded. `Paper` mapped raw pressure straight into `PEN_WIDTH * (1 + 3 * pressure)`.

## Goals / Non-Goals

**Goals:** read the Bluetooth pen, soften hover-level contact, curve the pressure response and
persist the choice.

**Non-Goals:** custom spline points, velocity or tilt curves, per-brush pressure sensitivity, or
changing the page format.

## Decisions

### Match the pen bus and identity separately

`matches_pen` requires the name `Pen` and all three axes, then accepts either the reference
vendor/product or the Bluetooth bus with zero vendor/product. Pure unit tests cover both paths.

### Pressure mapping is a pure module

`pressure.ts` holds the thresholds (Soft 0.03, Balanced 0.08, Firm 0.16), the curve control points
(Linear, Exponential, Logarithmic, S-curve) and `mapPressure`. Segments use smoothstep between
control points, pinned to 0 and 1, so output is deterministic and allocation-free. `Paper` maps
evdev and pointer pen samples; the mouse fallback stays 0.5 so a mouse stroke keeps its old width.

### Settings live in local storage

`App` reads and writes `folio.pressure.settings`, validates the keys, and passes the pair to
`Paper.setPressureSettings`. Existing points keep their stored pressure; only new samples change.
