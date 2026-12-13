# Proposal

## Why

The performance gate cannot be executed. ADR 0003 defined the product gate as perceived pointer-to-paint,
measured by filming the screen and the stylus. The owner has no camera on the reference setup, so the gate
is enforced by nothing: a change could add 20 ms and no rule would notice. The owner's stated position is
that the sensation is what counts, and the numbers were a proxy.

## What Changes

- The product gate becomes the owner's verdict on writing feel, recorded on the reference machine.
- The engineering gate becomes app-side latency: from the `PointerEvent.timeStamp` of a sample to the
  animation frame that presents the ink, p95 at or under 30 ms. It is printed by the watch mode for every
  stroke, with `n`, `p50`, `p95` and `max`.
- ADR 0004 records the three numbers, what app-side latency excludes, and why 30 ms.
- `docs/perf.md` documents the app-side protocol and its exclusions, keeps the filmed method for a later
  camera, and records the first run. The 40 ms promise stays written and marked unmeasured, as do dropped
  frames.

## Capabilities

### New Capabilities

- `latency-gate`: an app-side engineering gate measured per stroke, and a felt verdict as the product gate.

### Modified Capabilities

None. The page format, the core, the shell and the pen path are unchanged.

## Impact

- `apps/desktop/src/paper.ts`, `watch.ts` and its tests, `docs/perf.md`, `docs/constitution.md`,
  `docs/adr/0004-app-side-latency-gate.md`, `docs/watch.md`.
- No new dependency, no new dependency surface, no format change. The measurement costs one
  `requestAnimationFrame` per frame and only runs in watch mode.
