# ADR 0004: The engineering gate is app-side latency, feel stays the product criterion

Status: accepted. Owner decision, 2026-12-13. Amends ADR 0003 and the performance section of
`docs/constitution.md`.

## Context

ADR 0003 defined the product gate as perceived pointer-to-paint and measured it by filming the screen and
the stylus at 240 fps, counting frames by hand. That was the honest way to see what the user sees.

The owner has no camera on the reference setup and does not intend to buy one. The filmed protocol
therefore cannot be run, and leaving it as the only gate means the performance section is enforced by
nothing: a change could slow the app by 20 ms and no rule would catch it.

The owner's position, stated before this decision: what counts is the sensation, and the numbers were
only ever a proxy.

## Decision

Three numbers, with different weight:

| Budget | Statistic | Limit | Kind |
|---|---|---|---|
| Product, felt | owner verdict | "follows the tip" | product gate, judged on the reference machine |
| Engineering, app-side | p95 | `<= 30 ms` | regression gate, measured on every watched stroke |
| Product, perceived | p95 | `<= 40 ms` | stated promise, unmeasured while no camera exists |

The felt verdict is the product gate. The app-side p95 is the engineering gate: a change that pushes it
above 30 ms blocks, and a change that raises it by more than 5 ms against the previous recorded run is
reported even when it stays under the limit.

### What app-side latency measures

From the `PointerEvent.timeStamp` of a sample to the `requestAnimationFrame` callback of the frame that
presents the ink it produced. Both values share the high resolution clock, so the difference is the wait
inside the app plus the wait for the next frame.

It excludes three things, and each is a real part of what the user feels:

- The input ingress before the event timestamp: USB or Bluetooth, the kernel, libinput.
- The compositor's own delay between the frame callback and the buffer it puts on screen.
- The panel response time.

The number is therefore optimistic against the 40 ms promise, and it must never be quoted as perceived
latency. It is comparable across runs of the same app, which is what a regression gate needs.

### Why 30 ms

The observed distribution on the reference machine is a p50 of 10 to 13 ms and a p95 of 19 to 27 ms over
eight strokes, with one maximum at 31 ms. A limit of 30 ms keeps the number ADR 0003 already used for
engineering headroom, sits one refresh interval inside the 40 ms promise, and leaves a 3 ms margin over
the worst observed p95. A tighter limit would fail today on a single stroke and turn tuning into the
topic instead of writing feel.

### Why feel stays the product gate

The promise in `docs/prd.md` is that the stroke follows the pen tip. That is a sensation, and the owner is
the only instrument available. A verdict is recorded after drawing on the reference machine with the
wired connection, since Bluetooth adds its own delay and is judged separately.

## Consequences

- `docs/constitution.md` records the felt verdict, the app-side p95 at 30 ms and the 40 ms promise marked
  as unmeasured.
- `docs/perf.md` documents the app-side protocol, its exclusions and the recorded runs; the filmed
  protocol stays written down, unused, so a later camera can restore it without rewriting the method.
- The watch mode prints the app-side percentiles per stroke (`docs/watch.md`), which is where the number
  comes from; no separate tooling ships.
- Dropped frames are not measured. ADR 0003 set 1 %, and that guard is now unenforced; it returns with
  the camera or with a frame counter, and pretending otherwise would be a number nobody produced.
- The 40 ms promise is not claimed as verified. Any external claim about Folio's latency states it is
  app-side and names what it excludes.
