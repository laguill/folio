# Spec Delta

## Purpose

Keeps the reference stylus readable over USB and Bluetooth and maps its raw pressure to a usable
ink response.

## ADDED Requirements

### Requirement: Reference pen discovery covers USB and Bluetooth

The Linux pen reader SHALL accept the reference stylus when its name contains `Pen`, it exposes
pressure and both tilt axes, and it is either the reference vendor and product or a Bluetooth uhid
node with zero vendor and product identifiers.

#### Scenario: Bluetooth Deco LW Pen
- **WHEN** the pen is connected over Bluetooth and reports bus Bluetooth with zero vendor and product
- **THEN** the reader opens its event node and emits samples instead of falling back to pointer pressure

#### Scenario: Unrelated pen node
- **WHEN** a device has no pressure/tilt axes or is not named as a pen
- **THEN** the reader ignores it

### Requirement: Pressure response has a threshold and a curve

New pen samples SHALL pass through an activation threshold that maps contact at or below the
threshold to zero, rescales the rest, then through the selected response curve. The default SHALL
be the Balanced threshold with the Exponential curve, and the mouse fallback SHALL keep pressure
0.5.

#### Scenario: Light contact below threshold
- **WHEN** raw pressure is at or below the selected profile threshold
- **THEN** the stored pressure is zero

#### Scenario: Curve endpoints
- **WHEN** raw pressure is at full scale after rescaling
- **THEN** the mapped pressure is one for every preset

### Requirement: Pressure settings are selectable and persisted

The toolbar SHALL expose the profile and curve selectors, apply them to new strokes, and restore
the last choice after a restart.

#### Scenario: Choose a curve
- **WHEN** the user selects the Logarithmic curve
- **THEN** later samples use it and the choice is stored in local storage
