# Tasks

- [x] 2.1 Extend the assignment menu, preset and shared notebook actions. Verify: `pnpm lint`, `pnpm test`, `pnpm build`.
- [x] 2.2 Verify synthetic pad and stylus edges, persistence and pointer conflicts. Verify: `pnpm test:e2e`, `pnpm test`.
- [ ] 2.3 Check physical button order and pointer behavior on the Deco LW. Verify: `pnpm --filter @folio/desktop tauri dev` with both devices available.

Run commands from the repository root unless noted.

- [x] 1.1 Decode tablet and stylus button edges in `folio-pen` and read the pad node on its own thread.
  - Verify: `cargo test -p folio-pen`
- [x] 1.2 Forward `tablet-button` events from the Tauri shell.
  - Verify: `cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml`
- [x] 1.3 Add `apps/desktop/src/tablet-buttons.ts` with the action catalog, defaults, persistence and hold state, with tests.
  - Verify: `pnpm --filter @folio/desktop exec vitest run src/tablet-buttons.test.ts`
- [x] 1.4 Add the Tablet buttons panel, dispatch tablet actions and make temporary erasing follow the assigned action.
  - Verify: `pnpm lint && pnpm test && pnpm build`
- [x] 1.5 Cover the pad node in the udev rule and document the evdev codes, default mapping and reassignment.
  - Verify: `grep -q 'Pad' packaging/udev/99-folio-pen.rules && test -f docs/tablet-buttons.md && openspec validate tablet-buttons --strict`
- [x] 1.6 Run the repository gates.
  - Verify: `cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings && cargo nextest run --workspace --profile ci`
