# Tasks

Every task names the command that proves it. Run commands from the repository root.

## 1. Typed localization foundation

- [x] 1.1 Add `i18next` and `react-i18next`, initialize the bundled EN/FR catalogs, and add typed keys,
  locale detection and saved-locale resolution.
  - Verify: `pnpm --filter @folio/desktop test -- i18n && pnpm --filter @folio/desktop build`
- [x] 1.2 Add the English reference catalog and the complete French catalog, including interpolation,
  plurals and endonyms, with runtime key-parity coverage.
  - Verify: `pnpm --filter @folio/desktop test -- i18n && pnpm lint`

## 2. Locale preference

- [x] 2.1 Extend Rust preferences with an optional locale, reject unsupported writes, preserve the
  locale when the default folder changes, and keep malformed settings read-only.
  - Verify: `cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml`
- [x] 2.2 Expose locale loading and saving through `folio.ts`, using the Tauri command on desktop and
  `localStorage` in the web preview.
  - Verify: `pnpm --filter @folio/desktop test -- folio && pnpm --filter @folio/desktop build`

## 3. Localized shell

- [x] 3.1 Replace hard-coded App strings with catalog keys, store statuses as re-translatable message
  descriptors, localize shape and colour names, and add the persistent language selector.
  - Verify: `pnpm --filter @folio/desktop test -- App && pnpm --filter @folio/desktop build`
- [x] 3.2 Localize the update card and its accessibility labels without changing the updater API.
  - Verify: `pnpm --filter @folio/desktop test -- update-card`
- [x] 3.3 Keep locale changes outside the canvas lifecycle and verify drawing, page content and status
  behavior across a language switch.
  - Verify: `pnpm --filter @folio/desktop test -- App paper`

## 4. Documentation and integration gates

- [x] 4.1 Document supported languages, system detection, English fallback, persistence and the web
  preview fallback in `docs/i18n.md` and link it from `README.md`.
  - Verify: `grep -q 'folio.locale' docs/i18n.md && grep -q 'docs/i18n.md' README.md`
- [x] 4.2 Extend the browser smoke test to switch to French and verify the choice survives a reload.
  - Verify: `pnpm test:e2e`
- [x] 4.3 Run the complete frontend and desktop gates.
  - Verify: `pnpm lint && pnpm test && pnpm build && cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings && cargo nextest run --workspace && cargo fmt --manifest-path apps/desktop/src-tauri/Cargo.toml -- --check && cargo clippy --locked --manifest-path apps/desktop/src-tauri/Cargo.toml --all-targets -- -D warnings && cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml && cargo build --locked --manifest-path apps/desktop/src-tauri/Cargo.toml`

## Workflow follow-up

- Archive the change after review and CI are green on Ubuntu and Windows.