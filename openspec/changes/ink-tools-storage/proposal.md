# Proposal

## Why

The Windows app already writes well, but the pen is always dark and every mark stays freehand. The
user also cannot choose where a page is saved: `save_page` and `load_page` hard-code `page.folio` in
the operating system app-data directory. That blocks the next writing workflow: pick an ink colour,
turn a sketched rectangle, ellipse, triangle, line or arrow into a clean shape, and keep the work in a
known folder with a reusable default.

## What Changes

- Add a version 2 page format with a validated per-stroke colour. Version 1 pages stay readable and
  are converted to version 2 on the next save. Colour changes rendering, so the format version moves
  with it.
- Add a toolbar colour palette, a custom colour picker, and optional automatic shape cleanup. A
  freehand stroke is replaced on pen-up by the recognised rectangle, square, ellipse, circle,
  triangle, line or arrow. The user can also select a shape explicitly or leave cleanup off.
- Keep the live stroke outside React state. Shape recognition is a pure module with its own tests;
  generated shapes are stored as ordinary vector strokes, so the page remains inspectable and does
  not need a second geometry model.
- Add a native folder picker for the current session and a separate action that stores the selected
  folder as the default. The default lives in the app configuration directory, never in the page
  file. Save and open use the session folder, then the default folder, then the existing app-data
  fallback.
- Keep the existing safety rule: never overwrite a page file that cannot be parsed.

## Capabilities

### New Capabilities

- `ink-tools`: per-stroke colour, the drawing toolbar, and freehand shape cleanup.
- `storage-preferences`: session folders, a persisted default folder, and backward-compatible
  page loading.

### Modified Capabilities

None.

## Impact

- `crates/folio-core`, `crates/folio-core/src/render.rs`, `docs/format.md`,
  `apps/desktop/src`, `apps/desktop/src-tauri`, and `apps/desktop/src-tauri/Cargo.lock`.
- New runtime dependency: `tauri-plugin-dialog`, used only by the desktop shell for native folder
  selection. `folio-core` remains UI-agnostic and portable.
- Verification: Rust workspace gates, frontend unit tests and build, desktop CI on Ubuntu and
  Windows. The desktop crate cannot compile in the agent container because GTK/WebKitGTK is absent.