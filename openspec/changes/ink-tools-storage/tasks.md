# Tasks

Every task names the command that proves it. Run commands from the repository root.

## 1. Versioned colour model

- [x] 1.1 Add the v2 colour field to `Stroke`, validate `#RRGGBB`, read v1 and v2, and write v2 only.
  - Verify: `cargo nextest run -p folio-core`
- [x] 1.2 Render each stroke with its colour in the deterministic SVG output and document v2 and v1
  compatibility.
  - Verify: `cargo nextest run -p folio-core render && grep -q 'folio.page/2' docs/format.md`

## 2. Drawing tools

- [x] 2.1 Add pure shape recognition and geometry for rectangle, square, ellipse, circle, triangle,
  line and arrow, including explicit shape selection and a freehand fallback.
  - Verify: `pnpm --filter @folio/desktop test -- shapes`
- [x] 2.2 Add palette and custom colour controls plus the optional shape controls to the toolbar.
  Keep pointer samples and live strokes outside React state.
  - Verify: `pnpm --filter @folio/desktop test -- App && pnpm --filter @folio/desktop build`
- [x] 2.3 Store the selected colour on every committed stroke, apply shape cleanup on pen-up, and
  keep watch-mode saves on the selected folder.
  - Verify: `pnpm --filter @folio/desktop test && pnpm --filter @folio/desktop build`

## 3. Folder preferences

- [x] 3.1 Add native folder selection and commands for the session folder, the persisted default
  folder, and the existing app-data fallback.
  - Verify: `grep -q 'tauri_plugin_dialog::init' apps/desktop/src-tauri/src/main.rs && grep -q 'default_folder' apps/desktop/src-tauri/src/main.rs && cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml`
- [x] 3.2 Add `Dossier…` and `Dossier par défaut…` actions, load the default at startup, and report
  the active location without changing the default implicitly.
  - Verify: `pnpm --filter @folio/desktop test -- App && pnpm --filter @folio/desktop build`
- [x] 3.3 Keep save/load safe when `page.folio` already exists but is unreadable.
  - Verify: `grep -q 'refusing to overwrite an unreadable page' apps/desktop/src-tauri/src/main.rs`

## 4. Gates

- [x] 4.1 Rust format, lints and workspace tests.
  - Verify: `cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings && cargo nextest run --workspace`
- [x] 4.2 Frontend lint, tests and bundle.
  - Verify: `pnpm lint && pnpm test && pnpm build`
- [x] 4.3 Desktop crate formats, lints and compiles on Ubuntu and Windows in CI.
  - Verify: the `desktop` matrix in `.github/workflows/ci.yml` is green for this change