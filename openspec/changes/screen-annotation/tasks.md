# Tasks

Every task names the command that proves it. Run commands from the repository root.

## 1. Annotation session model

- [x] 1.1 Add the UI-agnostic `folio.annotations/1` session model with validation, JSON round-trip,
  unknown-field tolerance, and refusal of unknown versions, invalid colours, non-finite geometry,
  and decreasing timestamps.
  - Verify: `cargo nextest run -p folio-core annotations`
- [x] 1.2 Document the annotation JSON contract next to the page format.
  - Verify: `grep -q 'folio.annotations/1' docs/format.md && grep -q 'transparent' docs/format.md`

## 2. Overlay window and native commands

- [x] 2.1 Declare the hidden transparent always-on-top overlay window and its capability, add the
  typed frontend bridge, and add commands for show, hide, toggle, mode, and info.
  - Verify: `grep -q '"label": "overlay"' apps/desktop/src-tauri/tauri.conf.json && cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml`
- [x] 2.2 Register the show/hide and drawing/click-through global shortcuts without aborting startup
  on conflict, expose their status, and restore drawing mode when the overlay is shown.
  - Verify: `grep -q 'CommandOrControl+Shift+A' apps/desktop/src-tauri/src/main.rs && grep -q 'CommandOrControl+Shift+D' apps/desktop/src-tauri/src/main.rs && cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml`
- [x] 2.3 Add best-effort Windows capture exclusion and an honest unsupported result on Linux.
  - Verify: `grep -q 'SetWindowDisplayAffinity' apps/desktop/src-tauri/src/main.rs && cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml`
- [x] 2.4 Add opt-in persistence in app data with safe overwrite rules, and PNG plus JSON export
  with a transparent background and a documented sidecar.
  - Verify: `cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml`

## 3. Overlay frontend

- [x] 3.1 Implement the pure undo/redo history for strokes and clear, including redo invalidation
  after a new action.
  - Verify: `pnpm --filter @folio/desktop test -- history`
- [x] 3.2 Implement the imperative annotation canvas and the overlay entry: transparent rendering,
  drawing/click-through state, toolbar, colour choice, keyboard undo/redo, and pointer input kept
  out of React state.
  - Verify: `pnpm --filter @folio/desktop test -- annotation && pnpm --filter @folio/desktop build`
- [x] 3.3 Wire persistence, export, capture exclusion, mode events, and global-shortcut status into
  the overlay UI without changing the page canvas.
  - Verify: `pnpm --filter @folio/desktop test -- overlay && pnpm --filter @folio/desktop build`
- [x] 3.4 Add the notebook action that opens the overlay, disabled outside the desktop shell, and
  keep the existing page controls intact.
  - Verify: `pnpm --filter @folio/desktop test -- App && pnpm --filter @folio/desktop build`

## 4. Documentation

- [x] 4.1 Document usage, shortcuts, persistence, export, the JSON session, the platform matrix,
  and the Wayland/Windows/macOS limitations.
  - Verify: `grep -q 'macOS' docs/screen-annotation.md && grep -q 'Wayland' docs/screen-annotation.md && grep -q 'Ctrl+Shift+D' docs/screen-annotation.md`
- [x] 4.2 Mention the overlay in the README and link its documentation.
  - Verify: `grep -q 'screen annotation' README.md && grep -q 'docs/screen-annotation.md' README.md`

## 5. Gates

- [x] 5.1 Frontend lint, tests, and bundle.
  - Verify: `pnpm lint && pnpm test && pnpm build`
- [x] 5.2 Rust workspace format, lint, and tests.
  - Verify: `cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings && cargo nextest run --workspace`
- [x] 5.3 Desktop crate format, lint, tests, and build.
  - Verify: `cargo fmt --manifest-path apps/desktop/src-tauri/Cargo.toml -- --check && cargo clippy --locked --manifest-path apps/desktop/src-tauri/Cargo.toml --all-targets -- -D warnings && cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml && cargo build --locked --manifest-path apps/desktop/src-tauri/Cargo.toml`
- [x] 5.4 OpenSpec validation and a clean diff review.
  - Verify: `openspec validate screen-annotation --strict && git diff --check`