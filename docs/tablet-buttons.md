# Tablet buttons

Velka reads the physical buttons of the reference XP-Pen Deco LW on Linux from evdev and lets the
user assign an action to each one. The button mapping is a machine-local preference, not part of
the page format.

## Hardware nodes and codes

The tablet exposes two distinct evdev nodes. Over USB and the bundled dongle both share vendor
`28bd` and product `0935`; over Bluetooth uhid those identifiers are zero, so the reader matches
the names and capabilities instead.

| Node | Name | Keys read | Ignored |
|---|---|---|---|
| Pen | ends in `Pen`, or has pressure and both tilt axes | `BTN_STYLUS` (331), `BTN_STYLUS2` (332) | tool and touch codes, axes |
| Pad | ends in `Pad` | `BTN_0`..`BTN_7` (256..263) | `MSC_SCAN`, synchronization |

`evtest` on the Pad node shows the eight express keys as `BTN_0`..`BTN_7`; the two stylus buttons
are visible on the pen node as codes 331 and 332. Auto-repeat (`value 2`) is ignored. The evdev code
is the stable button identifier across USB, dongle, Bluetooth and reboots.

## Ownership

The udev rule gives the desktop account both nodes:

```bash
sudo packaging/udev/install.sh
ls -l /dev/input/by-path/ | grep -i pen
ls -l /dev/input/by-path/ | grep -i pad
```

Replug the tablet or power-cycle its Bluetooth after installing the rule. If the pad node stays
unreadable, the app logs one line naming the missing permission, keeps pen and pointer input, and
retries every two seconds.

## Default mapping

Every known Deco LW button ships with an action, visible and editable in the app:

| Button | evdev code | Event id | Default action |
|---|---|---|---|
| Tablet key 1 | `BTN_0` | `0x100` | Undo |
| Tablet key 2 | `BTN_1` | `0x101` | Next tool |
| Tablet key 3 | `BTN_2` | `0x102` | Next colour |
| Tablet key 4 | `BTN_3` | `0x103` | Toggle shapes |
| Tablet key 5 | `BTN_4` | `0x104` | Paper only |
| Tablet key 6 | `BTN_5` | `0x105` | Save |
| Tablet key 7 | `BTN_6` | `0x106` | Open |
| Tablet key 8 | `BTN_7` | `0x107` | Annotate screen |
| Stylus button 1 | `BTN_STYLUS` | `0x14b` | Erase while held |
| Stylus button 2 | `BTN_STYLUS2` | `0x14c` | Radial menu |

The physical order of the express keys is assumed to follow `BTN_0`..`BTN_7`; pressing a key while
the Tablet buttons panel is open highlights the row it reports, so any difference is visible and can
be corrected in one selection.

## Reassign a button

1. Open **Tablet and stylus** directly in the drawing toolbar.
2. Press a button on the tablet or stylus: its row highlights. While the panel is open, presses only identify
   the button and never run its action.
3. Pick an action in the row's list. The change is saved immediately in local storage under
   `folio.tablet.buttons`.

An unknown button code pressed while the panel is open is appended to the list as
`Button 0x…` and can be assigned like the known ones. **Reset defaults** restores the table above.
The **Notebook preset** keeps keys 1 to 4, assigns zoom in, zoom out, reset zoom and save to
keys 5 through 8, and assigns temporary erasing and the radial menu to stylus buttons 1 and 2.
This preset is opt-in. Applying it replaces all ten known assignments, keeping extra detected keys.
Hover over the palette tools to see their assigned buttons. The notebook ignores presses when its
window is unfocused and releases held actions on focus loss.

## Actions

| Action | Effect |
|---|---|
| Unassigned | Nothing |
| Undo | Undo the last gesture |
| Pen | Select the pen tool |
| Radial menu | Open at the pointer. Tap an action, or dismiss with a second press, Escape, the centre or an outside click. |
| Next colour | Cycle through ink, red, orange, yellow, green, blue, violet and pink. A custom colour returns to ink. The colour button in the ring keeps it open for repeated taps. |
| Next tool | Cycle highlighter, eraser, pen, pencil, then highlighter again. The initial tool is pen. |
| Highlighter | Apply a broad translucent stroke in the selected colour |
| Pencil | Draw a fine pressure-sensitive stroke |
| Eraser | Select the eraser tool |
| Erase while held | Temporary eraser while the button is down, then the previous tool returns |
| Add sticky note | Create and focus a sticky note on the visible page |
| Zoom in / Zoom out | Multiply or divide magnification by 1.25, between 25% and 400% |
| Reset zoom | Return to 100% |
| Paper only | Toggle the bars; Escape brings them back |
| Toggle shapes | Toggle freehand shape cleanup on pen-up |
| Save | Save the page (`Ctrl+S`) |
| Open | Open the saved page (`Ctrl+O`) |
| Annotate screen | Show or hide the annotation overlay (`Ctrl+Shift+A`) |

Temporary erasing follows the assignment: a stylus button reassigned to Undo no longer erases while
it is held.

## Limits

- The evdev reader is Linux only, like pressure and tilt. On Windows the tablet driver decides what
  a button sends; buttons mapped there to a Velka shortcut trigger that shortcut, and per-button
  reassignment in Velka is unavailable.
- This change does not rebind the keyboard shortcuts themselves.
