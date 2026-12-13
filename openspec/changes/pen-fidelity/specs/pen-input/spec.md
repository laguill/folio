# Spec Delta

## Purpose

Aligns the shipped `pen-input` capability with what the reference machine actually does: the stylus is
reported as a mouse, and the rule needs an owner rather than a seat ACL.

## MODIFIED Requirements

### Requirement: The canvas uses fresh pen samples

The Tauri shell SHALL start the reader on Linux and emit a `pen-sample` event carrying the normalized
sample. `paper.ts` SHALL keep the last sample and use its pressure, tilt and position when it was
received less than 50 ms ago, whatever the pointer type reports, because WebKitGTK presents the
reference stylus as `"mouse"`. A stale sample SHALL fall back to `event.pressure` and
`event.tiltX`/`event.tiltY`, and a pointer without a tablet SHALL keep the neutral `0.5` width. A
missing event API SHALL be ignored without throwing. Tilt SHALL NOT change the rendered stroke in this
change.

#### Scenario: Fresh sample from a stylus reported as a mouse

- **WHEN** a pointer sample arrives 10 ms after a `pen-sample` event with `pointerType: "mouse"`
- **THEN** the stored point uses the evdev pressure and tilt

#### Scenario: Stale sample

- **WHEN** the last `pen-sample` is 80 ms old
- **THEN** the stored point uses the pointer pressure and tilt

#### Scenario: Web build

- **WHEN** `paper.ts` runs outside Tauri, where `__TAURI__.event` is absent
- **THEN** drawing works with pointer values and nothing is thrown

### Requirement: Installation is documented

`packaging/udev/99-folio-pen.rules` SHALL match the input subsystem, `event*` nodes, `ID_INPUT_TABLET`
and the device name, and SHALL grant access with `OWNER` and `MODE="0600"`. `packaging/udev/install.sh`
SHALL install it for the account that invoked `sudo`. `docs/pen-input.md` SHALL describe installing and
reloading the rule, checking the axes with `evtest`, why `uaccess` does not apply to input devices, why
a Bluetooth tablet has no `idVendor`, and the behaviour when the device is absent or unreadable.

#### Scenario: Owner installs the rule

- **WHEN** the owner runs `sudo packaging/udev/install.sh`, replugs the pen and checks the node
- **THEN** the node is owned by their account and `evtest` shows varying `ABS_PRESSURE` and tilt values
