# Spec Delta

## Purpose

Lets the canvas draw the stroke the tablet actually sent, and makes the Linux device rule work on a
fresh machine over USB or Bluetooth.

## ADDED Requirements

### Requirement: Samples carry the tablet position

`PenSample` SHALL carry the raw `x` and `y` coordinates from `ABS_X` and `ABS_Y`, in device units. The
decoder SHALL treat a position event as a change, so a report that only moved the pen emits a sample.

#### Scenario: Movement without pressure change

- **WHEN** `ABS_X` changes and `SYN_REPORT` follows, with no pressure or tilt event
- **THEN** one sample is emitted carrying the new `x` and the previous `y`

#### Scenario: Position survived across reports

- **WHEN** `ABS_X` and `ABS_Y` arrive, then a later report carries only `ABS_X`
- **THEN** the second sample keeps the `y` from the first

### Requirement: The line follows the tablet rate

Samples received between two pointer events SHALL be turned into intermediate points placed with the
affine mapping recovered from those two anchors, each axis interpolated on its own and clamped to the
interval. Samples SHALL be dropped when no valid interval exists, so the stroke never leaves the
segment the pointer travelled. Timestamps of intermediate points SHALL stay non-decreasing.

#### Scenario: Two anchors and one buffered sample

- **WHEN** a pointer interval runs from raw `0,0` at page `0,0` to raw `1000,500` at page `500,250`, and
  one sample carries raw `250,125`
- **THEN** the intermediate point lands near page `125,62.5`

#### Scenario: Late sample

- **WHEN** a buffered sample carries raw coordinates beyond either anchor
- **THEN** the point is clamped to the interval boundary

#### Scenario: Axis that barely moved

- **WHEN** one raw axis spans fewer than two device units in the interval
- **THEN** that axis keeps the anchor position instead of dividing by noise

#### Scenario: No tablet

- **WHEN** no fresh evdev sample exists
- **THEN** the pointer point is stored alone and no intermediate point is added

### Requirement: Access is granted to one account, not a seat

The packaged rule SHALL be installed as `99-folio-pen.rules` so it sorts after `60-input-id.rules`, SHALL
match on `ENV{ID_INPUT_TABLET}` and the device name rather than on vendor and product, and SHALL grant
access with `OWNER` and `MODE="0600"`. It SHALL NOT rely on `TAG+="uaccess"`.

#### Scenario: Bluetooth tablet

- **WHEN** the pen is connected over Bluetooth and appears as a `uhid` device without `idVendor`
- **THEN** the rule still matches and the node belongs to the installing account

#### Scenario: Another input device

- **WHEN** a different tablet or a keyboard is plugged in
- **THEN** no rule applies and that node keeps its default ownership
