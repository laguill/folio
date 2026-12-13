# Tasks

Every task names the command that proves it. Run commands from the repository root. The agent container
has no GTK or WebKitGTK, so the desktop build happens in CI; the core gates run locally.

## 1. Licence and core (F2.2)

- [x] 1.1 Align the workspace licence with the repository: `Apache-2.0`, no crate override.
  - Verify: `grep -q '^license = "Apache-2.0"' Cargo.toml && ! grep -rq "MIT OR Apache-2.0" Cargo.toml crates/*/Cargo.toml`
- [x] 1.2 Add `Point`, `Stroke` and `Page` with tilt, integer microseconds, `format`, `version` and a
  header-first reader that refuses an unknown format, an unknown version and a malformed file.
  - Verify: `cargo nextest run -p folio-core`
- [x] 1.3 Document the format, a complete example and the evolution rules.
  - Verify: `grep -q '"format": "folio.page/1"' docs/format.md && grep -q 'Evolution rules' docs/format.md`

## 2. Desktop page (F2.1, F3.1)

- [ ] 2.1 Add the imperative ink surface: pointer samples with pressure and tilt, the live stroke outside
  React state, and a page snapshot for saving.
  - Verify: `grep -q 'pointerdown' apps/desktop/src/paper.ts && grep -q 'toPage' apps/desktop/src/paper.ts && ! grep -q 'useState' apps/desktop/src/paper.ts`
- [ ] 2.2 Wire the toolbar, save and reopen to the `save_page` and `load_page` commands and show the
  outcome.
  - Verify: `pnpm --filter @folio/desktop test && pnpm --filter @folio/desktop build`
- [ ] 2.3 Implement both commands in the Tauri crate so the core owns serialization and parsing.
  - Verify: `grep -q '#\[tauri::command\]' apps/desktop/src-tauri/src/main.rs && grep -q 'folio_core::Page' apps/desktop/src-tauri/src/main.rs`
- [ ] 2.4 Add a CI desktop job that installs the Linux libraries and builds the app on Ubuntu and Windows.
  - Verify: `grep -q 'libwebkit2gtk-4.1-dev' .github/workflows/ci.yml && grep -q 'cargo build --manifest-path apps/desktop/src-tauri/Cargo.toml' .github/workflows/ci.yml`

## 3. Tests and gates

- [x] 3.1 Cover the round trip without loss, an unknown version and a malformed file in `folio-core`.
  - Verify: `cargo nextest run -p folio-core` (three named tests pass)
- [x] 3.2 Rust gates: `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings`,
  `cargo nextest run --workspace`, `cargo deny check`.
  - Verify: the four commands above, in that order
- [ ] 3.3 Web gates: `pnpm lint`, `pnpm test`, `pnpm build`.
  - Verify: the three commands above
- [ ] 3.4 Desktop gate on both operating systems: the `desktop` CI job runs fmt, clippy and build.
  - Verify: `gh run list --workflow ci --branch change/ink-page-mvp` shows a green desktop matrix
