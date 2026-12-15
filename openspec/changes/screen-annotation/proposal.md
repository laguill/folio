# Proposal

## Why

Folio can only annotate its own page. A sketchnote often explains what is already on the screen: a
slide, a browser page, a terminal, or another application. Users need a transparent annotation layer
that floats above those windows without changing the underlying application, while keeping the same
local-first, ephemeral-by-default posture as the page.

The overlay must not compromise the existing page: the notebook window, its canvas and its latency
path stay as they are. The overlay is a second, independent surface with its own window, its own
input mode, and its own export path.

## What Changes

- Add a transparent, always-on-top overlay window that can be shown above other applications on
  Linux and Windows. The overlay starts hidden and never replaces the notebook window.
- Add a global shortcut that toggles the overlay between drawing mode, where it captures the
  pointer, and click-through mode, where pointer events reach the application below. A second
  global shortcut shows or hides the overlay. Both shortcuts also have in-app controls.
- Make annotations ephemeral by default. Strokes live in memory and disappear when the overlay
  session ends unless the user explicitly enables persistence.
- Add undo/redo for stroke creation and for the destructive clear action.
- Add optional export: a transparent PNG of the annotation layer and a documented
  `folio.annotations/1` JSON session with canvas dimensions and strokes.
- Add optional persistence in the application data directory, written only when enabled and
  restored on the next launch. The overlay still opens empty when persistence is off.
- Add a best-effort capture-exclusion toggle on Windows, and report honestly that Linux cannot
  exclude the overlay from screen capture. The default remains recordable.
- Document platform limits: Linux X11/XWayland and Windows are targeted; native Wayland global
  shortcuts and window placement are limited; macOS is not supported by this change.

## Capabilities

### New Capabilities

- `screen-annotation`: transparent overlay window, drawing and click-through modes, global
  shortcuts, ephemeral annotations, undo/redo, PNG/JSON export, optional persistence, and
  platform-specific capture behaviour.

### Modified Capabilities

None. The existing page format and page canvas requirements are unchanged.

## Impact

- `crates/folio-core`: new `folio.annotations/1` session model and validation tests.
- `apps/desktop/src-tauri`: second overlay window, global-shortcut plugin, window mode commands,
  annotation persistence/export commands, Windows capture-exclusion bridge, preferences and tests.
- `apps/desktop`: new overlay HTML entry, imperative annotation canvas, undo/redo model, overlay
  toolbar, typed bridge wrappers and tests. The existing `Paper` canvas is not modified.
- `docs/screen-annotation.md`, `docs/format.md`, `README.md`, and the OpenSpec change artifacts.
- New desktop dependency: `tauri-plugin-global-shortcut` (Apache-2.0 OR MIT). Windows capture
  exclusion uses `windows-sys` (MIT OR Apache-2.0). Both stay out of the UI-agnostic workspace.