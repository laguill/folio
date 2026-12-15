# Design

## Context

The notebook is a Tauri 2 desktop app: a React shell around an imperative `Paper` canvas, a
UI-agnostic Rust page model, and thin Tauri commands for file access. The overlay must not move
pointer samples into React state or share the page canvas. Linux reads stylus pressure from evdev
into the page window only; the overlay is a mouse/pointer annotation surface, so a stylus there uses
standard pointer pressure where the webview provides it.

See `proposal.md` for the motivation and `specs/screen-annotation/spec.md` for the behaviour
contract.

## Goals / Non-Goals

**Goals:**

- Keep `Paper`, the page format, and the page latency path untouched.
- Make the overlay a separate webview entry with its own imperative canvas and command history.
- Keep all annotation state local and ephemeral unless persistence is explicitly enabled.
- Reuse the core stroke model and validate a documented JSON session.
- Make platform gaps visible in the UI and the documentation rather than silently degrading.

**Non-Goals:**

- macOS support, screen recording, screenshot capture of other windows, OCR, or multi-page
  notebooks.
- A general layer/vector editor. The overlay has strokes, clear, undo/redo, and export only.
- Global shortcut remapping UI. The two shortcuts are constants in the first version.
- Pressure-varying SVG export. PNG mirrors the canvas; JSON keeps the samples.

## Decisions

### A second window and a second Vite entry

`tauri.conf.json` declares an `overlay` window: transparent, decorationless, always-on-top,
skip-taskbar, hidden, and maximised on the primary monitor. It loads `overlay.html`, which is a
second Vite input. The notebook keeps `index.html` and its existing React tree.

The overlay has its own imperative `AnnotationCanvas`. It does not import `Paper`, because page
features such as shape recognition, evdev filling, folders, and watch-mode saves are irrelevant
and would add risk to the page path. Shared code is limited to the `Point`/`Stroke` types and the
pure history model.

Alternatives considered: one React route that switches on the window label, rejected because it
would still share the page bundle and make accidental coupling easier; a runtime-created window,
rejected because a declared hidden window keeps the frontend entry and capabilities explicit.

### Rust owns window mode and visibility

Tauri commands `show_overlay`, `hide_overlay`, `toggle_overlay`, and `set_overlay_mode` are the
single place that calls `set_ignore_cursor_events`, `show`, `hide`, and `set_focus`. The frontend
never manipulates native window flags directly. The Rust side stores the current mode in managed
state and emits an `overlay-mode` event so the toolbar can reflect shortcut-driven changes.

Click-through is a whole-window input shape, not a CSS trick: on Windows it maps to the native
ignore-cursor-event flag; on Linux/GTK it maps to an empty input region. Returning to drawing is
therefore a global-shortcut operation, because the overlay cannot receive the click itself.

### Global shortcuts are best-effort at startup

`tauri-plugin-global-shortcut` registers:

- `CommandOrControl+Shift+A`: show/hide the overlay;
- `CommandOrControl+Shift+D`: toggle drawing/click-through when visible, or show the overlay in
  drawing mode when hidden.

The plugin uses X11 on Linux and the native hotkey API on Windows. Registration errors are caught,
stored in managed state, and exposed through `overlay_info`; setup never aborts. Showing the
overlay from the notebook remains available when a shortcut is taken by another application.

### Ephemeral state, explicit persistence

The overlay starts with an empty `AnnotationHistory`. Hiding it keeps the in-memory session and
does not write anything; quitting Folio ends it. The `persist` preference defaults to false.

When persistence is enabled, the frontend sends the current session to `save_annotation_session`
after every committed action. The command writes `<app_data_dir>/annotations/session.json` using
the same rule as the page: an existing unreadable file is never overwritten. Disabling persistence
deletes that file. A startup load returns a session only when the preference is enabled.

Persistence stores the session model, not a screenshot. It restores strokes at their original CSS
pixel coordinates; a different monitor size may crop or leave empty margins, which is documented.

### A command history for undo/redo

`AnnotationHistory` is a pure TypeScript model with an ordered stroke list and two stacks of
commands. Adding a stroke pushes `AddStroke`; clear pushes `Clear { strokes }`; undo reverses the
last command; a new command clears redo. The canvas is a projection of this model, and the toolbar
reads only `{ canUndo, canRedo, strokeCount }` snapshots.

This covers destructive actions without snapshotting the whole canvas on every pointer event.
Rendering stays imperative; React never sees individual samples.

### PNG from the canvas, JSON from the core model

Export renders the current strokes to an offscreen canvas with `clearRect`, so the PNG keeps a
transparent background, and passes a data URL to `export_annotations`. The Rust command decodes the
base64 payload, writes the PNG at the path chosen in the native save dialog, and writes a sibling
`folio.annotations/1` JSON session.

The JSON model lives in `folio-core` and validates the same invariants as a page: format/version
pair, finite positive dimensions, finite coordinates, pressure in `[0,1]`, `#RRGGBB` colours, and
non-decreasing timestamps within JavaScript's exact integer range. Unknown fields are ignored.
The sidecar path replaces the PNG extension with `.json`; an existing malformed sidecar is not
overwritten.

### Capture exclusion is best-effort and Windows-only

The default is recordable. On Windows, `set_capture_exclusion` calls
`SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE)` and reports failure. On Linux the command
returns a typed "unsupported" error and the UI disables the toggle. Wayland and most X11 capture
paths offer no per-window exclusion, so no Linux promise is made.

## Risks / Trade-offs

- A transparent, maximised window can be composited differently by Linux window managers, and some
  Wayland compositors restrict always-on-top or global input regions → document X11/XWayland as the
  tested path and expose mode/visibility actions in the notebook UI as a fallback.
- X11 global shortcuts do not become native Wayland global shortcuts → the notebook buttons remain
  usable, and the documentation names the limitation.
- A hidden overlay window can keep the process alive after the notebook closes → closing the main
  window explicitly exits the application.
- Restoring absolute CSS pixel coordinates on another monitor can crop or offset annotations → the
  export format records dimensions, and the documentation states the limitation.
- `SetWindowDisplayAffinity` depends on the Windows version and capture software → default to
  recordable, report errors, and avoid claiming universal exclusion.
- Persisted session writes on every committed action are small compared with pointer traffic, but
  a very large session can still make a synchronous write visible → keep the model compact, write
  only committed actions, and never write during a live stroke.

## Migration Plan

No page migration is needed. The new preference fields and annotation directory are additive. A
build that does not know `folio.annotations/1` can ignore the file. Rolling back removes the
overlay window and commands; existing pages and settings remain readable because the new settings
fields default when absent.

## Open Questions

None. Configurable shortcut remapping and multi-monitor selection are deferred without changing
the spec or the task breakdown.