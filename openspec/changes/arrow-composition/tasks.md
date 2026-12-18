# Tasks

Run commands from `apps/desktop`.

- [x] 1.1 Assemble a shaft and separate V/closed head in either drawing order.
  - Verify: `pnpm exec vitest run src/shapes.test.ts`
- [x] 1.2 Assemble an outlined arrow from two parallel sides and a head.
  - Verify: `pnpm exec vitest run src/shapes.test.ts`
- [x] 1.3 Replace the consumed strokes through the page state machine in one undo step.
  - Verify: `pnpm exec vitest run src/paper.test.ts src/oracles/page.oracle.test.ts`
- [x] 1.4 Gates and local Flatpak rebuild.
  - Verify: `pnpm lint && pnpm test && pnpm build`
