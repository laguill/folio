# Tasks

Run commands from `apps/desktop`.

- [x] 1.1 Paper-only mode gives the workspace and sheet the full viewport.
  - Verify: `pnpm exec playwright test --grep "paper-only"`
- [x] 1.2 Clip strokes at the eraser radius instead of deleting them whole.
  - Verify: `pnpm exec vitest run src/erase.test.ts src/oracles/eraser.oracle.test.ts`
- [x] 1.3 Group one eraser drag into one undo step.
  - Verify: `pnpm exec vitest run src/paper.test.ts src/oracles/page.oracle.test.ts`
- [x] 1.4 Read the stylus side button from pointer events and evdev, and erase temporarily while
  it is held.
  - Verify: `pnpm exec vitest run src/paper.test.ts && cargo test -p folio-pen`
- [x] 1.5 Gates and local Flatpak rebuild.
  - Verify: `cargo fmt --all -- --check && cargo clippy --workspace --all-targets -- -D warnings && cargo test --workspace && pnpm lint && pnpm test && pnpm build`
