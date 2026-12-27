# Spec Delta

## Purpose

Reads the physical buttons of the tablet on Linux and lets the user assign an action to each one.

## ADDED Requirements

### Requirement: Tablet and stylus buttons emit press and release edges

The Linux reader SHALL emit a `tablet-button` event for every press and release of `BTN_STYLUS`,
`BTN_STYLUS2`, `BTN_0`..`BTN_7` read from the pen node or the tablet pad node, carrying the evdev
code, the pressed state and the kernel timestamp. Auto-repeat events SHALL be ignored. A missing pad
node SHALL NOT stop the pen reader.

#### Scenario: Express key pressed
- **WHEN** the pad node reports `BTN_0` value 1 then value 0
- **THEN** two button events are emitted, one pressed and one released, both with code 256

#### Scenario: Stylus buttons stay distinct
- **WHEN** the pen node reports `BTN_STYLUS` value 1
- **THEN** the event carries code 331, not a merged boolean

#### Scenario: Pad node absent
- **WHEN** no readable tablet pad node exists
- **THEN** the pen reader still delivers pen samples

### Requirement: Every known button has a default action

The app SHALL ship a default assignment for `BTN_STYLUS`, `BTN_STYLUS2` and `BTN_0`..`BTN_7`, each
mapping to a non-none action from the catalog. The stylus buttons SHALL default to erase while
held and radial menu respectively. Saved assignments SHALL override the defaults and persist in local storage.

#### Scenario: Fresh profile
- **WHEN** no assignment is stored
- **THEN** all ten known buttons have a default action

#### Scenario: Reassignment survives a restart
- **WHEN** the user assigns Undo to `BTN_0` and reloads the app
- **THEN** `BTN_0` still resolves to Undo

### Requirement: The Tablet buttons panel assigns actions easily

The app SHALL offer a Tablet buttons panel listing the known buttons plus any other button pressed
while the panel is open. Selecting an action SHALL save immediately. Pressing a tablet button while
the panel is open SHALL highlight that button's row and SHALL NOT execute its action.

#### Scenario: Assign an action
- **WHEN** the user opens the panel and selects Eraser for Tablet key 1
- **THEN** the assignment is saved and a later press of Tablet key 1 selects the eraser

#### Scenario: Discover an unknown button
- **WHEN** the panel is open and an unknown button emits code 264
- **THEN** a new row appears for that code and can be assigned an action

### Requirement: Notebook shortcuts

The panel SHALL offer sticky note creation and all three zoom actions on both devices, preserve existing assignments until explicitly changed and offer a Notebook preset.

#### Scenario: Write with the Notebook preset
- **WHEN** the user applies Notebook, closes the panel, presses pad key 5 then stylus button 2 and chooses Sticky note
- **THEN** the page zooms in once and a sticky note appears without erasing any ink

### Requirement: Temporary erasing follows the assigned action

A button assigned `eraseHold` SHALL temporarily erase while it is pressed and SHALL restore the
selected tool on release. A stylus button assigned another action SHALL NOT trigger the temporary
eraser.

#### Scenario: Default stylus button
- **WHEN** the user holds `BTN_STYLUS` while drawing on a blank page
- **THEN** the stroke erases while held and the next stroke draws with the pen tool

#### Scenario: Reassigned stylus button
- **WHEN** `BTN_STYLUS2` is assigned Undo and the user presses it
- **THEN** the last gesture is undone and the eraser is not triggered

### Requirement: Ownership and mapping are documented

The udev rule SHALL give the desktop account ownership of the tablet pad node as well as the pen
node. `docs/tablet-buttons.md` SHALL document the evdev codes, the default mapping, how to reassign
a button and the Linux-only limit.

#### Scenario: Owner checks the rule and the mapping table
- **WHEN** the owner installs the rule and opens `docs/tablet-buttons.md`
- **THEN** the pad node matches the allocation rule and the documented codes and default actions match the panel
