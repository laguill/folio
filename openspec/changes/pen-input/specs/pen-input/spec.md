# Spec Delta

## Purpose

Gives the Linux canvas the pen's real pressure and tilt from evdev while pointer events keep
providing position, and keeps the current behaviour when the device cannot be read.

## ADDED Requirements

### Requirement: The pen device is detected by identity

`folio-pen` SHALL scan `/dev/input/event*`, open each candidate, and select the device whose vendor
is `0x28bd`, whose product is `0x0935`, whose name contains `Pen`, and which supports `ABS_PRESSURE`,
`ABS_TILT_X` and `ABS_TILT_Y`. It SHALL read the axis ranges from the device `absinfo` rather than
assuming them.

#### Scenario: Reference stylus present

- **WHEN** `/dev/input/event7` is the `Deco LW Pen` with vendor `28bd` and product `0935`
- **THEN** the reader selects it and uses its `absinfo` for pressure and both tilt axes

#### Scenario: Another input node

- **WHEN** a node has a different vendor, product or name, or lacks one of the three axes
- **THEN** it is skipped without stopping the scan

### Requirement: Raw events become normalized samples

The decoder SHALL accept raw `(type, code, value, time_us)` events, track `ABS_PRESSURE`, `ABS_TILT_X`
and `ABS_TILT_Y`, and emit one `PenSample` on each `SYN_REPORT` after an axis change. The sample
SHALL carry the kernel timestamp in microseconds. A report without an axis change SHALL emit
nothing.

#### Scenario: No axis change

- **WHEN** `SYN_REPORT` arrives without a preceding pressure or tilt event
- **THEN** no sample is emitted

### Requirement: Ranges come from absinfo and stay bounded

Pressure SHALL be in `[0, 1]`, scaled by the `absinfo` minimum and maximum. Each tilt axis SHALL be in
`[-1, 1]`, zero at the neutral position, scaled by the largest absolute bound of its range. A
degenerate range SHALL produce `0.5` for pressure and `0.0` for tilt, never a non-finite number.

#### Scenario: Mid-range pressure

- **WHEN** `absinfo` is `0..2047` and an `ABS_PRESSURE` event carries `1024`, followed by `SYN_REPORT`
- **THEN** one sample is emitted with pressure close to `0.5` and the event timestamp

#### Scenario: Signed tilt

- **WHEN** tilt `absinfo` is `-9000..9000` and `ABS_TILT_X` carries `-4500`
- **THEN** the sample reports `tilt_x` close to `-0.5`

#### Scenario: Degenerate range

- **WHEN** an axis reports the same minimum and maximum
- **THEN** the sample reports the neutral value for that axis and stays finite

### Requirement: The reader lives on its own thread and never breaks the app

`start(sink)` SHALL spawn one named thread, update a shared last sample on every completed sample,
and call the sink. A missing device, a permission error or a read error SHALL be logged at most once
per failure streak and retried after two seconds. The app SHALL keep running with pointer pressure.

#### Scenario: Device absent

- **WHEN** no matching node exists at startup
- **THEN** one log line explains the fallback, the thread retries, and the shell still starts

#### Scenario: Rule not installed

- **WHEN** the matching node exists but cannot be opened for lack of permission
- **THEN** the log line names the missing permission and points at the udev rule

### Requirement: The canvas uses fresh pen samples

The Tauri shell SHALL start the reader on Linux and emit a `pen-sample` event carrying the normalized
sample. `paper.ts` SHALL keep the last sample and, for `pointerType: "pen"` only, use its pressure and
tilt when it was received less than 50 ms ago; otherwise it SHALL use `event.pressure` and
`event.tiltX`/`event.tiltY` as before. Position SHALL continue to come from pointer events. A missing
event API SHALL be ignored without throwing. Tilt SHALL NOT change the rendered stroke in this
change.

#### Scenario: Fresh sample

- **WHEN** a pen pointer sample arrives 10 ms after a `pen-sample` event
- **THEN** the stored point uses the evdev pressure and tilt

#### Scenario: Stale sample

- **WHEN** the last `pen-sample` is 80 ms old
- **THEN** the stored point uses the pointer pressure and tilt

#### Scenario: Web build

- **WHEN** `paper.ts` runs outside Tauri, where `__TAURI__.event` is absent
- **THEN** drawing works with pointer values and nothing is thrown

### Requirement: Installation is documented

`packaging/udev/60-folio-pen.rules` SHALL match the input subsystem, `event*` nodes, vendor `28bd`,
product `0935` and a name containing `Pen`, and add `TAG+="uaccess"`. `docs/pen-input.md` SHALL
describe installing and reloading the rule, checking the axes with `evtest`, and the behaviour when
the device is absent or unreadable.

#### Scenario: Owner checks the rule

- **WHEN** the owner copies the rule, reloads udev, replugs the pen and runs `evtest`
- **THEN** varying `ABS_PRESSURE` and `ABS_TILT_X/Y` values are visible on the matching node
