# Proposal

## Why

The XP-Pen Deco LW exposes its eight express keys on a separate Linux evdev pad node (`BTN_0` to
`BTN_7`), and its two stylus buttons were collapsed into one boolean that always erased. Neither
could be given a different action, and the pad node was not covered by the udev ownership rule, so
Folio never saw the express keys at all.

## What Changes

- Read the tablet pad node in `folio-pen` and emit press and release edges for the stylus buttons
  (`BTN_STYLUS`, `BTN_STYLUS2`) and the eight express keys (`BTN_0`..`BTN_7`).
- Add an in-app Tablet buttons panel that lists the known buttons, detects any other button pressed
  on the tablet, and assigns each one an action from a fixed catalog: undo, pen, eraser, erase while
  held, paper only, shapes, save, open, annotate screen, sticky note, zoom in, zoom out and reset zoom.
- Offer a Notebook preset alongside the existing defaults, with a direct panel entry and binding hints.
- Give every known Deco LW button a default action and persist reassignments in local storage.
- Make temporary erasing follow the action assigned to the stylus buttons instead of always erasing.
- Cover the pad node in the udev rule and document the evdev codes, default mapping and how to
  reassign them.

## Capabilities

### New Capabilities

- `tablet-buttons`: reading the tablet's physical buttons on Linux and assigning each one an action.

### Modified Capabilities

- `pen-input`: the pen node now also emits button edges, and the ownership rule covers the pad node.

## Impact

- `crates/folio-pen/src/lib.rs`, `crates/folio-pen/src/device.rs`
- `apps/desktop/src-tauri/src/main.rs`
- `apps/desktop/src/tablet-buttons.ts` (new), `folio.ts`, `paper.ts`, `App.tsx`, locales, styles,
  tests
- `packaging/udev/99-folio-pen.rules`, `docs/tablet-buttons.md`, `docs/pen-input.md`
- No document format change; the mapping is a machine-local preference in local storage.

## Not done

- Windows native tablet-button reading: the evdev reader is Linux only, as for pressure and tilt.
- Reassigning the keyboard shortcuts themselves, or driving the tablet's own driver configuration.
