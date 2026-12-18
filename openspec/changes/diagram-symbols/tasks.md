# Tasks

Run commands from `apps/desktop`.

- [x] 1.1 Build diamond, parallelogram, hexagon and star geometry from explicit selection.
  - Verify: `pnpm exec vitest run src/shapes.test.ts`
- [x] 1.2 Recognise the new symbols in automatic mode without regressing existing shapes.
  - Verify: `pnpm exec vitest run src/shapes.test.ts`
- [x] 1.3 Expose the symbols in the shape selector with English and French labels.
  - Verify: `pnpm lint && pnpm build`
- [x] 1.4 Gates and local Flatpak rebuild.
  - Verify: `pnpm lint && pnpm test && pnpm build`
