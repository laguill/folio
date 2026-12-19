# Design

## Context

`folio-pen` opens one evdev node for the stylus and emits normalized `PenSample`s to the shell. The
Deco LW exposes the pen on a node with pressure and tilt (`BTN_STYLUS`, `BTN_STYLUS2`) and the eight
express keys on a second node whose name ends in `Pad` and whose only keys are `BTN_0`..`BTN_7`,
all vendor `28bd`, product `0935` over USB and dongle, or zero identifiers over Bluetooth uhid.

## Goals / Non-Goals

**Goals:** read both nodes, emit explicit button edges, assign actions in the app with a visible,
remembered mapping, and keep the default writing flow unchanged.

**Non-Goals:** configuring the tablet driver itself, global shortcuts over other applications, and
reading buttons on Windows.

## Decisions

### A button is an evdev code with a press edge

`folio-pen` emits `TabletButton { code, pressed, time_us }`; `BTN_STYLUS` (331) and `BTN_STYLUS2`
(332) stay distinct, and the pad keys keep their kernel codes `BTN_0`..`BTN_7` (256..263). Code is
the stable identifier across USB, Bluetooth and reboots, so the mapping never depends on a node path.

### A separate reader thread for the pad

`fetch_events` blocks, so the pad node gets its own named thread and retry loop, like the pen. A
missing or unreadable pad logs one line and leaves the pen untouched.

### The mapping is a small pure module

`tablet-buttons.ts` owns the action catalog, the defaults for all ten known Deco LW buttons,
local storage persistence, and the temporary-erase hold flag. Unknown buttons pressed while the
panel is open are appended as extra rows, so discovery needs no hard-coded assumption beyond the
known codes.

### Listening mode while the panel is open

While the Tablet buttons panel is open, a button press only highlights its row and never runs an
action, so assigning an action cannot undo or save by accident. Closing the panel returns to
normal dispatch.

### Hold actions follow the assigned action

`Paper` no longer reads `stylus_button` from `PenSample` to force the eraser. The temporary eraser
is an explicit `eraseHold` action whose state is set when a button with that action is pressed and
cleared on release, so a stylus button reassigned to Undo no longer erases while writing.

## Risks

- Physical key order on the pad is assumed to follow `BTN_0`..`BTN_7`; the shell highlights the row
  of the button actually pressed, so the mapping can be checked and corrected in seconds.
- A release missed after a device disconnect could leave the temporary eraser held; opening the
  panel clears held buttons.
