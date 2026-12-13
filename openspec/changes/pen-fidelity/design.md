# Design

## Context

The pen reader already delivers pressure and tilt at the tablet rate. Positions still come from
`PointerEvent`, at about 51 points per second on the reference page, so the geometry is coarser than
the pressure. The owner asked for the most faithful stroke, and named densifying the line as the next
step.

The page spans one screen on the reference machine: 3840x2160 physical, scale 1.9, so 2022x1137
logical pixels. The tablet maps onto the whole desktop through libinput, so evdev coordinates are not
canvas coordinates and must be transformed.

## Goals / Non-Goals

**Goals:** add the tablet samples that fall between two pointer events, keep the stroke inside the
segment the pointer travelled, and make the udev setup work on a fresh machine.

**Non-Goals:** replacing the pointer path, changing the page format, drawing tilt-dependent outlines,
calibrating anything by hand, or handling a multi-monitor mapping decision in this change.

## Decisions

### The mapping is recovered per interval, not globally

Between two pointer events, the two page positions are known exactly, and the raw tablet coordinates
at both ends are known from the evdev stream. The compositor mapping is affine, so those two pairs
define it locally for the interval: each buffered sample is placed by interpolating its raw
coordinates between the anchors. No calibration screen, no monitor geometry in the Rust crate, and no
assumption about which screen the tablet covers.

Alternative rejected: a global fit over all pairs. It needs convergence, has a wrong answer while it
converges, and buys nothing the local mapping does not already give, because an affine map is exact
over any interval.

Alternative rejected: mapping raw coordinates with a fixed scale computed from the screen size. It
breaks as soon as the tablet is mapped to one monitor, or the desktop layout changes.

### Each axis is interpolated on its own, and clamped

The tablet and the screen do not share a scale, so X and Y are computed separately. An axis that moved
less than two device units keeps the anchor position instead of dividing by noise, and the ratio is
clamped to `[0, 1]` so a late or early sample cannot draw outside the segment.

### Intermediate points take their pressure from their own sample

Each buffered evdev sample already carries pressure and tilt, so an intermediate point is a real
measurement, not an interpolation of the endpoints. Timestamps are spread evenly inside the pointer
interval, which keeps the page non-decreasing as the format requires.

### `OWNER`, not `uaccess`

`TAG+="uaccess"` is the documented way to give a seat user access to a device, but systemd does not
apply it to `SUBSYSTEM=="input"`; the tag is set and no ACL follows. `OWNER` hands one node to one
account, which is narrower than a seat-wide ACL and is what the reference machine needs. The rule must
sort after `60-input-id.rules` because it matches on `ID_INPUT_TABLET`.

## Risks

- If libinput applies a non-affine mapping, the anchors would misplace intermediate samples. The
  symptom would be ink bowing away from the pen tip; the fix is to drop the densification, not to add
  a calibration step.
- More points per stroke means more segments to draw. At 150 samples per second the canvas draws two
  extra short segments per frame, which stays well inside the frame budget on the reference machine;
  the filmed latency protocol decides if that changes.
