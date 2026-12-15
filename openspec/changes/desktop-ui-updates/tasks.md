# Tasks

Every task names the command that proves it. Run commands from the repository root.

## 1. Aceternity shell

- [x] 1.1 Add the Motion dependency and Aceternity-derived beam and hover-border components, adapted
  to the existing CSS token system without Tailwind preflight.
  - Verify: `pnpm --filter @folio/desktop test -- ui && pnpm --filter @folio/desktop build`
- [x] 1.2 Apply the glass header, animated beams, framed paper and hover-border actions without
  moving pointer samples into React state or adding animation to the canvas.
  - Verify: `pnpm --filter @folio/desktop test -- App && pnpm --filter @folio/desktop build`

## 2. Updater client

- [x] 2.1 Add the updater and process plugins, capabilities, runtime types, launch check, manual
  check, progress reporting and install-and-restart action.
  - Verify: `pnpm --filter @folio/desktop test -- updates && pnpm --filter @folio/desktop build`
- [x] 2.2 Keep the UI usable when the update check fails or the user postpones the update.
  - Verify: `pnpm --filter @folio/desktop test -- App`

## 3. Signed release feed

- [x] 3.1 Configure the updater public key, endpoint, signed artifacts, version `0.2.0`, and the
  tag/version guard.
  - Verify: `grep -q 'createUpdaterArtifacts' apps/desktop/src-tauri/tauri.conf.json && grep -q 'releases/latest/download/latest.json' apps/desktop/src-tauri/tauri.conf.json && grep -q 'TAURI_SIGNING_PRIVATE_KEY' .github/workflows/release.yml`
- [x] 3.2 Configure stable latest release publication with updater metadata, and document the
  required secrets and recovery procedure.
  - Verify: `grep -q -- '--latest' .github/workflows/release.yml && grep -q 'TAURI_SIGNING_PRIVATE_KEY_PASSWORD' docs/updates.md`

## 4. Gates

- [x] 4.1 Frontend lint, tests and bundle.
  - Verify: `pnpm lint && pnpm test && pnpm build`
- [x] 4.2 Desktop crate formats, lints, tests and builds.
  - Verify: `cargo fmt --manifest-path apps/desktop/src-tauri/Cargo.toml -- --check && cargo clippy --locked --manifest-path apps/desktop/src-tauri/Cargo.toml --all-targets -- -D warnings && cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml && cargo build --locked --manifest-path apps/desktop/src-tauri/Cargo.toml`
- [x] 4.3 Desktop CI is green on Ubuntu and Windows, and a tag release contains `latest.json`, both
  platform signatures and the installers.
  - Verify: the `desktop` CI matrix and the tag `release` workflow are green