# Screen annotation

Folio can draw above another application with a transparent, always-on-top overlay. It is a
sketchnote layer, not a screen recorder: Folio does not capture the windows below. The notebook page
and its canvas are unchanged.

The overlay is **off by default**, **ephemeral by default**, and **recordable by default**.

## Use it

1. Start the desktop app and select **Annotate screen**, or press `Ctrl+Shift+A`.
2. Draw with the pointer or a stylus. The toolbar has ink colours, undo, redo and clear.
3. Press `Ctrl+Shift+D` to switch to **click-through mode**. The annotations stay visible and the
   application below receives the clicks.
4. Press `Ctrl+Shift+D` again to draw. Press `Ctrl+Shift+A` to hide the overlay.

| Action | Shortcut |
|---|---|
| Show or hide the overlay | `Ctrl+Shift+A` |
| Toggle drawing / click-through | `Ctrl+Shift+D` |
| Undo | `Ctrl+Z` |
| Redo | `Ctrl+Shift+Z` or `Ctrl+Y` |
| Hide the overlay | `Escape` |

The overlay opens in drawing mode every time it is shown. That prevents a hidden click-through
window from trapping the pointer. The mode is visible in the toolbar and in the status line. The
overlay follows the language selected in the notebook, including its native export dialog.

`Ctrl` means `CommandOrControl` in the shortcut registration. The build targets Linux and Windows,
so the documented shortcut is `Ctrl`; macOS is not supported.

## Ephemeral, persistent, or exported

**Ephemeral** is the default. Strokes live in memory and disappear when Folio quits. Hiding the
overlay keeps the current session; no annotation file is created, and exporting does not turn
persistence on.

**Persist** stores the session after each committed action in the application data directory:

```text
<app_data_dir>/annotations/session.json
```

The next launch restores the strokes when the preference is enabled. Turning persistence off
removes the stored session. A malformed stored session is reported and never overwritten. The
session stores canvas coordinates, not a screenshot; restoring on a different monitor size can
crop strokes or leave empty margins.

**Export PNG + JSON** writes two sibling files at the chosen PNG path:

- a PNG with a transparent background, so it can be placed over a screenshot or a slide;
- a plain UTF-8 `folio.annotations/1` JSON session with dimensions and strokes.

The export command writes a valid sidecar only after the session validates. It may replace a
readable existing sidecar, but it refuses to overwrite a malformed one. See
[`docs/format.md`](format.md#screen-annotation-session-version-1) for the JSON contract.

## Undo and destructive actions

Undo and redo cover stroke creation and clear. A new action after an undo clears the redo stack.
Clear is a single undoable action, so an accidental clear can be reversed immediately. Restoring a
persisted session starts a fresh history. Hiding the overlay does not create an undo step; the
history belongs to the current overlay session.

## Platform matrix

| Capability | Windows 10/11 | Linux X11 / XWayland | Linux native Wayland |
|---|---|---|---|
| Transparent always-on-top overlay | Supported by the OS | Needs a compositing window manager | Compositor-dependent; not verified |
| Drawing and click-through | Native cursor-event flag | GTK input region | Compositor-dependent |
| Global shortcuts | Native hotkey API | X11 hotkey API | Not reliable; X11 shortcuts are not native Wayland shortcuts |
| Recordable overlay | Yes, default | Yes, default | Yes, default |
| Exclude from capture | Best effort, Windows 10 2004+ | Not supported | Not supported |
| Persistence and export | Supported | Supported | Supported |

**Linux:** a compositing window manager is required for real transparency. Without one the overlay
can appear opaque. Global shortcuts use the X11 backend. Folio probes the X11 connection before it
loads the shortcut plugin, so a session without X11 still starts and reports the unavailable
shortcut instead of crashing. On a Wayland session the shortcuts may work through XWayland for X11
applications, but Folio does not promise global shortcuts to native Wayland windows. The notebook
buttons remain available when a shortcut cannot be registered.

**Windows:** the overlay is maximised on the primary monitor. `SetWindowDisplayAffinity` is a
best-effort request: capture software that reads the desktop through another path can still show
the overlay, and older Windows versions can refuse the request. A failure is reported in the
overlay status line. Windows binaries remain unsigned at the OS level, as documented in
[`docs/updates.md`](updates.md).

**macOS:** not supported by this change. There is no macOS overlay build, shortcut mapping, or
capture behaviour to test. The shortcut strings use `CommandOrControl`, but this does not make the
feature supported on macOS.

## Limitations

- The overlay covers the primary monitor only. There is no monitor picker or per-monitor session.
- Window placement, always-on-top behaviour, transparency and input regions depend on the window
  manager or compositor. Some tiling window managers need a floating-window rule for the overlay.
- If another application owns a shortcut, Folio starts normally and reports the unavailable
  shortcut. The notebook's **Annotate screen** action still works.
- The overlay uses web pointer events. It does not use the Linux evdev pressure path that feeds the
  notebook page, so pressure fidelity is not the same as the page's stylus path.
- Capture exclusion is not a privacy boundary. The default is recordable, and Linux offers no
  per-window exclusion here.
- No annotation data is sent to a network service, stored in SQLite, or added to the page file.
  `session.json` is a plain file that can be inspected without Folio.