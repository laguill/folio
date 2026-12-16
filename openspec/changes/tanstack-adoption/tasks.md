# Tasks

Every task names the command that proves it. Run commands from `apps/desktop`.

## 1. Hotkeys

- [x] 1.1 Replace the raw `keydown` listener with `useHotkeys` covering save, open, undo, Escape,
  paper-only, pen and eraser.
  - Verify: `grep -q 'useHotkeys(' src/App.tsx && ! grep -q 'addEventListener("keydown"' src/App.tsx`
- [x] 1.2 Keep the declarations layout-aware: `Mod+` for the platform chord, single letters for the
  tools, no matching on `event.key` by hand.
  - Verify: `grep -c '"Mod+' src/App.tsx`

## 2. Page oracles

- [x] 2.1 Move the gesture rules to `src/page-ops.ts` and drive them from `Paper`.
  - Verify: `grep -q 'applyGesture' src/paper.ts && grep -q 'applyGesture' src/page-ops.ts`
- [x] 2.2 `page-undo`: eleven histories, a model that restates the undo limit, one calibration that
  must reject a stroke list that kept the undone stroke.
  - Verify: `pnpm exec vitest run src/oracles/page.oracle.test.ts`
- [x] 2.3 `eraser-geometry`: ten cases, a sampling model, and a calibration that must reject a page
  that kept the erased stroke.
  - Verify: `pnpm exec vitest run src/oracles/eraser.oracle.test.ts`

## 3. Gates

- [x] 3.1 Frontend lint, tests and bundle.
  - Verify: `pnpm lint && pnpm test && pnpm build`
- [x] 3.2 Rust workspace untouched but still green.
  - Verify: `cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings && cargo test --workspace`
