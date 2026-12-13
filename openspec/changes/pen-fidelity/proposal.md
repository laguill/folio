# Proposal

## Why

The owner wrote on the reference machine and said the stroke felt smooth, then found the width finally
follows pressure. The remaining defect is geometric: `folio-cli inspect` measures about 51 points per
second on a real page, while the tablet emits about 150 samples per second. A fast stroke is therefore
drawn with a point every 20 ms, so curves come out slightly angular even though the pressure along
them is fine. Fidelity is the product.

Two defects shipped in the previous change also make the result unreproducible for anyone else:

- `paper.ts` reads the evdev values only when `pointerType === "pen"`. WebKitGTK reports the reference
  stylus as `"mouse"`, so every sample was discarded before the fix, and a fresh checkout would show a
  constant width again.
- `packaging/udev/60-folio-pen.rules` never applies. It filters on `ATTRS{idVendor}`, which a
  Bluetooth `uhid` tablet does not have, and it relies on `TAG+="uaccess"`, which systemd never grants
  to `SUBSYSTEM=="input"`. It also sorts before `60-input-id.rules`, which is what sets
  `ID_INPUT_TABLET`.

## What Changes

- `PenSample` carries the raw `x` and `y` device coordinates, decoded from `ABS_X` and `ABS_Y`. A
  position-only report now produces a sample, so hovering and moving emits data.
- The frontend buffers the evdev samples that arrive between two pointer events and places them
  inside the interval by recovering the compositor mapping from the two anchors. Each axis is
  interpolated on its own and clamped to the interval.
- The `pointerType === "pen"` gate is removed: a fresh sample applies whatever the pointer type,
  with the neutral `0.5` as the fallback for a mouse and a stale sample.
- The udev rule becomes `99-folio-pen.rules`, matches on `ID_INPUT_TABLET` and the device name, and
  uses `OWNER` instead of `uaccess`. `packaging/udev/install.sh` fills in the invoking account.
- `folio-cli inspect` prints the median cadence per stroke, so a denser input path is provable.

## Capabilities

### New Capabilities

- `pen-fidelity`: positions read from evdev, densified on the canvas, and a udev rule that works over
  USB and Bluetooth.

### Modified Capabilities

- `pen-input`: the sample gains positions and the pointer-type gate disappears.

## Impact

- `crates/folio-pen` (decoder), `crates/folio-core` (statistics field), `crates/folio-cli` (one line),
  `apps/desktop/src/folio.ts`, `paper.ts`, new `resample.ts` and its test, `packaging/udev`,
  `docs/pen-input.md`.
- No new dependency, no page format change, no change to the Windows path.
