# Proposal

## Why

The reference stylus writes smoothly, but every stroke has the same width: WebKitGTK delivers a
constant `PointerEvent.pressure` even though the kernel exposes the real value. The pen device
`Deco LW Pen` (vendor `28bd`, product `0935`) reports `ABS_PRESSURE`, `ABS_TILT_X` and `ABS_TILT_Y`
on `/dev/input/event*`, but the device node is `root:input` mode `660`, so the app cannot read it
without a udev rule. The writing feel is the product; a constant width loses half of it.

## What Changes

- Add the `folio-pen` crate: Linux-only evdev reading, kept out of `folio-core`. It finds the pen by
  vendor, product and a name containing `Pen`, reads `absinfo` for the real ranges, decodes raw
  `input_event` values, and normalizes pressure to `[0, 1]` and each tilt axis to `[-1, 1]`.
- Run the reader on its own thread that updates a shared last sample and calls a sink. A missing or
  unreadable device is logged once and retried, so hot-plugging works and the app never breaks.
- Start the thread in the Tauri shell and emit `pen-sample` to the frontend. `paper.ts` keeps the
  last sample and uses it for pen pressure and tilt when it is under 50 ms old, with the current
  pointer values as fallback. Position still comes from pointer events.
- Ship `packaging/udev/60-folio-pen.rules` (`TAG+="uaccess"`) and `docs/pen-input.md`.
- Cover raw decoding and range scaling with unit tests that need no hardware.

## Capabilities

### New Capabilities

- `pen-input`: pressure and tilt read from evdev on Linux, delivered to the canvas, with the pointer
  fallback intact.

### Modified Capabilities

None. The page format, the core and the Windows path are unchanged.

## Impact

- New crate `crates/folio-pen`, added to the root workspace; `evdev` 0.13 (Apache-2.0 OR MIT) is
  target-gated to Linux and isolated there.
- `apps/desktop/src-tauri` (target-gated dependency, thread start, event), `apps/desktop/src/folio.ts`
  and `paper.ts`.
- `packaging/udev/60-folio-pen.rules`, `docs/pen-input.md`, CI is unchanged because the workspace
  gate runs the new tests.
- Out of scope: rendering tilt in the stroke, position from evdev, Windows stylus changes, and opening
  the device without the udev rule.
